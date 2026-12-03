/**
 * Jornada do usuário: as chamadas à API traduzidas em frases e organizadas em
 * sessões. É só apresentação: os dados são os passos que o painel de
 * monitoramento já devolve (mesma ideia do painel do Dereck).
 *
 * Ver docs/especificacoes/painel-de-monitoramento.md.
 */

export interface Passo {
  instante: string;
  metodo: string;
  rota: string;
  status: number;
  duracao_ms: number;
  ip: string;
}

export type TipoAcao = 'navegacao' | 'escrita' | 'sensivel' | 'exportacao';
export type Severidade = 'ok' | 'aviso' | 'erro' | 'sensivel';

export interface Acao {
  frase: string;
  area: string;
  tipo: TipoAcao;
  mapeada: boolean;
}

export interface LinhaJornada extends Acao {
  severidade: Severidade;
  inicio: string;
  fim: string;
  vezes: number;
  /** A mais lenta das repetições, em ms. */
  duracao_ms: number;
  passos: Passo[];
}

export interface Sessao {
  numero: number;
  inicio: string;
  fim: string;
  duracaoMin: number;
  acoes: number;
  linhas: LinhaJornada[];
}

/** Intervalo sem uso que encerra uma sessão. */
export const PAUSA_DE_SESSAO_MIN = 30;

/** Chamadas que a tela faz sozinha, sem a pessoa pedir. Não são ação dela. */
const RUIDO = new Set(['GET /auth/me', 'GET /assinatura', 'POST /web-vitals', 'GET /health', 'GET /whatsapp/conectado']);

const DICIONARIO: Record<string, Acao> = {
  'GET /auth/google/login': { frase: 'Começou a entrar com o Google', area: 'Entrada', tipo: 'navegacao', mapeada: true },
  'GET /auth/google/callback': { frase: 'Entrou no sistema', area: 'Entrada', tipo: 'navegacao', mapeada: true },
  'GET /relatorios/dashboard': { frase: 'Abriu o painel', area: 'Painel', tipo: 'navegacao', mapeada: true },
  'GET /clientes': { frase: 'Abriu a lista de clientes', area: 'Clientes', tipo: 'navegacao', mapeada: true },
  'POST /clientes': { frase: 'Cadastrou um cliente', area: 'Clientes', tipo: 'escrita', mapeada: true },
  'PATCH /clientes/{cliente_id}': { frase: 'Editou um cliente', area: 'Clientes', tipo: 'escrita', mapeada: true },
  'DELETE /clientes/{cliente_id}': { frase: 'Removeu um cliente', area: 'Clientes', tipo: 'sensivel', mapeada: true },
  'GET /clientes/{cliente_id}/perfil': { frase: 'Abriu o perfil de um cliente', area: 'Clientes', tipo: 'navegacao', mapeada: true },
  'POST /vendas': { frase: 'Registrou uma venda', area: 'Vendas', tipo: 'escrita', mapeada: true },
  'GET /vendas/{venda_id}': { frase: 'Abriu uma venda', area: 'Vendas', tipo: 'navegacao', mapeada: true },
  'POST /vendas/{venda_id}/cancelar': { frase: 'Cancelou uma venda', area: 'Vendas', tipo: 'sensivel', mapeada: true },
  'POST /parcelas/{parcela_id}/pagar': { frase: 'Confirmou o pagamento de uma parcela', area: 'Vendas', tipo: 'escrita', mapeada: true },
  'GET /relatorios/ranking': { frase: 'Abriu o ranking', area: 'Ranking', tipo: 'navegacao', mapeada: true },
  'GET /relatorios/pdf': { frase: 'Exportou o relatório em PDF', area: 'Relatórios', tipo: 'exportacao', mapeada: true },
  'GET /relatorios/resumo': { frase: 'Abriu o resumo do dia', area: 'Resumo diário', tipo: 'navegacao', mapeada: true },
  'GET /relatorios/resumo/dias': { frase: 'Viu os dias do resumo', area: 'Resumo diário', tipo: 'navegacao', mapeada: true },
  'GET /relatorios/resumo/pdf': { frase: 'Exportou o resumo em PDF', area: 'Resumo diário', tipo: 'exportacao', mapeada: true },
  'GET /templates': { frase: 'Abriu as mensagens', area: 'Mensagens', tipo: 'navegacao', mapeada: true },
  'GET /templates/variaveis': { frase: 'Viu as variáveis das mensagens', area: 'Mensagens', tipo: 'navegacao', mapeada: true },
  'POST /templates/preview': { frase: 'Pré-visualizou uma mensagem', area: 'Mensagens', tipo: 'navegacao', mapeada: true },
  'PATCH /templates/{template_id}': { frase: 'Editou uma mensagem', area: 'Mensagens', tipo: 'escrita', mapeada: true },
  'POST /templates': { frase: 'Criou um texto de mensagem', area: 'Mensagens', tipo: 'escrita', mapeada: true },
  'POST /templates/{template_id}/usar': { frase: 'Trocou o texto em uso', area: 'Mensagens', tipo: 'escrita', mapeada: true },
  'DELETE /templates/{template_id}': { frase: 'Excluiu um texto de mensagem', area: 'Mensagens', tipo: 'sensivel', mapeada: true },
  'GET /configuracoes': { frase: 'Abriu as configurações', area: 'Configurações', tipo: 'navegacao', mapeada: true },
  'PATCH /configuracoes': { frase: 'Mudou as configurações', area: 'Configurações', tipo: 'escrita', mapeada: true },
  'GET /cobrancas': { frase: 'Abriu o histórico de cobranças', area: 'Cobranças', tipo: 'navegacao', mapeada: true },
  'POST /cobrancas/{parcela_id}/disparar': { frase: 'Cobrou um cliente na hora', area: 'Cobranças', tipo: 'escrita', mapeada: true },
  'GET /whatsapp/status': { frase: 'Abriu a tela do WhatsApp', area: 'WhatsApp', tipo: 'navegacao', mapeada: true },
  'POST /whatsapp/desconectar': { frase: 'Desconectou o WhatsApp', area: 'WhatsApp', tipo: 'sensivel', mapeada: true },
  'DELETE /auth/me': { frase: 'Excluiu a própria conta', area: 'Conta', tipo: 'sensivel', mapeada: true },
  'POST /assinatura/comprovante': { frase: 'Enviou um comprovante de pagamento', area: 'Assinatura', tipo: 'escrita', mapeada: true },
  'GET /admin/comprovantes': { frase: 'Abriu a fila de comprovantes', area: 'Administração', tipo: 'navegacao', mapeada: true },
  'GET /admin/comprovantes/{pagamento_id}/arquivo': { frase: 'Abriu um comprovante', area: 'Administração', tipo: 'navegacao', mapeada: true },
  'POST /admin/comprovantes/{pagamento_id}/aprovar': { frase: 'Aprovou um comprovante', area: 'Administração', tipo: 'sensivel', mapeada: true },
  'POST /admin/comprovantes/{pagamento_id}/recusar': { frase: 'Recusou um comprovante', area: 'Administração', tipo: 'sensivel', mapeada: true },
};

