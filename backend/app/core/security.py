"""Emissão e validação de tokens JWT (a "sessão" do vendedor após o login)."""
import uuid
from datetime import datetime, timedelta, timezone

from jose import JWTError, jwt

from app.core.config import settings

ALGORITHM = "HS256"


def criar_access_token(vendedor_id: uuid.UUID) -> str:
    """Gera um JWT assinado com o id do vendedor, a hora de emissão e a de
    expiração. A emissão (`iat`) diz ao porteiro se o token é anterior a uma
    exclusão de conta (RN-E04)."""
    agora = datetime.now(timezone.utc)
    expira = agora + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload = {"sub": str(vendedor_id), "iat": agora, "exp": expira}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=ALGORITHM)


def ler_access_token(token: str) -> tuple[uuid.UUID, datetime | None] | None:
    """Valida o token e devolve o vendedor_id e a hora de emissão (UTC, sem
    fuso), ou None se inválido. Token antigo, sem `iat`, vem com emissão None."""
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[ALGORITHM])
        sub = payload.get("sub")
        if not sub:
            return None
        iat = payload.get("iat")
        emitido = (datetime.fromtimestamp(iat, timezone.utc).replace(tzinfo=None)
                   if isinstance(iat, (int, float)) else None)
        return uuid.UUID(sub), emitido
    except (JWTError, ValueError):
        return None


def validar_access_token(token: str) -> uuid.UUID | None:
    """Valida a assinatura e a expiração. Retorna o vendedor_id, ou None se inválido."""
    lido = ler_access_token(token)
    return lido[0] if lido else None
