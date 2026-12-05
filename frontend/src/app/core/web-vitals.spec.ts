import { notaDaMetrica } from './web-vitals';

/** As faixas oficiais do Google para cada métrica de velocidade. */
describe('notaDaMetrica', () => {
  it('LCP: até 2,5 s é bom, acima de 4 s é ruim', () => {
    expect(notaDaMetrica('LCP', 2500)).toBe('good');
    expect(notaDaMetrica('LCP', 3000)).toBe('needs-improvement');
    expect(notaDaMetrica('LCP', 4001)).toBe('poor');
  });

  it('CLS não tem unidade: até 0,1 é bom', () => {
    expect(notaDaMetrica('CLS', 0.05)).toBe('good');
    expect(notaDaMetrica('CLS', 0.3)).toBe('poor');
  });

  it('INP, FCP e TTFB seguem as próprias faixas', () => {
    expect(notaDaMetrica('INP', 150)).toBe('good');
    expect(notaDaMetrica('FCP', 2000)).toBe('needs-improvement');
    expect(notaDaMetrica('TTFB', 2000)).toBe('poor');
  });
});
