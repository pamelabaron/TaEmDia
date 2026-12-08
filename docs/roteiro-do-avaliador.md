# Roteiro de teste para o avaliador

Um caminho de uns 15 minutos pelos fluxos de negócio do TáEmDia, no ambiente
de produção.

| | |
|---|---|
| Sistema | https://taemdia.app.br |
| Repositório | https://github.com/pamelabaron/TaEmDia |
| Requisitos e casos de uso | [Requisitos e casos de uso](requisitos.md) |
| RFC | [RFC-TaEmDia.pdf](rfc/RFC-TaEmDia.pdf) |

## Antes de começar

- **Entre com a sua própria conta Google.** O sistema não tem senha própria: o
  login é só pelo Google (RF01), e a conta é criada no primeiro acesso (RF02).
- **A conta nova ganha 7 dias de teste**, com tudo liberado. Depois disso ela
  continua mostrando tudo, mas pede a assinatura para gravar algo novo.
- **A cobrança pelo WhatsApp não faz parte deste roteiro.** O sistema usa a
  Evolution API, que conecta um número comum pelo WhatsApp Web, e não a API
  oficial da Meta. Conectar o número de um avaliador e mandar mensagens de
  teste arrisca o bloqueio desse número. Por isso a cobrança é demonstrada ao
  vivo no Demo Day, com um chip próprio, e o fluxo completo (cobrança, resposta
  do cliente, confirmação e resumo) é coberto por teste automatizado em
  `backend/tests/test_fluxo_completo.py`.
- **Use nomes e números fictícios.** Como o WhatsApp da sua conta não estará
  conectado, nenhuma mensagem sai, mas dado fictício é o certo num teste.

## 1. Entrar

1. Abra https://taemdia.app.br e clique em **Continuar com Google**.
2. Você cai no **Painel**, ainda vazio, com o convite para começar pelos
   clientes. No topo há uma faixa avisando que o WhatsApp está desconectado e
   que as cobranças automáticas não estão saindo (RF28). É o esperado: nesta
   avaliação ele fica desconectado.

## 2. Cadastrar clientes (UC02)

1. Menu **Clientes** → **Novo cliente**.
2. Cadastre `Maria Souza`, com o celular `(47) 99876-5432`.
3. Tente cadastrar outro cliente com o **mesmo número**: o sistema recusa e
   explica o motivo (RF05).
4. Tente um CPF inválido, como `111.111.111-11`: o formulário avisa na hora, e
   a API recusa também, mesmo se a tela fosse contornada.
5. Cadastre mais um cliente, `João Lima`, com `(47) 99123-4567`.

## 3. Registrar vendas parceladas (UC03)

1. Abra o perfil da **Maria** → **Nova venda**.
2. Valor **R$ 100,00**, **3 parcelas**, primeira parcela com data de **um mês
   atrás**.
3. Confira o cronograma: **R$ 33,33 + 33,33 + 33,34**. Os centavos que sobram
   vão para a última parcela, e a soma fecha exatamente em R$ 100,00 (RF10).
4. Veja o status de cada parcela, calculado pela data de hoje (RN06): a que
   venceu há um mês aparece **atrasada**, e as próximas, **pendentes**.
5. No perfil do **João**, registre uma venda de **R$ 250,00 em 5 vezes**, com a
   primeira parcela para o mês que vem.

## 4. Confirmar pagamento e acompanhar (UC05, UC06, UC07)

1. No perfil da Maria, clique em **Marcar como pago** na parcela atrasada.
2. O saldo devedor dela cai na hora (RF08).
3. Volte ao **Painel**: agora aparecem o total a receber, o que entrou no mês,
   o valor em atraso e o gráfico de recebimentos.
4. Clique em **Exportar PDF** para baixar o relatório.
5. Abra o **Ranking**: cada cliente aparece classificado pelo comportamento de
   pagamento (RF25). Mude o período para ver a classificação recalculada.

## 5. Personalizar as mensagens (UC08)

1. Menu **Mensagens**. São três tipos: lembrete, vencimento e atraso.
2. Clique numa variável, como `{nome_cliente}`, para inseri-la no texto, e veja
   a **prévia** com dados de exemplo (RF22, RF23).
3. Em **Parcela em atraso**, clique em **Novo texto**, escreva uma versão sua e
   salve com **Usar este texto nas cobranças** marcado. Ele passa a ser o
   texto em uso (RF21).
4. Clique no texto padrão e em **Usar este texto** para voltar. O texto que
   você criou pode ser excluído; o padrão, não.
5. Desligue a chave **Ligada** de um tipo: a mensagem deixa de sair sozinha.

## 6. Configurar o agente (UC10)

1. **Cobrança automática**: defina com quantos dias de antecedência sai o
   lembrete (RF16) e ligue ou desligue o envio automático.
2. **Resumo diário**: escolha o horário e o canal (WhatsApp, e-mail ou os
   dois). Em **O que aconteceu**, veja o resumo do dia com o que você fez neste
   roteiro, e baixe o PDF dele.

## 7. Assinatura e conta

1. Menu da conta (canto inferior esquerdo) → **Minha assinatura**: os dias de
   teste que restam, a chave Pix e o envio de comprovante.
2. No fim da mesma tela fica **Excluir minha conta**. Se quiser testar: digite
   o seu e-mail para confirmar, e a sessão cai na hora. Entrar de novo com o
   Google em até 30 dias reativa a conta com tudo como estava.

## O que olhar além das telas

- **Testes:** `docker compose exec backend pytest` (cobertura de 95%) e
  `docker compose --profile testes run --rm frontend-testes` (78,6%).
- **Análise estática:** https://sonarcloud.io/dashboard?id=pamelabaron_TaEmDia
- **CI/CD:** aba Actions do repositório. O deploy só acontece se os testes e a
  análise passarem.
- **Decisões técnicas e erros que custaram tempo:** páginas da wiki
  *Decisões técnicas* e *Zona morta*.
