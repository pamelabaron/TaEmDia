"""Regras do painel de monitoramento sobre o que o repository devolve."""
from __future__ import annotations

import ipaddress
import platform
import time
import uuid
from datetime import datetime, timezone

from app.modules.monitoramento.coletor import coletor
from app.modules.monitoramento.models import WebVital
from app.modules.monitoramento.porteiro import bloqueios
from app.modules.monitoramento.regras import (
    janela,
    nivel_de_risco,
    saude_da_rota,
    tendencia_pct,
)
from app.modules.monitoramento.repository import LIMITE_PASSOS, MonitoramentoRepository

INICIO_DO_PROCESSO = time.monotonic()
RETENCAO_DIAS = 14


class ContaProtegidaError(Exception):
    """A administração tentou bloquear a si mesma ou outra conta da administração."""


class ContaNaoEncontradaError(Exception):
    pass


def _memoria_mb() -> int | None:
    """Memória que este processo usa (RSS). Só existe no Linux, que é o servidor."""
    try:
        with open("/proc/self/status", encoding="ascii") as arquivo:
            for linha in arquivo:
                if linha.startswith("VmRSS:"):
                    return int(linha.split()[1]) // 1024
    except OSError:
        return None
    return None


def ip_valido(ip: str) -> str:
    """Normaliza o IP. Levanta ValueError para o que não é IP."""
    return str(ipaddress.ip_address(ip.strip()))


class MonitoramentoService:
    def __init__(self, repo: MonitoramentoRepository) -> None:
        self.repo = repo

    @staticmethod
    def _desde(periodo: str | None) -> datetime:
        return datetime.now(timezone.utc) - janela(periodo)

    def visao_geral(self, periodo: str | None) -> dict:
        v = self.repo.visao_geral(self._desde(periodo))
        total = v["total"]
        return {
            "total": total,
            "erros": v["erros"],
            "lentas": v["lentas"],
            "latencia_media_ms": int(v["latencia_media_ms"]),
            "taxa_erro": round(v["erros"] / total, 4) if total else 0.0,
            "tempo_no_ar_s": int(time.monotonic() - INICIO_DO_PROCESSO),
            "memoria_mb": _memoria_mb(),
            "python": platform.python_version(),
            "descartadas": coletor.descartadas,
            "retencao_dias": RETENCAO_DIAS,
        }

    def linha_do_tempo(self, periodo: str | None) -> dict:
        passo = "day" if periodo in ("7d", "14d") else "hour"
        pontos = self.repo.linha_do_tempo(self._desde(periodo), passo)
        for p in pontos:
            p["media_ms"] = int(p["media_ms"])
        pico = max(pontos, key=lambda p: p["total"], default=None)
        return {
            "passo": "dia" if passo == "day" else "hora",
            "pontos": pontos,
            "pico": pico if pico and pico["total"] else None,
            "tendencia_pct": tendencia_pct([p["total"] for p in pontos]),
        }

    def rotas(self, periodo: str | None) -> list[dict]:
        rotas = self.repo.rotas(self._desde(periodo))
        for r in rotas:
            r["media_ms"] = int(r["media_ms"])
            taxa = r["erros"] / r["total"] if r["total"] else 0.0
            r["taxa_erro"] = round(taxa, 4)
            r["saude"] = saude_da_rota(r["p95_ms"], taxa)
        return rotas

    def erros(self, periodo: str | None) -> dict:
        desde = self._desde(periodo)
        return {"total": self.repo.total_de_erros(desde), "itens": self.repo.erros(desde)}

    def lentas(self, periodo: str | None) -> list[dict]:
        return self.repo.lentas(self._desde(periodo))

    def atores(self, periodo: str | None) -> list[dict]:
        atores = self.repo.atores(self._desde(periodo))
        for a in atores:
            a["vendedor_id"] = str(a["vendedor_id"]) if a["vendedor_id"] else None
            a["ips"] = sorted(a["ips"] or [])
            a["risco"] = nivel_de_risco(
                total=a["total"], rotas_unicas=a["rotas"],
                nao_encontrados=a["nao_encontrados"], autenticado=a["vendedor_id"] is not None,
            )
            a["ips_bloqueados"] = [ip for ip in a["ips"] if ip in bloqueios.ips]
        return atores

    def ator(self, periodo: str | None, vendedor_id: uuid.UUID | None, ip: str | None) -> dict:
        passos = self.repo.passos(self._desde(periodo), vendedor_id, ip)
        return {"passos": passos, "cortado": len(passos) >= LIMITE_PASSOS, "limite": LIMITE_PASSOS}

    def web_vitals(self, periodo: str | None) -> list[dict]:
        return self.repo.web_vitals(self._desde(periodo))

    # ---------------------------------------------------------- bloqueios
    def ips_bloqueados(self) -> list:
        return self.repo.ips_bloqueados()

    def bloquear_ip(self, ip: str, motivo: str | None, por: str | None):
        registro = self.repo.bloquear_ip(ip_valido(ip), motivo, por)
        bloqueios.ips.add(registro.ip)  # vale já neste processo; o outro relê em 1 min
        return registro

    def email_de(self, vendedor_id: uuid.UUID) -> str | None:
        vendedor = self.repo.vendedor(vendedor_id)
        return vendedor.google_email if vendedor else None

    def desbloquear_ip(self, ip: str) -> None:
        self.repo.desbloquear_ip(ip)
        bloqueios.ips.discard(ip)

    def marcar_conta(self, vendedor_id: uuid.UUID, ativa: bool, eh_admin) -> None:
        """Bloqueia ou desbloqueia uma conta. `eh_admin(vendedor_id)` diz se a
        conta é da administração, que não pode ser bloqueada."""
        vendedor = self.repo.vendedor(vendedor_id)
        if vendedor is None:
            raise ContaNaoEncontradaError()
        if not ativa and eh_admin(vendedor_id):
            raise ContaProtegidaError()
        self.repo.marcar_conta(vendedor, ativa)
        if ativa:
            bloqueios.contas.discard(vendedor_id)
        else:
            bloqueios.contas.add(vendedor_id)

    # ---------------------------------------------------------- web vitals
    def registrar_web_vital(self, nome: str, valor: float, nota: str, pagina: str,
                            vendedor_id: uuid.UUID) -> None:
        self.repo.registrar_web_vital(WebVital(
            nome=nome, valor=valor, nota=nota, pagina=pagina[:120], vendedor_id=vendedor_id,
        ))

    def limpar_antigos(self) -> int:
        return self.repo.apagar_antigos(RETENCAO_DIAS)
