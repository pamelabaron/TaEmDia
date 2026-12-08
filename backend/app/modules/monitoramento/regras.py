"""Regras do painel de monitoramento, como funções puras.

Ver docs/especificacoes/painel-de-monitoramento.md.
"""
from datetime import timedelta

PERIODOS = {
    "1h": timedelta(hours=1),
    "24h": timedelta(hours=24),
    "7d": timedelta(days=7),
    "14d": timedelta(days=14),
}
PERIODO_PADRAO = "24h"

#: Acima disto a requisição conta como lenta.
LENTA_MS = 2000


def janela(periodo: str | None) -> timedelta:
    """O tamanho do período pedido. Valor desconhecido cai nas últimas 24h."""
    return PERIODOS.get(periodo or "", PERIODOS[PERIODO_PADRAO])


def nivel_de_risco(total: int, rotas_unicas: int, nao_encontrados: int, autenticado: bool) -> str:
    """Quão suspeito é quem acessa (mesmo cálculo do painel do Dereck).

    Robô se revela pelos pedidos a rotas que não existem e pela variedade de
    rotas, não pelo volume: quem usa o sistema de verdade faz muitos pedidos.
    """
    pontos = 0.0
    if total > 0:
        pontos += 40 * (nao_encontrados / total)
    if total >= 5:
        pontos += 35 * min(rotas_unicas / total, 1.0)
    if not autenticado:
        pontos += 15
    if total >= 500:
        pontos += 10
    elif total >= 200:
        pontos += 5

    if pontos >= 60:
        return "critico"
    if pontos >= 35:
        return "alto"
    if pontos >= 15:
        return "medio"
    return "baixo"


def saude_da_rota(p95_ms: float, taxa_erro: float) -> str:
    """Etiqueta da rota na aba Performance."""
    if p95_ms > 5000 or taxa_erro > 0.05:
        return "critico"
    if p95_ms > 1000 or taxa_erro > 0.01:
        return "atencao"
    return "saudavel"


def tendencia_pct(totais: list[int]) -> float | None:
    """Quanto a segunda metade do período cresceu sobre a primeira, em %.

    Sem movimento na primeira metade não há base para comparar: devolve None.
    """
    if not totais:
        return None
    meio = len(totais) // 2
    antes, depois = sum(totais[:meio]), sum(totais[meio:])
    if antes == 0:
        return None
    return round((depois - antes) / antes * 100, 1)
