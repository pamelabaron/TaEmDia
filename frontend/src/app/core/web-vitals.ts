/**
 * Web Vitals: quão rápido cada tela abre no navegador de quem usa.
 *
 * Sem biblioteca: usa o PerformanceObserver do próprio navegador (como no
 * painel do Dereck). Cada métrica é enviada uma vez por carregamento.
 * O INP é uma aproximação (a maior interação medida), não o cálculo oficial.
 *
 * Ver docs/especificacoes/painel-de-monitoramento.md.
 */

export type NomeMetrica = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
export type Nota = 'good' | 'needs-improvement' | 'poor';

export interface Medida {
  nome: NomeMetrica;
  valor: number;
  nota: Nota;
  pagina: string;
}

/** Faixas oficiais do Google: [até aqui é bom, acima disto é ruim]. */
const FAIXAS: Record<NomeMetrica, [number, number]> = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

export function notaDaMetrica(nome: NomeMetrica, valor: number): Nota {
  const [bom, ruim] = FAIXAS[nome];
  if (valor <= bom) return 'good';
  if (valor > ruim) return 'poor';
  return 'needs-improvement';
}

/**
 * Começa a medir e chama `enviar` uma vez por métrica. LCP, CLS e INP só
 * fecham o número quando a pessoa sai da aba (é quando param de mudar).
 */
export function iniciarWebVitals(enviar: (m: Medida) => void, pagina: () => string): void {
  if (typeof PerformanceObserver === 'undefined') return;
  const enviadas = new Set<NomeMetrica>();
  const reportar = (nome: NomeMetrica, valor: number) => {
    if (enviadas.has(nome) || !Number.isFinite(valor)) return;
    enviadas.add(nome);
    const arredondado = nome === 'CLS' ? Math.round(valor * 1000) / 1000 : Math.round(valor);
    enviar({ nome, valor: arredondado, nota: notaDaMetrica(nome, arredondado), pagina: pagina() });
  };

  const observar = (tipo: string, aoVer: (e: PerformanceEntry) => void, extra: object = {}) => {
    try {
      new PerformanceObserver((lista) => lista.getEntries().forEach(aoVer))
        .observe({ type: tipo, buffered: true, ...extra } as PerformanceObserverInit);
    } catch {
      // Navegador sem suporte a este tipo: a métrica simplesmente não vem.
    }
  };

  let lcp = 0;
  let cls = 0;
  let inp = 0;
  observar('largest-contentful-paint', (e) => { lcp = e.startTime; });
  observar('layout-shift', (e) => {
    const s = e as PerformanceEntry & { value: number; hadRecentInput: boolean };
    if (!s.hadRecentInput) cls += s.value;
  });
  observar('event', (e) => { inp = Math.max(inp, e.duration); }, { durationThreshold: 16 });
  observar('paint', (e) => { if (e.name === 'first-contentful-paint') reportar('FCP', e.startTime); });

  const navegacao = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navegacao) reportar('TTFB', navegacao.responseStart);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    if (lcp) reportar('LCP', lcp);
    reportar('CLS', cls);
    if (inp) reportar('INP', inp);
  });
}
