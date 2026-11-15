/**
 * Valor em reais como se escreve no Brasil: "R$ 1.234,50".
 *
 * Uma função só para todas as telas, igual à do servidor
 * (backend/app/modules/cobrancas/regras.py). Antes cada tela tinha a sua, e
 * nenhuma punha o ponto de milhar.
 */
const REAIS = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatarDinheiro(valor: number | null | undefined): string {
  // O "R$ " vai escrito à mão: o formato de moeda do navegador usa um espaço
  // especial depois do símbolo, que quebra comparação de texto e cópia.
  return `R$ ${REAIS.format(valor ?? 0)}`;
}
