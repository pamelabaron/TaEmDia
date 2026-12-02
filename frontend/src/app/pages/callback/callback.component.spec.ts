import { lerRetornoDoLogin } from './callback.component';

/** O servidor devolve o login no fragmento: #token=...&reativada=1 (RN-E01). */
describe('lerRetornoDoLogin', () => {
  it('lê o token de um login comum, sem aviso de reativação', () => {
    expect(lerRetornoDoLogin('#token=abc')).toEqual({ token: 'abc', reativada: false });
  });

  it('percebe quando o login desfez uma exclusão de conta', () => {
    expect(lerRetornoDoLogin('#token=abc&reativada=1')).toEqual({ token: 'abc', reativada: true });
  });

  it('sem token, não há login', () => {
    expect(lerRetornoDoLogin('')).toEqual({ token: null, reativada: false });
  });
});
