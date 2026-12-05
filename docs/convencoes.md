# Convenções do projeto

Regras que valem para o código inteiro. Quando uma delas é quebrada, quase
sempre existe um teste que acusa.

O **RFC é a fonte de verdade** dos requisitos. Ao implementar algo, o requisito
correspondente (RF, RNF ou RN) vai citado no comentário e na mensagem de commit.

## Backend

- **Camadas**: `router` (HTTP) → `service` (regras) → `repository` (única camada
  que toca o banco). Nunca pular uma camada.
- **Isolamento entre contas**: toda consulta filtra por `vendedor_id`. É
  requisito de segurança (RNF07), não detalhe de implementação. A única exceção
  é o painel de monitoramento, que é da administração e olha o sistema inteiro.
- **Status da parcela é derivado**, nunca armazenado. É calculado a partir das
  datas. A situação da assinatura segue a mesma regra.
- **O dia de hoje é o de Brasília.** O servidor roda em UTC; quem pergunta o
  dia a ele erra por um dia entre 21h e meia-noite. Usar `hoje_brasilia()`.
- **Regras de negócio como funções puras** sempre que possível. É o que mantém
  a suíte rápida e a cobertura alta. Ver [testes.md](testes.md).

## Interface

- **Tema escuro ameixa** em todo o sistema, inclusive na página de entrada. As
  cores vivem em tokens no `styles.scss`; nenhuma tela escreve cor fixa. Os
  nomes antigos (`--verde-*`, `--lima-*`, `--petroleo-*`) são apelidos que
  apontam para os novos (`--ameixa-*`, `--lilas-*`, `--fundo-*`).
- **Cores com significado**: verde = pago, laranja = atraso, vermelho =
  inadimplente, cinza neutro = pendente. Verde não serve para "pendente". No
  escuro essas cores são claras, então o que for pintado com elas leva texto
  escuro (`var(--fundo-900)`), nunca branco.
- **Tamanho de alvo de toque** é decidido por `@media (pointer: coarse)`, não
  por largura de tela.
- **Todo formulário que grava tem Cancelar ao lado de Salvar**, centralizados
  (classe `.acoes-form`).
- **Telefone na tela** como `(47) 99999-9999` e **CPF** como `999.999.999-99`.
  No banco ficam só os dígitos, e o telefone leva o 55 na frente.
- **Dinheiro** sempre por `formatarDinheiro` (frontend) e `formatar_dinheiro`
  (backend): `R$ 1.234,50`.

## Texto

- Código, comentários e mensagens de commit **em português**.
- **Sem travessão** (o traço longo) em texto nenhum: interface, comentário ou
  documento. Usar ponto, vírgula, dois-pontos ou parênteses.
- Aviso de erro diz o que aconteceu e o que a pessoa pode fazer, em fala de
  gente: "Não deu para salvar. Confira os valores e tente de novo."

## Ao terminar uma mudança

- Rodar os testes e ler a saída antes de dizer que está pronto.
- Apagar os dados de teste do banco (contas de teste usam `@teste.local`).
- Nunca versionar `.env` nem certificados.

Os erros que já custaram tempo neste projeto estão em
[zona-morta.md](zona-morta.md).
