"""Camada de abstração do WhatsApp (RFC 5.3.7).

Nenhum outro módulo importa a biblioteca de integração diretamente: todos falam
com a interface `WhatsAppClient`. Isso permite trocar a implementação (simulador
<-> Evolution API) sem alterar o resto do sistema.
"""
from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import settings
from app.modules.clientes.regras import formatar_telefone
from app.modules.whatsapp.instancias import nome_da_instancia

logger = logging.getLogger(__name__)


#: Começo do detalhe quando o serviço do WhatsApp não respondeu (fora do ar ou
#: número desconectado). Diferente de um número recusado, que é erro de um
#: cliente só.
FALHA_DE_CONEXAO = "Falha de conexão"


@dataclass
class ResultadoEnvio:
    """Resultado de uma tentativa de envio."""
    sucesso: bool
    detalhe: str = ""


@dataclass
class StatusConexao:
    """Estado da conexão com o WhatsApp."""
    conectado: bool
    numero: str | None = None
    qrcode: str | None = None  # imagem base64 para escanear, quando desconectado
    detalhe: str = ""


class WhatsAppClient(Protocol):
    """Contrato que qualquer implementação de WhatsApp deve cumprir."""

    def enviar_mensagem(self, numero: str, texto: str) -> ResultadoEnvio: ...

    def status(self) -> StatusConexao: ...

    def desconectar(self) -> None: ...

    def situacao(self) -> str: ...


class SimuladorWhatsAppClient:
    """Implementação de teste: não envia nada de verdade, apenas registra no log.

    Usada enquanto o número real não está conectado, permitindo testar todo o
    fluxo de cobrança (agendamento, templates, regras e histórico) sem depender
    do celular.
    """

    def __init__(self) -> None:
        self.enviadas: list[tuple[str, str]] = []

    def enviar_mensagem(self, numero: str, texto: str) -> ResultadoEnvio:
        self.enviadas.append((numero, texto))
        logger.info("[SIMULADOR] Mensagem para %s: %s", numero, texto)
        return ResultadoEnvio(sucesso=True, detalhe="simulado")

    def status(self) -> StatusConexao:
        return StatusConexao(
            conectado=True,
            numero="(simulador)",
            detalhe="Modo simulador: as mensagens são registradas, mas não enviadas.",
        )

    def desconectar(self) -> None:
        self.enviadas.clear()

    def situacao(self) -> str:
        return "simulador"


