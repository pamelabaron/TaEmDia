import { formatarDinheiro } from './dinheiro';

/**
 * Cinco telas escreviam o valor cada uma por conta própria, sem ponto de
 * milhar: "R$ 1234,50". Agora há uma função só, igual à do servidor.
 */
describe('formatarDinheiro', () => {
  it('põe o ponto de milhar', () => {
    expect(formatarDinheiro(1234.5)).toBe('R$ 1.234,50');
    expect(formatarDinheiro(1000000)).toBe('R$ 1.000.000,00');
  });

  it('valor pequeno fica como sempre foi', () => {
    expect(formatarDinheiro(0)).toBe('R$ 0,00');
    expect(formatarDinheiro(99.9)).toBe('R$ 99,90');
  });

  it('usa espaço comum depois do R$, não o espaço especial do navegador', () => {
    expect(formatarDinheiro(10).charCodeAt(2)).toBe(32);
  });

  it('valor ausente vira zero em vez de quebrar a tela', () => {
    expect(formatarDinheiro(null)).toBe('R$ 0,00');
    expect(formatarDinheiro(undefined)).toBe('R$ 0,00');
  });
});
