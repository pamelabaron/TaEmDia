"""Envio de e-mail (resumo diário). Ver docs/especificacoes/resumo-por-email.md.

Mesmo desenho da camada do WhatsApp: o resto do sistema fala só com
`EmailClient`, e duas implementações cumprem o contrato. O simulador registra
e não envia; o Gmail envia de verdade pela conta do projeto (SMTP com TLS).

Só o resumo da vendedora vai por e-mail. As cobranças aos clientes continuam
só pelo WhatsApp.
"""
from __future__ import annotations

import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Protocol, Sequence

from app.core.config import settings

logger = logging.getLogger(__name__)

#: Um servidor de e-mail que não responde não pode segurar o agendador.
TEMPO_LIMITE_S = 20


@dataclass
class ResultadoEnvio:
    sucesso: bool
    detalhe: str = ""


@dataclass(frozen=True)
class Anexo:
    nome: str
    conteudo: bytes
    tipo: str = "application/pdf"


class EmailClient(Protocol):
    def enviar(self, para: str, assunto: str, texto: str,
               anexos: Sequence[Anexo] = ()) -> ResultadoEnvio: ...


class SimuladorEmailClient:
    """Registra o e-mail sem enviar. Usado sem a senha configurada e nos testes."""

    def __init__(self) -> None:
        self.enviados: list[tuple[str, str, str, list[Anexo]]] = []

    def enviar(self, para: str, assunto: str, texto: str,
               anexos: Sequence[Anexo] = ()) -> ResultadoEnvio:
        self.enviados.append((para, assunto, texto, list(anexos)))
        logger.info("[SIMULADOR] E-mail para %s: %s", para, assunto)
        return ResultadoEnvio(sucesso=True, detalhe="simulado")


class SmtpEmailClient:
    """Envio de verdade, por SMTP com STARTTLS (o Gmail usa a porta 587)."""

    def __init__(self, host: str, porta: int, usuario: str, senha: str, remetente: str) -> None:
        self.host = host
        self.porta = porta
        self.usuario = usuario
        self.senha = senha
        self.remetente = remetente

    def _montar(self, para: str, assunto: str, texto: str, anexos: Sequence[Anexo]) -> EmailMessage:
        mensagem = EmailMessage()
        mensagem["From"] = self.remetente
        mensagem["To"] = para
        mensagem["Subject"] = assunto
        mensagem.set_content(texto)
        for anexo in anexos:
            principal, _, secundario = anexo.tipo.partition("/")
            mensagem.add_attachment(anexo.conteudo, maintype=principal, subtype=secundario,
                                    filename=anexo.nome)
        return mensagem

    def enviar(self, para: str, assunto: str, texto: str,
               anexos: Sequence[Anexo] = ()) -> ResultadoEnvio:
        mensagem = self._montar(para, assunto, texto, anexos)
        try:
            with smtplib.SMTP(self.host, self.porta, timeout=TEMPO_LIMITE_S) as servidor:
                # TLS antes do login: sem ele a senha viajaria aberta.
                servidor.starttls(context=ssl.create_default_context())
                servidor.login(self.usuario, self.senha)
                servidor.send_message(mensagem)
            return ResultadoEnvio(sucesso=True, detalhe="enviado")
        except smtplib.SMTPAuthenticationError:
            # Erro mais provável na primeira configuração: a senha da conta no
            # lugar da senha de app.
            logger.warning("E-mail: o Gmail recusou o usuário ou a senha de app.")
            return ResultadoEnvio(sucesso=False, detalhe="O Gmail recusou o usuário ou a senha de app.")
        except (smtplib.SMTPException, OSError) as erro:
            logger.warning("E-mail não enviado: %s", erro)
            return ResultadoEnvio(sucesso=False, detalhe=f"Falha de conexão: {erro}")


_simulador = SimuladorEmailClient()


def get_email_client() -> EmailClient:
    """Gmail quando usuário e senha de app estão no .env; senão, o simulador."""
    if settings.SMTP_USUARIO and settings.SMTP_SENHA:
        return SmtpEmailClient(
            host=settings.SMTP_HOST,
            porta=settings.SMTP_PORTA,
            usuario=settings.SMTP_USUARIO,
            senha=settings.SMTP_SENHA,
            remetente=settings.EMAIL_REMETENTE or settings.SMTP_USUARIO,
        )
    return _simulador
