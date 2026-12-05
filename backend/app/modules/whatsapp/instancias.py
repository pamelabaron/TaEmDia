"""Uma conexão de WhatsApp por vendedor (RFC 5.3.7, RNF07).

Na Evolution API cada número conectado é uma "instância". O nome da instância
de cada vendedor sai do id dele, sempre igual. Assim não precisa de coluna no
banco para guardar o nome, e o webhook descobre de quem é a mensagem só de ler
o nome da instância que a recebeu.
"""
import uuid

from app.core.config import settings


def _prefixo() -> str:
    return f"{settings.EVOLUTION_INSTANCIA}-"


def nome_da_instancia(vendedor_id: uuid.UUID) -> str:
    """Ex.: "taemdia-3f2a0c1e-8d4b-4f6a-9c2e-1b7d5e9a0f11"."""
    return f"{_prefixo()}{vendedor_id}"


def vendedor_da_instancia(nome: str | None) -> uuid.UUID | None:
    """O caminho inverso. Nome que não é nosso devolve None, nunca erro:
    quem chama é o webhook, e corpo estranho não pode derrubá-lo."""
    if not nome or not nome.startswith(_prefixo()):
        return None
    try:
        return uuid.UUID(nome[len(_prefixo()):])
    except ValueError:
        return None
