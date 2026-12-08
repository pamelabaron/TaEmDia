"""Regras da exclusão de conta (RN-E01 a RN-E03).

Funções puras: recebem datas e textos, devolvem datas e textos. O prazo de
guarda não é gravado: sai da data do pedido e da assinatura, como o status da
parcela. Ver docs/especificacoes/exclusao-de-conta.md.
"""
import hashlib
from datetime import date, timedelta

#: Dias que a conta excluída fica guardada, no mínimo (RN-E01).
DIAS_DE_GUARDA = 30


def guardar_ate(excluida_em: date, assinatura_valida_ate: date | None) -> date:
    """Último dia em que a pessoa ainda pode voltar (RN-E01).

    O maior entre 30 dias depois do pedido e o fim da assinatura: quem pagou
    não perde os dias que pagou por ter desistido no meio do caminho.
    """
    minimo = excluida_em + timedelta(days=DIAS_DE_GUARDA)
    if assinatura_valida_ate is None:
        return minimo
    return max(minimo, assinatura_valida_ate)


def pode_reativar(guardada_ate: date, hoje: date) -> bool:
    """Ainda dá para voltar? O último dia do prazo conta."""
    return hoje <= guardada_ate


def impressao_do_email(email: str) -> str:
    """Impressão (SHA-256) do e-mail, para lembrar quem já usou o teste (RN-E03).

    Guardamos a impressão, não o e-mail: dá para conferir "esse e-mail já
    testou?" sem manter o dado pessoal depois que a conta foi apagada (LGPD).
    """
    return hashlib.sha256(email.strip().lower().encode()).hexdigest()
