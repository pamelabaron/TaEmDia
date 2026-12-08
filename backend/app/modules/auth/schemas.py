"""Formatos de dados da autenticação."""
import uuid
from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class TokenOut(BaseModel):
    """Resposta do login: o token JWT e como usá-lo."""
    access_token: str
    token_type: str = "bearer"


class VendedorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    google_email: str
    nome: str
    whatsapp_numero: str | None
    foto_url: str | None = None
    # Derivado de ADMIN_EMAILS no servidor, nunca gravado no banco. Serve só
    # para o frontend decidir se mostra o item de menu: a porta de verdade é o
    # 403 que exigir_admin devolve.
    administrador: bool = False


class ExcluirContaIn(BaseModel):
    """Pedido de exclusão: a pessoa digita o próprio e-mail para confirmar."""
    confirmacao: str = Field(max_length=320)


class ExcluirContaOut(BaseModel):
    """Até quando dá para voltar atrás entrando de novo (RN-E01)."""
    guardada_ate: date
