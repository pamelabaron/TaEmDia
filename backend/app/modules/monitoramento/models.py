"""Tabelas do painel de monitoramento. Retenção de 14 dias (limpeza diária).

Sem chave estrangeira para o vendedor, de propósito: apagar uma conta não pode
falhar por causa do histórico de acessos, e o registro de quem fez o quê
continua valendo depois.
"""
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Float, Index, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.relogio import agora_utc
from app.db.session import Base


class RequisicaoLog(Base):
    """Uma linha por requisição que passou pela API."""
    __tablename__ = "requisicao_log"
    __table_args__ = (
        Index("ix_requisicao_log_instante", "instante"),
        Index("ix_requisicao_log_vendedor", "vendedor_id", "instante"),
        Index("ix_requisicao_log_ip", "ip", "instante"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    instante: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # Rota padrão ("/clientes/{cliente_id}"), nunca o id real.
    rota: Mapped[str] = mapped_column(String(200), nullable=False)
    metodo: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[int] = mapped_column(Integer, nullable=False)
    duracao_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    ip: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    vendedor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    eh_erro: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    eh_lenta: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class IpBloqueado(Base):
    """IP barrado pela administração no painel."""
    __tablename__ = "ip_bloqueado"

    ip: Mapped[str] = mapped_column(String(64), primary_key=True)
    motivo: Mapped[str | None] = mapped_column(String(200), nullable=True)
    bloqueado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=agora_utc)
    bloqueado_por: Mapped[str | None] = mapped_column(String, nullable=True)


class WebVital(Base):
    """Velocidade de uma tela, medida no navegador de quem usa."""
    __tablename__ = "web_vital"
    __table_args__ = (Index("ix_web_vital_instante", "instante"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    instante: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=agora_utc)
    nome: Mapped[str] = mapped_column(String(8), nullable=False)
    valor: Mapped[float] = mapped_column(Float, nullable=False)
    nota: Mapped[str] = mapped_column(String(24), nullable=False)
    pagina: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    vendedor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