class EvolutionWhatsAppClient:
    """Implementação real sobre a Evolution API (REST sobre o WhatsApp Web)."""

    def __init__(self, base_url: str, api_key: str, instancia: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.instancia = instancia

    @property
    def _headers(self) -> dict:
        return {"apikey": self.api_key, "Content-Type": "application/json"}

    def enviar_mensagem(self, numero: str, texto: str) -> ResultadoEnvio:
        url = f"{self.base_url}/message/sendText/{self.instancia}"
        try:
            with httpx.Client(timeout=20) as client:
                resp = client.post(
                    url, headers=self._headers,
                    json={"number": numero, "text": texto},
                )
            if resp.status_code < 300:
                return ResultadoEnvio(sucesso=True, detalhe=str(resp.status_code))
            return ResultadoEnvio(sucesso=False, detalhe=f"HTTP {resp.status_code}: {resp.text[:200]}")
        except httpx.HTTPError as erro:
            return ResultadoEnvio(sucesso=False, detalhe=f"{FALHA_DE_CONEXAO}: {erro}")

    def status(self) -> StatusConexao:
        try:
            with httpx.Client(timeout=15) as client:
                resp = client.get(
                    f"{self.base_url}/instance/connectionState/{self.instancia}",
                    headers=self._headers,
                )
                if resp.status_code == 404:
                    # Primeira vez deste vendedor: a instância dele ainda não
                    # existe. Cria e já devolve o QR Code para escanear.
                    self._criar_instancia(client)
                    return self._pedir_qrcode(client)
                if resp.status_code >= 300:
                    return self._pedir_qrcode(client)
                estado = (resp.json().get("instance") or {}).get("state", "")
                if estado == "open":
                    return StatusConexao(
                        conectado=True,
                        numero=self._numero_conectado(client),
                        detalhe="As cobranças saem por este número.",
                    )
                return self._pedir_qrcode(client)
        except httpx.HTTPError as erro:
            # O detalhe técnico vai para o log. Na tela, só o que a pessoa
            # consegue usar.
            logger.warning("Serviço do WhatsApp sem resposta: %s", erro)
            return StatusConexao(
                conectado=False,
                detalhe="O serviço do WhatsApp está indisponível. Tente de novo em instantes.",
            )

    def situacao(self) -> str:
        """"conectado", "desconectado" ou "indisponivel", só lendo (RF28).

        Diferente de status(): não cria a conexão nem pede QR Code. O painel
        pergunta isto toda vez que abre, e pedir QR Code a cada abertura
        geraria códigos que ninguém lê. Conexão que nunca existiu (404) conta
        como desconectada: as cobranças não estão saindo do mesmo jeito.
        """
        try:
            with httpx.Client(timeout=5) as client:
                resp = client.get(
                    f"{self.base_url}/instance/connectionState/{self.instancia}",
                    headers=self._headers,
                )
        except httpx.HTTPError as erro:
            logger.warning("Serviço do WhatsApp sem resposta: %s", erro)
            return "indisponivel"
        if resp.status_code == 404:
            return "desconectado"
        if resp.status_code >= 300:
            return "indisponivel"
        try:
            estado = (resp.json().get("instance") or {}).get("state", "")
        except (ValueError, AttributeError):
            return "indisponivel"
        return "conectado" if estado == "open" else "desconectado"

    def _numero_conectado(self, client: httpx.Client) -> str | None:
        """O número que leu o QR Code, para a pessoa conferir que é o chip certo.

        Enfeite: se não der para ler, a conexão continua valendo.
        """
        try:
            resp = client.get(
                f"{self.base_url}/instance/fetchInstances",
                headers=self._headers, params={"instanceName": self.instancia},
            )
            dados = resp.json() if resp.status_code < 300 else None
            if not isinstance(dados, list) or not dados:
                return None
            dono = (dados[0].get("ownerJid") or "").split("@")[0]
            return formatar_telefone(dono) or None
        except (httpx.HTTPError, ValueError, AttributeError):
            return None

    def _criar_instancia(self, client: httpx.Client) -> None:
        """Cria a conexão do vendedor na Evolution API (formato da v2)."""
        client.post(
            f"{self.base_url}/instance/create",
            headers=self._headers,
            json={
                "instanceName": self.instancia,
                "integration": "WHATSAPP-BAILEYS",
                "qrcode": True,
            },
        )

    def _pedir_qrcode(self, client: httpx.Client) -> StatusConexao:
        """Busca o QR Code para o vendedor escanear e conectar o número."""
        detalhe = "Leia o código com o WhatsApp do celular que vai enviar as cobranças."
        try:
            resp = client.get(
                f"{self.base_url}/instance/connect/{self.instancia}",
                headers=self._headers,
            )
            dados = resp.json() if resp.status_code < 300 else {}
            qr = dados.get("base64") or dados.get("qrcode", {}).get("base64")
            return StatusConexao(conectado=False, qrcode=qr, detalhe=detalhe)
        except (httpx.HTTPError, ValueError):
            return StatusConexao(conectado=False, detalhe=detalhe)

    def desconectar(self) -> None:
        try:
            with httpx.Client(timeout=15) as client:
                client.delete(
                    f"{self.base_url}/instance/logout/{self.instancia}",
                    headers=self._headers,
                )
        except httpx.HTTPError:
            logger.warning("Falha ao desconectar a instância do WhatsApp.")


_simulador = SimuladorWhatsAppClient()


def get_whatsapp_client(vendedor_id: uuid.UUID) -> WhatsAppClient:
    """O WhatsApp **deste vendedor**. Cada vendedor conecta o próprio número.

    Sem `EVOLUTION_API_KEY` preenchida, o sistema roda em modo simulador. O que
    permite usar e demonstrar todo o fluxo sem um número conectado. O simulador
    é um só para todos: ele não envia nada, então não há número para separar.
    """
    if settings.EVOLUTION_API_URL and settings.EVOLUTION_API_KEY:
        return EvolutionWhatsAppClient(
            base_url=settings.EVOLUTION_API_URL,
            api_key=settings.EVOLUTION_API_KEY,
            instancia=nome_da_instancia(vendedor_id),
        )
    return _simulador
