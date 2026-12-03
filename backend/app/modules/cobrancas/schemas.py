"""Formatos de dados das cobranças."""
import uuid
from datetime import datetime

from pydantic import BaseModel


class CobrancaLogOut(BaseModel):
    id: uuid.UUID
    cliente_id: uuid.UUID | None
    cliente_nome: str
    parcela_id: uuid.UUID | None
    tipo: str
    conteudo: str
    status: str
    #: Saiu pelo simulador: foi registrada, mas não chegou a ninguém. A tela
    #: mostra "Simulada" no lugar de "Enviada".
    simulada: bool = False
    criado_em: datetime


class StatusWhatsAppOut(BaseModel):
    conectado: bool
    numero: str | None = None
    qrcode: str | None = None
    detalhe: str = ""
    modo_simulador: bool = False


class ResultadoRespostaOut(BaseModel):
    processada: bool
    motivo: str
    opcao: str | None = None
