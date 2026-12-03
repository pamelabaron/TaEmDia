import { aplicarMascara, mascararCpf, mascararDinheiro, mascararTelefone, textoParaValor, valorParaTexto } from './mascaras';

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

/**
 * Valor em dinheiro (pedido da autora em 2026-12-01): o campo mostra sempre as
 * duas casas depois da vírgula, para não haver dúvida sobre o valor.
 */
describe('Máscara do dinheiro', () => {
  it('forma o valor pela direita, como na maquininha', () => {
    expect(mascararDinheiro('1')).toBe('0,01');
    expect(mascararDinheiro('12')).toBe('0,12');
    expect(mascararDinheiro('123')).toBe('1,23');
    expect(mascararDinheiro('12345')).toBe('123,45');
    expect(mascararDinheiro('123456')).toBe('1.234,56');
    expect(mascararDinheiro('100000000')).toBe('1.000.000,00');
  });

  it('reformata o que já tem máscara e ignora letras', () => {
    expect(mascararDinheiro('1.234,56')).toBe('1.234,56');
    expect(mascararDinheiro('R$ 12a3')).toBe('1,23');
  });

  it('apagando tudo, o campo fica vazio', () => {
    expect(mascararDinheiro('')).toBe('');
    expect(mascararDinheiro('0,00')).toBe('');
  });

  it('não passa de nove dígitos', () => {
    expect(mascararDinheiro('1000000000000')).toBe('1.000.000,00');
  });

  it('converte o texto em número e o número em texto', () => {
    expect(textoParaValor('1.234,56')).toBe(1234.56);
    expect(textoParaValor('')).toBeNull();
    expect(valorParaTexto(1234.5)).toBe('1.234,50');
    expect(valorParaTexto(null)).toBe('');
  });
});
