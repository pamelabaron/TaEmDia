/**
 * Máscaras dos campos de telefone e CPF (RN-C01 e RN-C02).
 *
 * O campo se formata sozinho enquanto a pessoa digita, no formato pedido pela
 * autora em 2026-11-11: telefone "(47) 99999-9999", CPF "999.999.999-99".
 *
 * Máscara é enfeite de digitação, não regra. Quem decide se o número vale é
 * `conferirTelefone`/`conferirCpf` (e, no fim, a API). O que vai para o banco
 * continua sendo só dígito, com o 55 na frente.
 */
import { CODIGO_PAIS_PADRAO, soDigitos } from './regras-cliente';

/** DDD mais o celular de nove dígitos. */
const DIGITOS_DO_TELEFONE = 11;
const DIGITOS_DO_CPF = 11;

/** "(47) 99999-0000" ou, para fixo, "(47) 3333-4444". */
export function mascararTelefone(texto: string | null | undefined): string {
  let d = soDigitos(texto);
  // Quem cola o número completo ("+55 47 ...") traz o 55 junto. Sem cortar,
  // o 55 viraria DDD.
  if (d.length > DIGITOS_DO_TELEFONE && d.startsWith(CODIGO_PAIS_PADRAO)) {
    d = d.slice(CODIGO_PAIS_PADRAO.length);
  }
  d = d.slice(0, DIGITOS_DO_TELEFONE);

  if (!d) return '';
  // Sem o ")" enquanto só há DDD: senão apagar o parêntese o devolveria na
  // hora, e a pessoa ficaria presa sem conseguir apagar.
  if (d.length <= 2) return `(${d}`;

  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  // Até oito dígitos o número é lido como fixo (4 e 4); com nove, celular (5 e 4).
  const corte = resto.length === 9 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/** "529.982.247-25", formado aos poucos. */
export function mascararCpf(texto: string | null | undefined): string {
  const d = soDigitos(texto).slice(0, DIGITOS_DO_CPF);
  let saida = d.slice(0, 3);
  if (d.length > 3) saida += `.${d.slice(3, 6)}`;
  if (d.length > 6) saida += `.${d.slice(6, 9)}`;
  if (d.length > 9) saida += `-${d.slice(9)}`;
  return saida;
}

/**
 * Aplica a máscara no campo que disparou o evento de digitação e devolve o
 * valor mascarado, para a tela guardar no modelo.
 *
 * Reescreve o próprio campo de propósito: quando a máscara recusa o que foi
 * digitado (uma letra), o modelo não muda, o Angular não redesenha, e a letra
 * ficaria visível no campo.
 */
export function aplicarMascara(evento: Event, mascara: (texto: string) => string): string {
  const campo = evento.target as HTMLInputElement;
  const valor = mascara(campo.value);
  campo.value = valor;
  return valor;
}

/** R$ 1.000.000,00, o teto da venda (RN-L01), tem 9 dígitos. Mais que isso é engano. */
const DIGITOS_DO_VALOR = 9;

/**
 * "1.234,56", formado como na maquininha de cartão: os dígitos entram pela
 * direita, e os dois últimos são sempre os centavos. Assim o campo mostra as
 * duas casas desde o primeiro dígito, e ninguém fica em dúvida se "1000" é
 * mil reais ou dez.
 */
export function mascararDinheiro(texto: string | null | undefined): string {
  const d = soDigitos(texto).replace(/^0+/, '').slice(0, DIGITOS_DO_VALOR);
  if (!d) return '';
  const comCentavos = d.padStart(3, '0');
  const reais = comCentavos.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${reais},${comCentavos.slice(-2)}`;
}

/** O texto do campo como número: "1.234,56" vira 1234.56. Vazio vira null. */
export function textoParaValor(texto: string | null | undefined): number | null {
  const d = soDigitos(texto);
  return d ? Number(d) / 100 : null;
}

/** O caminho de volta, para preencher o campo ao editar: 1234.5 vira "1.234,50". */
export function valorParaTexto(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return '';
  return mascararDinheiro(String(Math.round(valor * 100)));
}
