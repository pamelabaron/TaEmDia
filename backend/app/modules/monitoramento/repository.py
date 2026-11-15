"""Consultas do painel de monitoramento. Única camada que toca as tabelas dele.

Aqui não há filtro por vendedor_id, e é de propósito: o painel é da
administração e olha o sistema inteiro. É a exceção documentada ao RNF07, e
o router só chega aqui depois de `exigir_admin`.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.modules.monitoramento.models import IpBloqueado, RequisicaoLog, WebVital
from app.modules.vendedores.models import Vendedor

#: Quantos passos a Jornada mostra de uma vez (o mesmo teto do original).
LIMITE_PASSOS = 300


class MonitoramentoRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _linhas(self, sql: str, **params) -> list[dict]:
        return [dict(r._mapping) for r in self.db.execute(text(sql), params)]

    # ------------------------------------------------------------- leitura
    def visao_geral(self, desde: datetime) -> dict:
        return self._linhas(
            """
            SELECT count(*)                              AS total,
                   count(*) FILTER (WHERE eh_erro)       AS erros,
                   count(*) FILTER (WHERE eh_lenta)      AS lentas,
                   coalesce(round(avg(duracao_ms)), 0)   AS latencia_media_ms
              FROM requisicao_log
             WHERE instante >= :desde
            """,
            desde=desde,
        )[0]

    def linha_do_tempo(self, desde: datetime, passo: str) -> list[dict]:
        """Um ponto por hora (ou por dia), com os vazios preenchidos com zero:
        sem isso, o gráfico ligaria direto dois pontos distantes e mentiria."""
        return self._linhas(
            f"""
            WITH baldes AS (
              SELECT generate_series(date_trunc('{passo}', CAST(:desde AS timestamptz)),
                                     date_trunc('{passo}', now()),
                                     interval '1 {passo}') AS inicio
            )
            SELECT b.inicio,
                   count(r.id)                                   AS total,
                   count(r.id) FILTER (WHERE r.eh_erro)          AS erros,
                   count(r.id) FILTER (WHERE r.eh_lenta)         AS lentas,
                   coalesce(round(avg(r.duracao_ms)), 0)         AS media_ms
              FROM baldes b
              LEFT JOIN requisicao_log r
                ON date_trunc('{passo}', r.instante) = b.inicio AND r.instante >= :desde
             GROUP BY b.inicio
             ORDER BY b.inicio
            """,
            desde=desde,
        )

    def rotas(self, desde: datetime) -> list[dict]:
        return self._linhas(
            """
            SELECT metodo, rota,
                   count(*)                                                    AS total,
                   percentile_disc(0.50) WITHIN GROUP (ORDER BY duracao_ms)    AS p50_ms,
                   percentile_disc(0.95) WITHIN GROUP (ORDER BY duracao_ms)    AS p95_ms,
                   percentile_disc(0.99) WITHIN GROUP (ORDER BY duracao_ms)    AS p99_ms,
                   round(avg(duracao_ms))                                      AS media_ms,
                   count(*) FILTER (WHERE eh_erro)                             AS erros
              FROM requisicao_log
             WHERE instante >= :desde
             GROUP BY metodo, rota
            -- Endereço que só respondeu "não encontrado" é sondagem, não rota:
            -- não tem desempenho a medir e escondia as rotas de verdade.
            HAVING count(*) FILTER (WHERE status <> 404) > 0
             ORDER BY total DESC
             LIMIT 200
            """,
            desde=desde,
        )

    def erros(self, desde: datetime) -> list[dict]:
        return self._linhas(
            """
            SELECT metodo, rota, status, count(*) AS quantidade, max(instante) AS ultima
              FROM requisicao_log
             WHERE instante >= :desde AND status >= 400
             GROUP BY metodo, rota, status
             ORDER BY quantidade DESC, ultima DESC
             LIMIT 50
            """,
            desde=desde,
        )

    def total_de_erros(self, desde: datetime) -> int:
        return self.db.execute(
            text("SELECT count(*) FROM requisicao_log WHERE instante >= :desde AND status >= 400"),
            {"desde": desde},
        ).scalar_one()

    def lentas(self, desde: datetime) -> list[dict]:
        return self._linhas(
            """
            SELECT r.instante, r.metodo, r.rota, r.status, r.duracao_ms, r.ip, v.google_email AS email
              FROM requisicao_log r
              LEFT JOIN vendedor v ON v.id = r.vendedor_id
             WHERE r.instante >= :desde AND r.eh_lenta
             ORDER BY r.duracao_ms DESC
             LIMIT 100
            """,
            desde=desde,
        )

    def atores(self, desde: datetime) -> list[dict]:
        """Quem acessou: uma linha por conta (com todos os IPs dela) e uma por
        IP para quem não estava logado. OUTER JOIN: conta apagada não some."""
        return self._linhas(
            """
            SELECT a.*, v.google_email AS email, coalesce(v.ativo, true) AS ativa
              FROM (
                SELECT vendedor_id,
                       count(*)                                  AS total,
                       count(DISTINCT rota)                      AS rotas,
                       count(*) FILTER (WHERE status = 404)      AS nao_encontrados,
                       count(*) FILTER (WHERE status >= 400)     AS erros,
                       max(instante)                             AS ultimo,
                       array_agg(DISTINCT ip)                    AS ips
                  FROM requisicao_log
                 WHERE instante >= :desde
                 GROUP BY vendedor_id, CASE WHEN vendedor_id IS NULL THEN ip END
              ) a
              LEFT JOIN vendedor v ON v.id = a.vendedor_id
             ORDER BY a.total DESC
             LIMIT 300
            """,
            desde=desde,
        )

    def passos(self, desde: datetime, vendedor_id: uuid.UUID | None, ip: str | None) -> list[dict]:
        consulta = (
            select(RequisicaoLog.instante, RequisicaoLog.metodo, RequisicaoLog.rota,
                   RequisicaoLog.status, RequisicaoLog.duracao_ms, RequisicaoLog.ip)
            .where(RequisicaoLog.instante >= desde)
            .order_by(RequisicaoLog.instante.desc())
            .limit(LIMITE_PASSOS)
        )
        if vendedor_id is not None:
            consulta = consulta.where(RequisicaoLog.vendedor_id == vendedor_id)
        else:
            consulta = consulta.where(RequisicaoLog.ip == ip, RequisicaoLog.vendedor_id.is_(None))
        return [dict(r._mapping) for r in self.db.execute(consulta)]

    def web_vitals(self, desde: datetime) -> list[dict]:
        return self._linhas(
            """
            SELECT nome, pagina,
                   count(*)                                                AS amostras,
                   percentile_disc(0.75) WITHIN GROUP (ORDER BY valor)     AS p75,
                   count(*) FILTER (WHERE nota = 'good')                   AS boas,
                   count(*) FILTER (WHERE nota = 'needs-improvement')      AS medias,
                   count(*) FILTER (WHERE nota = 'poor')                   AS ruins
              FROM web_vital
             WHERE instante >= :desde
             GROUP BY nome, pagina
             ORDER BY nome, amostras DESC
            """,
            desde=desde,
        )

    # ---------------------------------------------------------- bloqueios
    def ips_bloqueados(self) -> list[IpBloqueado]:
        return list(self.db.scalars(select(IpBloqueado).order_by(IpBloqueado.bloqueado_em.desc())))

    def bloquear_ip(self, ip: str, motivo: str | None, por: str | None) -> IpBloqueado:
        existente = self.db.get(IpBloqueado, ip)
        if existente is not None:
            return existente
        registro = IpBloqueado(ip=ip, motivo=motivo, bloqueado_por=por)
        self.db.add(registro)
        self.db.commit()
        return registro

    def desbloquear_ip(self, ip: str) -> None:
        self.db.execute(delete(IpBloqueado).where(IpBloqueado.ip == ip))
        self.db.commit()

    def vendedor(self, vendedor_id: uuid.UUID) -> Vendedor | None:
        return self.db.get(Vendedor, vendedor_id)

    def marcar_conta(self, vendedor: Vendedor, ativa: bool) -> None:
        vendedor.ativo = ativa
        self.db.commit()

    # ---------------------------------------------------------- escrita
    def registrar_web_vital(self, vital: WebVital) -> None:
        self.db.add(vital)
        self.db.commit()

    def apagar_antigos(self, dias: int) -> int:
        """Retenção (LGPD): apaga o que passou do prazo. Devolve as requisições apagadas."""
        limite = datetime.now(timezone.utc) - timedelta(days=dias)
        apagadas = self.db.execute(delete(RequisicaoLog).where(RequisicaoLog.instante < limite)).rowcount
        self.db.execute(delete(WebVital).where(WebVital.instante < limite))
        self.db.commit()
        return apagadas
