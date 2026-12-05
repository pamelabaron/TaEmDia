"""Corpo de webhook no formato da Evolution API v2, para os testes.

É o que a Evolution manda quando um devedor responde no WhatsApp do vendedor.
"""
import uuid

from app.modules.whatsapp.instancias import nome_da_instancia


def corpo_evolution(vendedor_id: uuid.UUID, numero: str, texto: str) -> dict:
    return {
        "event": "messages.upsert",
        "instance": nome_da_instancia(vendedor_id),
        "data": {
            "key": {"remoteJid": f"{numero}@s.whatsapp.net", "fromMe": False, "id": "ID"},
            "message": {"conversation": texto},
            "messageType": "conversation",
        },
    }
