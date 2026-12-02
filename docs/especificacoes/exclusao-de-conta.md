# Exclusão da própria conta

Data: 02/12/2026 · Situação: implementado

> **Escopo novo.** Não consta no RFC. Atende ao direito de eliminação dos dados
> da LGPD (art. 18, VI) e completa a assinatura, que também é escopo novo.

## Problema

A pessoa não tinha como sair do sistema levando os dados junto. Ao mesmo
tempo, quem apaga por engano precisa conseguir voltar, e quem pagou não pode
perder os dias que pagou.

## Regras

| Regra | O que diz |
|---|---|
| RN-E01 | A conta excluída fica guardada até o **maior** entre 30 dias depois do pedido e o último dia da assinatura. Entrar com o Google nesse prazo reativa tudo como estava, com a mesma data de vencimento. |
| RN-E02 | Passado o prazo, a conta e tudo que é dela são apagados de vez: clientes, vendas, parcelas, histórico de cobranças e respostas, modelos de mensagem, configurações, assinatura, comprovantes (inclusive os arquivos). O WhatsApp é desconectado. |
| RN-E03 | Os dias de teste valem **uma vez por e-mail**, para sempre. Quem volta depois de apagado nasce com a assinatura vencida e precisa pagar para gravar. |
| RN-E04 | Enquanto está excluída, a conta não cobra ninguém nem recebe resumo, e a sessão aberta (inclusive em outro aparelho) cai na hora. |

Outras decisões:

- **Confirmação pelo e-mail digitado**, sem diferenciar maiúsculas. É a única
  ação que some com a carteira inteira; um clique só é pouco.
- **A administração não exclui a própria conta pela tela** (403). Sem ela,
  ninguém confere os comprovantes.
- **Excluir não passa pela trava da assinatura**: quem deixou vencer também
  pode ir embora.
- **Exclusão e bloqueio são coisas diferentes.** `ativo = false` é bloqueio da
  administração; `excluida_em` é decisão da pessoa. Reativar pelo login desfaz
  só a exclusão: conta bloqueada continua bloqueada.
- Se a pessoa entra depois do prazo e a limpeza da madrugada ainda não passou,
  o próprio login apaga a conta antiga e cria uma nova (sem teste).

## Como funciona

- `vendedor.excluida_em` guarda o instante (UTC) do pedido. O prazo sai de
  `conta/regras.guardar_ate()`, calculado na hora, como o status da parcela.
- `email_com_teste` guarda a **impressão** (SHA-256) do e-mail de quem já usou
  o teste, nunca o e-mail. A migração preencheu a lista com as contas que já
  existiam, para ninguém ganhar o teste duas vezes.
- O agendador apaga as contas vencidas às 03h45 (`job_apagar_contas_vencidas`).
- O porteiro barra com **401** o token emitido **antes** da exclusão. O token
  agora leva a hora de emissão (`iat`). Assim, com dois processos da API, quem
  reativa num deles não é derrubado pelo outro, que ainda tem a lista antiga
  na memória por até 1 minuto.

## Endpoints

| Método | Caminho | O que faz |
|---|---|---|
| DELETE | `/auth/me` | Corpo `{"confirmacao": "<e-mail>"}`. Responde `{"guardada_ate": "AAAA-MM-DD"}`. 400 se o e-mail não confere, 403 para a administração. |
| GET | `/auth/google/callback` | Quando o login desfaz uma exclusão, acrescenta `&reativada=1` ao fragmento, e a tela avisa. |

## Na tela

Fim da tela **Minha assinatura**: bloco "Excluir minha conta" (escondido para a
administração). O diálogo explica o prazo, pede o e-mail e só acende o botão
quando ele confere. Depois de excluir, a sessão é encerrada e um aviso diz até
que dia dá para voltar.

## Testes

- `backend/tests/test_excluir_conta.py`: regras puras, rota, reativação,
  limpeza, teste grátis uma vez por e-mail, porteiro e agendador.
- `frontend/.../excluir-conta.component.spec.ts` e `callback.component.spec.ts`.