const VERBO: Record<string, string> = {
  GET: 'Consultou', POST: 'Enviou', PATCH: 'Alterou', PUT: 'Alterou', DELETE: 'Apagou',
};

/** "(GET, /clientes)" vira "Abriu a lista de clientes". */
export function traduzirPasso(metodo: string, rota: string): Acao {
  const conhecida = DICIONARIO[`${metodo} ${rota}`];
  if (conhecida) return conhecida;
  // Fora do dicionário: verbo do método mais o primeiro trecho da rota.
  const trecho = rota.split('/').find((p) => p && !p.startsWith('{')) ?? 'o sistema';
  const area = trecho.replace(/-/g, ' ');
  return {
    frase: `${VERBO[metodo] ?? 'Acessou'} ${area}`,
    area: area.charAt(0).toUpperCase() + area.slice(1),
    tipo: metodo === 'DELETE' ? 'sensivel' : metodo === 'GET' ? 'navegacao' : 'escrita',
    mapeada: false,
  };
}

function severidade(status: number, tipo: TipoAcao): Severidade {
  if (status >= 500) return 'erro';
  if (status >= 400) return 'aviso';
  return tipo === 'sensivel' ? 'sensivel' : 'ok';
}

function minutosEntre(a: string, b: string): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / 60_000;
}

/** Os passos viram sessões, cada uma com as ações em ordem e as repetições juntas. */
export function montarJornada(passos: Passo[]): Sessao[] {
  const uteis = passos
    .filter((p) => !RUIDO.has(`${p.metodo} ${p.rota}`))
    .sort((a, b) => a.instante.localeCompare(b.instante));

  const sessoes: Sessao[] = [];
  let atual: Sessao | null = null;

  for (const p of uteis) {
    if (!atual || minutosEntre(atual.fim, p.instante) >= PAUSA_DE_SESSAO_MIN) {
      atual = { numero: sessoes.length + 1, inicio: p.instante, fim: p.instante, duracaoMin: 0, acoes: 0, linhas: [] };
      sessoes.push(atual);
    }
    atual.fim = p.instante;
    atual.acoes += 1;

    const acao = traduzirPasso(p.metodo, p.rota);
    const sev = severidade(p.status, acao.tipo);
    const ultima = atual.linhas[atual.linhas.length - 1];
    // Mesma ação, seguida, com o mesmo desfecho: é repetição (polling, recarga).
    if (ultima && ultima.frase === acao.frase && ultima.severidade === sev && ultima.passos[0].rota === p.rota) {
      ultima.vezes += 1;
      ultima.fim = p.instante;
      ultima.duracao_ms = Math.max(ultima.duracao_ms, p.duracao_ms);
      ultima.passos.push(p);
    } else {
      atual.linhas.push({
        ...acao, severidade: sev, inicio: p.instante, fim: p.instante,
        vezes: 1, duracao_ms: p.duracao_ms, passos: [p],
      });
    }
  }

  for (const s of sessoes) s.duracaoMin = Math.round(minutosEntre(s.inicio, s.fim));
  return sessoes;
}
