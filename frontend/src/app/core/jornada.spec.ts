import { Passo, montarJornada, traduzirPasso } from './jornada';

/**
 * A Jornada traduz as chamadas à API em frases ("Abriu a lista de clientes")
 * e as organiza em sessões. Ver
 * docs/especificacoes/painel-de-monitoramento.md.
 */
function passo(minuto: number, metodo: string, rota: string, status = 200): Passo {
  const instante = new Date(Date.UTC(2026, 10, 11, 13, 0, 0) + minuto * 60_000).toISOString();
  return { instante, metodo, rota, status, duracao_ms: 40, ip: '1.1.1.1' };
}

describe('traduzirPasso', () => {
  it('traduz uma rota conhecida', () => {
    const a = traduzirPasso('GET', '/clientes');
    expect(a.frase).toBe('Abriu a lista de clientes');
    expect(a.area).toBe('Clientes');
    expect(a.mapeada).toBeTrue();
  });

  it('marca o que apaga ou cancela como sensível', () => {
    expect(traduzirPasso('POST', '/vendas/{venda_id}/cancelar').tipo).toBe('sensivel');
    expect(traduzirPasso('DELETE', '/clientes/{cliente_id}').tipo).toBe('sensivel');
  });

  it('rota que não está no dicionário ganha uma frase genérica e o selo', () => {
    const a = traduzirPasso('GET', '/coisa-nova/{id}');
    expect(a.frase).toBe('Consultou coisa nova');
    expect(a.mapeada).toBeFalse();
  });
});

describe('montarJornada', () => {
  it('ignora o que o sistema pede sozinho', () => {
    const sessoes = montarJornada([passo(0, 'GET', '/auth/me'), passo(1, 'GET', '/clientes')]);
    expect(sessoes[0].linhas.map((l) => l.frase)).toEqual(['Abriu a lista de clientes']);
  });

  it('põe em ordem do mais antigo para o mais novo', () => {
    const sessoes = montarJornada([passo(5, 'GET', '/relatorios/ranking'), passo(0, 'GET', '/clientes')]);
    expect(sessoes[0].linhas.map((l) => l.area)).toEqual(['Clientes', 'Ranking']);
  });

  it('abre sessão nova depois de 30 minutos parado', () => {
    const sessoes = montarJornada([
      passo(0, 'GET', '/clientes'),
      passo(10, 'GET', '/relatorios/ranking'),
      passo(45, 'GET', '/cobrancas'),
    ]);
    expect(sessoes.length).toBe(2);
    expect(sessoes[1].numero).toBe(2);
  });

  it('junta repetições seguidas numa linha só', () => {
    const sessoes = montarJornada([
      passo(0, 'GET', '/whatsapp/status'),
      passo(1, 'GET', '/whatsapp/status'),
      passo(2, 'GET', '/whatsapp/status'),
      passo(3, 'GET', '/clientes'),
    ]);
    expect(sessoes[0].linhas.length).toBe(2);
    expect(sessoes[0].linhas[0].vezes).toBe(3);
    expect(sessoes[0].acoes).toBe(4);
  });

  it('pinta erro do servidor como erro e recusa como aviso', () => {
    const sessoes = montarJornada([
      passo(0, 'GET', '/clientes', 500),
      passo(1, 'GET', '/relatorios/ranking', 404),
      passo(2, 'DELETE', '/clientes/{cliente_id}', 204),
    ]);
    expect(sessoes[0].linhas.map((l) => l.severidade)).toEqual(['erro', 'aviso', 'sensivel']);
  });

  it('sem passos não há sessão', () => {
    expect(montarJornada([])).toEqual([]);
  });
});
