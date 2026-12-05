/**
 * A recusa por assinatura vencida (402) já é explicada pelo diálogo que o
 * interceptor abre. As telas devem parar antes do próprio aviso genérico:
 * senão a pessoa lê "Erro ao cadastrar cliente", que não é o que aconteceu.
 *
 * Use depois de desligar os indicadores de "salvando", nunca antes: quem é
 * bloqueado também precisa ter o botão devolvido.
 */
export function bloqueadoPorAssinatura(erro: unknown): boolean {
  return (erro as { status?: number })?.status === 402;
}

/**
 * O motivo que o servidor deu para a recusa, ou o aviso padrão da tela.
 *
 * Só aceita texto: quando a API recusa um campo (422), o motivo vem como
 * lista, e mostrar a lista direto punha "[object Object]" no aviso.
 */
export function motivoDoErro(erro: unknown, padrao: string): string {
  const detalhe = (erro as { error?: { detail?: unknown } } | null | undefined)?.error?.detail;
  return typeof detalhe === 'string' && detalhe.trim() ? detalhe : padrao;
}
