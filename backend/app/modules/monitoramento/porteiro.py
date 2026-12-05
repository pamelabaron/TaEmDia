"""O porteiro: anota cada requisição e barra IP ou conta bloqueados.

Middleware ASGI puro, na frente de todas as rotas. Ele faz duas coisas:

1. Antes da rota: se o IP ou a conta estão bloqueados, responde 403 ali mesmo.
   A conta sai do token, sem consultar o banco, e a lista de bloqueios mora em
   memória (relida a cada minuto). Por isso bloquear corta também quem já
   estava com a sessão aberta, sem custar uma consulta por requisição.
2. Depois da resposta: deixa o bilhete da requisição no coletor.

Ver docs/especificacoes/painel-de-monitoramento.md.
"""
from __future__ import annotations

import json
import time
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import ler_access_token
from app.modules.monitoramento.coletor import Amostra, coletor

#: Caminhos que o porteiro não anota: o monitor de saúde e o próprio painel
#: (senão o painel mediria a si mesmo a cada atualização). O webhook do WhatsApp
#: também fica de fora: quem chama é o serviço, não uma pessoa.
NAO_ANOTAR = ("/health", "/admin/monitoramento", "/web-vitals", "/whatsapp/webhook")

#: Caminhos que IP bloqueado ainda alcança. A administração pode estar na mesma
#: rede de quem foi bloqueado e precisa conseguir entrar e desbloquear.
SEMPRE_ABERTOS = ("/health", "/auth/", "/admin/")

#: O que a conta excluída ainda alcança: o login, por onde ela reativa.
ABERTOS_PARA_EXCLUIDA = ("/health", "/auth/google/")


class Bloqueios:
    """IPs e contas barrados, em memória."""

    def __init__(self) -> None:
        self.ips: set[str] = set()
        self.contas: set[uuid.UUID] = set()
        # Contas que a própria pessoa excluiu, com a hora da exclusão (UTC).
        # Só o token emitido antes dela é barrado (RN-E04): quem reativa ganha
        # token novo, e o outro processo, com a lista ainda velha, deixa passar.
        self.excluidas: dict[uuid.UUID, datetime] = {}

    def limpar(self) -> None:
        self.ips = set()
        self.contas = set()
        self.excluidas = {}

    def token_anterior_a_exclusao(self, vendedor_id: uuid.UUID, emitido: datetime | None) -> bool:
        excluida = self.excluidas.get(vendedor_id)
        if excluida is None:
            return False
        # Token sem hora de emissão é de antes desta regra: trata como antigo.
        return emitido is None or emitido <= excluida

    def recarregar(self, sessao: Session | None = None) -> None:
        """Relê do banco. O outro processo da API descobre assim um bloqueio
        feito por este."""
        from app.db.session import SessionLocal
        from app.modules.monitoramento.models import IpBloqueado
        from app.modules.vendedores.models import Vendedor

        propria = sessao is None
        sessao = sessao or SessionLocal()
        try:
            self.ips = set(sessao.scalars(select(IpBloqueado.ip)))
            self.contas = set(sessao.scalars(select(Vendedor.id).where(Vendedor.ativo.is_(False))))
            self.excluidas = dict(sessao.execute(
                select(Vendedor.id, Vendedor.excluida_em).where(Vendedor.excluida_em.is_not(None))
            ).all())
        finally:
            if propria:
                sessao.close()


bloqueios = Bloqueios()


def _cabecalho(scope, nome: bytes) -> str | None:
    for chave, valor in scope.get("headers", []):
        if chave == nome:
            return valor.decode("latin-1")
    return None


def _ip(scope) -> str:
    """O Nginx põe o IP verdadeiro em X-Real-IP; sem ele, o da conexão."""
    real = _cabecalho(scope, b"x-real-ip")
    if real:
        return real.strip()[:64]
    cliente = scope.get("client")
    return (cliente[0] if cliente else "")[:64]


def _token(scope) -> tuple[uuid.UUID, datetime | None] | None:
    """Vendedor e hora de emissão do token, sem consultar o banco."""
    autorizacao = _cabecalho(scope, b"authorization") or ""
    if not autorizacao.lower().startswith("bearer "):
        return None
    return ler_access_token(autorizacao[7:].strip())


class PorteiroDeMonitoramento:
    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        caminho: str = scope.get("path", "")
        metodo: str = scope.get("method", "")
        ip = _ip(scope)
        lido = _token(scope)
        vendedor_id, emitido = lido if lido else (None, None)

        if not caminho.startswith(SEMPRE_ABERTOS) and (
            ip in bloqueios.ips or (vendedor_id is not None and vendedor_id in bloqueios.contas)
        ):
            await _responder_bloqueado(send)
            return

        # Conta excluída pela própria pessoa: a sessão que estava aberta cai
        # (401 faz a tela voltar para a entrada). Só o login fica aberto, que é
        # por onde ela reativa.
        if (vendedor_id is not None and not caminho.startswith(ABERTOS_PARA_EXCLUIDA)
                and bloqueios.token_anterior_a_exclusao(vendedor_id, emitido)):
            await _responder_conta_excluida(send)
            return

        inicio = time.perf_counter()
        status = {"codigo": 500}

        async def enviar(mensagem):
            if mensagem["type"] == "http.response.start":
                status["codigo"] = mensagem["status"]
            await send(mensagem)

        try:
            await self.app(scope, receive, enviar)
        finally:
            if metodo != "OPTIONS" and not caminho.startswith(NAO_ANOTAR):
                rota = scope.get("route")
                coletor.registrar(Amostra(
                    instante=datetime.now(timezone.utc),
                    # A rota padrão, sem o id real. Caminho que não existe fica
                    # como veio: quem sonda o sistema se revela por ele.
                    rota=(getattr(rota, "path", None) or caminho)[:200],
                    metodo=metodo[:10],
                    status=status["codigo"],
                    duracao_ms=int((time.perf_counter() - inicio) * 1000),
                    ip=ip,
                    vendedor_id=vendedor_id,
                ))


async def _responder_conta_excluida(send) -> None:
    corpo = json.dumps({"detail": "Esta conta foi excluída. Entre de novo para reativar."}).encode()
    await send({
        "type": "http.response.start",
        "status": 401,
        "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(corpo)).encode())],
    })
    await send({"type": "http.response.body", "body": corpo})


async def _responder_bloqueado(send) -> None:
    corpo = json.dumps({"detail": "Acesso bloqueado pela administração."}).encode()
    await send({
        "type": "http.response.start",
        "status": 403,
        "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(corpo)).encode())],
    })
    await send({"type": "http.response.body", "body": corpo})
