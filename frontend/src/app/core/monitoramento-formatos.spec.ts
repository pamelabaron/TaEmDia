import {
  formatarMs,
  formatarNumero,
  formatarTempoNoAr,
  rotuloRisco,
  rotuloSaude,
} from './monitoramento-formatos';

describe('Formatos do painel de monitoramento', () => {
  it('tempo curto em ms, longo em segundos com vírgula', () => {
    expect(formatarMs(136)).toBe('136 ms');
    expect(formatarMs(1680)).toBe('1,68 s');
    expect(formatarMs(44450)).toBe('44,5 s');
  });

  it('número grande com ponto de milhar', () => {
    expect(formatarNumero(10373)).toBe('10.373');
  });

  it('tempo no ar em dias, horas e minutos', () => {
    expect(formatarTempoNoAr(45)).toBe('menos de 1 min');
    expect(formatarTempoNoAr(3 * 60)).toBe('3 min');
    expect(formatarTempoNoAr(26 * 3600)).toBe('1d 2h');
    expect(formatarTempoNoAr(5 * 3600 + 120)).toBe('5h 2min');
  });

  it('rótulos em português', () => {
    expect(rotuloRisco('critico')).toBe('Crítico');
    expect(rotuloRisco('medio')).toBe('Médio');
    expect(rotuloSaude('atencao')).toBe('Atenção');
    expect(rotuloSaude('saudavel')).toBe('Saudável');
  });
});
