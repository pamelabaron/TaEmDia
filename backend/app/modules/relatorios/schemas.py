"""Formatos de saída do dashboard."""
import uuid
from datetime import date

from pydantic import BaseModel


class RecebimentoMes(BaseModel):
    mes: str  # "2026-08"
    total: float


class ClienteEmAtraso(BaseModel):
    id: uuid.UUID
    nome: str
    valor_atrasado: float


class DashboardOut(BaseModel):
    total_a_receber: float
    recebido_no_mes: float
    em_atraso: float
    clientes_inadimplentes: int
    recebimentos_mensais: list[RecebimentoMes]
    clientes_em_atraso: list[ClienteEmAtraso]


class RankingClienteOut(BaseModel):
    id: uuid.UUID
    nome: str
    classificacao: str  # bom | regular | inadimplente | sem_historico
    percentual_em_dia: float
    media_dias_atraso: float
    percentual_pago_atrasado: float = 0.0
    percentual_vencido: float = 0.0
    total_avaliadas: int


class RankingOut(BaseModel):
    bons: int
    regulares: int
    inadimplentes: int
    sem_historico: int
    clientes: list[RankingClienteOut]


class ResumoDoDiaOut(BaseModel):
    """Os números de um dia, para a tela e para o PDF."""

    dia: date
    houve_atividade: bool
    cobrancas_enviadas: int
    cobrancas_falharam: int
    pagamentos: int
    valor_recebido: float
    sem_resposta: int
    #: Chave é a opção respondida pelo devedor; valor é quantas vezes veio.
    respostas: dict[str, int]
    #: Rótulo legível de cada opção, para a tela não repetir esse texto.
    rotulos: dict[str, str]
