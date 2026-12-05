"""Lembrança de quem já usou os dias de teste (RN-E03).

Sem ligação com a tabela de vendedor, de propósito: a linha precisa sobreviver
à conta apagada. Guarda só a impressão do e-mail, nunca o e-mail.
"""
from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.relogio import agora_utc
from app.db.session import Base


class EmailComTeste(Base):
    __tablename__ = "email_com_teste"

    impressao: Mapped[str] = mapped_column(String(64), primary_key=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)
