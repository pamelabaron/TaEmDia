import { aplicarMascara, mascararCpf, mascararTelefone } from './mascaras';

/**
 * Máscaras dos campos (pedido da autora em 2026-11-11): o campo se formata
 * sozinho enquanto a pessoa digita. Telefone "(47) 99999-9999", CPF
 * "999.999.999-99".
 */
describe('Máscara do telefone', () => {
  it('forma o celular aos poucos', () => {
    expect(mascararTelefone('4')).toBe('(4');
    expect(mascararTelefone('47')).toBe('(47');
    expect(mascararTelefone('479')).toBe('(47) 9');
    expect(mascararTelefone('479999')).toBe('(47) 9999');
    expect(mascararTelefone('4799999')).toBe('(47) 9999-9');
    expect(mascararTelefone('47999990000')).toBe('(47) 99999-0000');
  });

  it('forma o fixo com quatro e quatro', () => {
    expect(mascararTelefone('4733334444')).toBe('(47) 3333-4444');
  });

  it('reformata o que já tem máscara sem duplicar nada', () => {
    expect(mascararTelefone('(47) 99999-0000')).toBe('(47) 99999-0000');
  });

  it('tira o 55 de quem cola o número completo', () => {
    expect(mascararTelefone('+55 47 99999-0000')).toBe('(47) 99999-0000');
    expect(mascararTelefone('5547999990000')).toBe('(47) 99999-0000');
  });

  it('não deixa passar do tamanho de um celular', () => {
    expect(mascararTelefone('479999900001234')).toBe('(47) 99999-0000');
  });

  it('ignora letras e devolve vazio para vazio', () => {
    expect(mascararTelefone('abc')).toBe('');
    expect(mascararTelefone('')).toBe('');
    expect(mascararTelefone(null)).toBe('');
  });
});

describe('Máscara do CPF', () => {
  it('forma o CPF aos poucos', () => {
    expect(mascararCpf('529')).toBe('529');
    expect(mascararCpf('5299')).toBe('529.9');
    expect(mascararCpf('5299822')).toBe('529.982.2');
    expect(mascararCpf('5299822472')).toBe('529.982.247-2');
    expect(mascararCpf('52998224725')).toBe('529.982.247-25');
  });

  it('não passa de onze dígitos e ignora letras', () => {
    expect(mascararCpf('529982247259999')).toBe('529.982.247-25');
    expect(mascararCpf('52a9')).toBe('529');
    expect(mascararCpf(null)).toBe('');
  });
});

describe('aplicarMascara', () => {
  it('troca o texto do campo e devolve o valor mascarado', () => {
    const campo = document.createElement('input');
    campo.value = '47999990000';
    const valor = aplicarMascara({ target: campo } as unknown as Event, mascararTelefone);
    expect(valor).toBe('(47) 99999-0000');
    expect(campo.value).toBe('(47) 99999-0000');
  });
});
