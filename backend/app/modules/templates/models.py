"""Modelo de Template de Mensagem de cobrança. Ver docs/modelo-de-dados.md."""
import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Index, String, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.core.relogio import agora_utc


class TemplateMensagem(Base):
    __tablename__ = "template_mensagem"
    # Vários textos por tipo (RF21), mas só UM em uso por tipo e vendedor: é o
    # que a cobrança manda. O índice parcial garante isso no próprio banco.
    __table_args__ = (
        Index("uq_template_em_uso_por_tipo", "vendedor_id", "tipo",
              unique=True, postgresql_where=text("em_uso")),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vendedor_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True, nullable=False)
    tipo: Mapped[str] = mapped_column(String, nullable=False)  # lembrete | vencimento | atraso
    titulo: Mapped[str] = mapped_column(String, nullable=False)
    corpo: Mapped[str] = mapped_column(Text, nullable=False)
    is_padrao: Mapped[bool] = mapped_column(Boolean, default=False)
    # Chave Ligada/Desligada do TIPO: todos os textos do tipo têm o mesmo valor.
    ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    em_uso: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"),
                                         nullable=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)
