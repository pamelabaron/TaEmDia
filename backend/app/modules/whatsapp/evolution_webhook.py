"""Leitura do corpo que a Evolution API manda ao webhook (UC09).

A Evolution avisa de tudo pelo mesmo endereço: mensagem recebida, mensagem que
o próprio vendedor mandou, conexão caiu, QR Code novo. Aqui só interessa a
primeira. Função pura: recebe o JSON e devolve a mensagem, ou None para
qualquer outra coisa.

Formato (Evolution API v2, evento "messages.upsert"):
    {"event": "messages.upsert", "instance": "taemdia-<id>",
     "data": {"key": {"remoteJid": "5547...@s.whatsapp.net", "fromMe": false},
              "message": {"conversation": "1"}}}
"""
from dataclasses import dataclass

EVENTO_MENSAGEM = "messages.upsert"
SUFIXO_TELEFONE = "@s.whatsapp.net"


@dataclass(frozen=True)
class MensagemDoWebhook:
    instancia: str
    numero: str
    texto: str


def _telefone(chave: dict) -> str | None:
    """O número do remetente.

    Versões novas do WhatsApp às vezes identificam o contato por um código
    ("...@lid") em vez do telefone, e mandam o telefone num campo à parte.
    Procura nos dois; grupo ("@g.us") não tem telefone e fica de fora.
    """
    for campo in ("remoteJid", "remoteJidAlt", "senderPn"):
        valor = chave.get(campo)
        if isinstance(valor, str) and valor.endswith(SUFIXO_TELEFONE):
            return valor[: -len(SUFIXO_TELEFONE)]
    return None


def _texto(mensagem: dict) -> str | None:
    texto = mensagem.get("conversation")
    if not texto:
        estendida = mensagem.get("extendedTextMessage")
        texto = estendida.get("text") if isinstance(estendida, dict) else None
    return texto if isinstance(texto, str) and texto.strip() else None


def ler_mensagem(corpo: dict) -> MensagemDoWebhook | None:
    if not isinstance(corpo, dict) or corpo.get("event") != EVENTO_MENSAGEM:
        return None
    dados = corpo.get("data")
    if not isinstance(dados, dict):
        return None
    chave = dados.get("key")
    mensagem = dados.get("message")
    if not isinstance(chave, dict) or not isinstance(mensagem, dict):
        return None
    if chave.get("fromMe"):
        return None  # o próprio vendedor escreveu, não é resposta de devedor

    numero = _telefone(chave)
    texto = _texto(mensagem)
    instancia = corpo.get("instance")
    if not numero or not texto or not isinstance(instancia, str):
        return None
    return MensagemDoWebhook(instancia=instancia, numero=numero, texto=texto)
