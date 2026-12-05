import { bloqueadoPorAssinatura, motivoDoErro } from './erros';

/**
 * A trava da assinatura é a regra de negócio mais importante do frontend: é o
 * que separa "pode usar" de "precisa assinar". Ela já causou um problema de
 * verdade, quando o aviso genérico da tela ("Erro ao cadastrar cliente")
 * cobria o diálogo de assinatura e a pessoa não entendia por que foi barrada.
 */
describe('bloqueadoPorAssinatura', () => {
  it('reconhece a recusa por assinatura (402)', () => {
    expect(bloqueadoPorAssinatura({ status: 402 })).toBeTrue();
  });

  [400, 401, 403, 404, 409, 422, 500].forEach((status) => {
    it(`não confunde o erro ${status} com falta de assinatura`, () => {
      expect(bloqueadoPorAssinatura({ status })).toBeFalse();
    });
  });

  it('aguenta erro sem formato conhecido sem quebrar a tela', () => {
    expect(bloqueadoPorAssinatura(null)).toBeFalse();
    expect(bloqueadoPorAssinatura(undefined)).toBeFalse();
    expect(bloqueadoPorAssinatura('deu ruim')).toBeFalse();
    expect(bloqueadoPorAssinatura({})).toBeFalse();
    expect(bloqueadoPorAssinatura(new Error('falhou'))).toBeFalse();
  });

  it('não aceita o 402 escrito como texto', () => {
    // Comparação estrita de propósito: status vem como número da resposta.
    expect(bloqueadoPorAssinatura({ status: '402' })).toBeFalse();
  });
});

/**
 * Quando a API recusa um campo (422), o motivo vem como lista, não como texto.
 * Mostrar isso direto punha "[object Object]" no aviso.
 */
describe('motivoDoErro', () => {
  const PADRAO = 'Não deu para salvar.';

  it('usa o motivo que o servidor escreveu', () => {
    expect(motivoDoErro({ error: { detail: 'Esta parcela já está paga.' } }, PADRAO))
      .toBe('Esta parcela já está paga.');
  });

  it('lista de erros de campo cai no aviso padrão', () => {
    const erro = { error: { detail: [{ loc: ['body', 'valor'], msg: 'campo obrigatório' }] } };
    expect(motivoDoErro(erro, PADRAO)).toBe(PADRAO);
  });

  it('erro sem motivo, vazio ou de formato estranho cai no aviso padrão', () => {
    expect(motivoDoErro({ error: { detail: '   ' } }, PADRAO)).toBe(PADRAO);
    expect(motivoDoErro({ error: 'página de erro do servidor' }, PADRAO)).toBe(PADRAO);
    expect(motivoDoErro(null, PADRAO)).toBe(PADRAO);
    expect(motivoDoErro(undefined, PADRAO)).toBe(PADRAO);
  });
});
