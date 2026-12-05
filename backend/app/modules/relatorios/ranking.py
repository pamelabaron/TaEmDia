"""Classificação de clientes por comportamento de pagamento (RN15/RN16).

Categorias:
  - inadimplente : tem parcela vencida e ainda sem pagamento
  - bom          : >= 90% das parcelas pagas em dia E média de atraso < 3 dias
  - regular      : os demais (pagou tudo, mas costuma atrasar)
  - sem_historico: sem parcelas com comportamento avaliável no período

Inadimplente é quem DEVE, a mesma conta do Painel (clientes_inadimplentes no
repository). Antes, "mais de 30% das parcelas pagas com atraso" também contava:
quem já tinha pagado tudo aparecia como inadimplente no Ranking, e o Painel não
contava essa pessoa. Mudança pedida pela autora em 2026-12-03.
"""
import uuid
from dataclasses import dataclass
from datetime import date


@dataclass
class ParcelaRanking:
    data_vencimento: date
    data_pagamento: date | None


@dataclass
class Classificacao:
    categoria: str
    percentual_em_dia: float
    media_dias_atraso: float
    total_avaliadas: int
    # As outras duas partes da barra do ranking. Com o em dia, somam 100%.
    percentual_pago_atrasado: float = 0.0
    percentual_vencido: float = 0.0


def classificar(parcelas: list[ParcelaRanking], hoje: date) -> Classificacao:
    """Avalia apenas parcelas com comportamento definido: já pagas, ou vencidas e
    ainda em aberto. Parcelas futuras (ainda não vencidas) são neutras e ignoradas."""
    avaliadas = 0
    em_dia = 0
    pagas_atrasadas = 0
    vencidas = 0
    soma_atraso = 0
    max_dias_aberto = 0

    for p in parcelas:
        if p.data_pagamento is not None:
            atraso = (p.data_pagamento - p.data_vencimento).days
            avaliadas += 1
            if atraso <= 0:
                em_dia += 1
            else:
                soma_atraso += atraso
                pagas_atrasadas += 1
        else:
            dias = (hoje - p.data_vencimento).days
            if dias > 0:  # vencida e em aberto
                avaliadas += 1
                vencidas += 1
                soma_atraso += dias
                max_dias_aberto = max(max_dias_aberto, dias)
            # futura em aberto: neutra, ignorada

    if avaliadas == 0:
        return Classificacao("sem_historico", 0.0, 0.0, 0)

    perc_em_dia = em_dia / avaliadas * 100
    media_atraso = soma_atraso / avaliadas

    if max_dias_aberto > 0:
        categoria = "inadimplente"
    elif perc_em_dia >= 90 and media_atraso < 3:
        categoria = "bom"
    else:
        categoria = "regular"

    return Classificacao(
        categoria, round(perc_em_dia, 1), round(media_atraso, 1), avaliadas,
        percentual_pago_atrasado=round(pagas_atrasadas / avaliadas * 100, 1),
        percentual_vencido=round(vencidas / avaliadas * 100, 1),
    )
