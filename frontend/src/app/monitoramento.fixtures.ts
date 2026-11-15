/**
 * Respostas falsas do painel de monitoramento, para os testes montarem as
 * abas com dado de verdade (lista vazia não mostra contraste de nada).
 */
const HORA = Date.UTC(2026, 10, 11, 13, 0, 0);
const iso = (minutos: number) => new Date(HORA + minutos * 60_000).toISOString();

export const VISAO_GERAL = {
  total: 10373, erros: 2, lentas: 710, latencia_media_ms: 1840, taxa_erro: 0.0002,
  tempo_no_ar_s: 93_600, memoria_mb: 212, python: '3.12.7', descartadas: 3, retencao_dias: 14,
};

export const LINHA_DO_TEMPO = {
  passo: 'hora',
  pontos: Array.from({ length: 24 }, (_, i) => ({
    inicio: iso(i * 60), total: 100 + ((i * 37) % 400), erros: i === 14 ? 1 : 0,
    lentas: i % 3 === 0 ? 5 : 0, media_ms: 200 + ((i * 113) % 3000),
  })),
  pico: { inicio: iso(13 * 60), total: 2358, erros: 0, lentas: 4, media_ms: 900 },
  tendencia_pct: 136,
};

export const ATORES = [
  { vendedor_id: null, email: null, ativa: true, total: 4358, rotas: 4, nao_encontrados: 20, erros: 20,
    ultimo: iso(5), ips: ['34.152.4.183'], ips_bloqueados: [], risco: 'medio' },
  { vendedor_id: 'v1', email: 'comercial@exemplo.com', ativa: true, total: 1701, rotas: 22, nao_encontrados: 0,
    erros: 1, ultimo: iso(10), ips: ['10.0.0.1'], ips_bloqueados: [], risco: 'baixo' },
  { vendedor_id: 'v2', email: 'spot@exemplo.com', ativa: false, total: 41, rotas: 16, nao_encontrados: 9,
    erros: 9, ultimo: iso(20), ips: ['10.0.0.2', '10.0.0.3'], ips_bloqueados: [], risco: 'alto' },
  { vendedor_id: null, email: null, ativa: true, total: 80, rotas: 70, nao_encontrados: 75, erros: 75,
    ultimo: iso(30), ips: ['66.6.6.6'], ips_bloqueados: ['66.6.6.6'], risco: 'critico' },
];

export const IPS_BLOQUEADOS = [
  { ip: '66.6.6.6', motivo: 'sondagem', bloqueado_em: iso(40), bloqueado_por: 'admin@exemplo.com' },
];

export const DETALHE_ATOR = {
  passos: [
    { instante: iso(0), metodo: 'GET', rota: '/relatorios/dashboard', status: 200, duracao_ms: 1300, ip: '10.0.0.1' },
    { instante: iso(1), metodo: 'GET', rota: '/clientes', status: 200, duracao_ms: 40, ip: '10.0.0.1' },
    { instante: iso(2), metodo: 'GET', rota: '/clientes', status: 200, duracao_ms: 40, ip: '10.0.0.1' },
    { instante: iso(3), metodo: 'POST', rota: '/clientes', status: 409, duracao_ms: 30, ip: '10.0.0.1' },
    { instante: iso(4), metodo: 'POST', rota: '/vendas/{venda_id}/cancelar', status: 200, duracao_ms: 60, ip: '10.0.0.1' },
    { instante: iso(5), metodo: 'GET', rota: '/coisa-nova', status: 500, duracao_ms: 60, ip: '10.0.0.1' },
  ],
  cortado: true,
  limite: 300,
};

export const ROTAS = [
  { metodo: 'GET', rota: '/relatorios/dashboard', total: 669, p50_ms: 13130, p95_ms: 44450, p99_ms: 45330,
    media_ms: 26790, erros: 0, taxa_erro: 0, saude: 'critico' },
  { metodo: 'GET', rota: '/cobrancas', total: 820, p50_ms: 682, p95_ms: 1711, p99_ms: 1995,
    media_ms: 686, erros: 2, taxa_erro: 0.0024, saude: 'atencao' },
  { metodo: 'GET', rota: '/clientes', total: 1454, p50_ms: 3, p95_ms: 9, p99_ms: 15,
    media_ms: 4, erros: 0, taxa_erro: 0, saude: 'saudavel' },
];

export const LENTAS = [
  { instante: iso(3), metodo: 'GET', rota: '/relatorios/dashboard', status: 200, duracao_ms: 44_450,
    ip: '10.0.0.1', email: 'comercial@exemplo.com' },
];

export const WEB_VITALS = [
  { nome: 'LCP', pagina: '/clientes', amostras: 40, p75: 1800, boas: 30, medias: 8, ruins: 2 },
  { nome: 'CLS', pagina: '/painel', amostras: 12, p75: 0.3, boas: 2, medias: 4, ruins: 6 },
  { nome: 'TTFB', pagina: '/ranking', amostras: 9, p75: 1200, boas: 3, medias: 5, ruins: 1 },
];

export const ERROS = {
  total: 101,
  itens: [
    { metodo: 'GET', rota: '/relatorios/dashboard', status: 500, quantidade: 2, ultima: iso(14) },
    { metodo: 'GET', rota: '/wp-admin/setup.php', status: 404, quantidade: 75, ultima: iso(30) },
  ],
};

/** Respostas para todas as abas de uma vez, no formato do teste de contraste. */
export const RESPOSTAS_MONITORAMENTO: [string, unknown][] = [
  ['/admin/monitoramento/visao-geral', VISAO_GERAL],
  ['/admin/monitoramento/linha-do-tempo', LINHA_DO_TEMPO],
  ['/admin/monitoramento/atores', ATORES],
  ['/admin/monitoramento/ips-bloqueados', IPS_BLOQUEADOS],
  ['/admin/monitoramento/ator', DETALHE_ATOR],
  ['/admin/monitoramento/rotas', ROTAS],
  ['/admin/monitoramento/lentas', LENTAS],
  ['/admin/monitoramento/web-vitals', WEB_VITALS],
  ['/admin/monitoramento/erros', ERROS],
];
