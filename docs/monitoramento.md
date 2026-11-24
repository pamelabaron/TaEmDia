# Monitoramento

Alguém precisa ficar sabendo quando o site cai, e não deve ser a vendedora,
de manhã, pelo cliente que não recebeu a cobrança.

São duas peças. O **monitor do site**, na AWS, responde "o site está no ar?".
O **painel de monitoramento**, dentro do sistema, responde o resto: quem
acessou, o que quebrou e quanto demorou.

## Monitor do site (AWS)

A cada 1 minuto, um código pequeno na AWS (uma Lambda, o "vigia") consulta o
site:

| Consulta | O que precisa voltar |
|---|---|
| `https://taemdia.duckdns.org/api/health` | resposta 200 **e** `"banco":"ok"` no corpo |
| `https://taemdia.duckdns.org/` | resposta 200 |

Se algo falhar, o vigia espera 5 segundos e tenta de novo. Só depois disso ele
acusa. Três alarmes do CloudWatch mandam e-mail, e mandam outro quando a
situação volta ao normal:

| Alarme | Dispara quando |
|---|---|
| `taemdia-site-fora-do-ar` | o vigia acusa 2 minutos seguidos |
| `taemdia-monitor-parado` | o vigia não roda nenhuma vez em 10 minutos |
| `taemdia-servidor-travado` | a máquina falha no status check da AWS 2 minutos seguidos |

Tudo nasce de um arquivo só, [infra/monitor-aws.yaml](../infra/monitor-aws.yaml),
um modelo do CloudFormation. O código do vigia está dentro dele. Os detalhes e
as decisões estão em
[especificacoes/monitor-aws.md](especificacoes/monitor-aws.md).

**Por que saiu do GitHub.** O monitor antigo era um fluxo agendado do GitHub
que rodava a cada 30 minutos: uma queda logo depois de uma consulta levava meia
hora para ser notada. A pedido do orientador, ele foi para a AWS, onde o
sistema já está. (Os minutos do GitHub não pesavam: repositório público não
gasta a cota das Actions.)

**Custo.** Fica no nível gratuito da AWS: uns 43 mil execuções curtas por mês
(o gratuito é 1 milhão), 3 alarmes (o gratuito é 10) e poucos e-mails (o
gratuito é 1.000).

## Como criar na AWS (uma vez só)

Precisa ser feito por quem tem a conta da AWS. Leva uns 5 minutos. Os nomes
dos botões podem variar um pouco conforme o idioma do console.

1. **Pegue o ID da máquina.** No console da AWS, região **Ohio (us-east-2)**,
   abra **EC2**, depois **Instâncias**. Copie o **ID da instância** do
   TáEmDia (começa com `i-`).
2. **Abra o CloudFormation** na mesma região e clique em **Criar pilha**,
   depois **Com novos recursos (padrão)**.
3. Escolha **Fazer upload de um arquivo de modelo**, envie o
   `infra/monitor-aws.yaml` e clique em **Próximo**.
4. **Nome da pilha:** `taemdia-monitor`. Nos parâmetros:
   - **EmailDoAviso:** o e-mail que vai receber os avisos;
   - **InstanciaDoServidor:** escolha a máquina do passo 1;
   - **Endereco:** deixe como está.
5. Clique em **Próximo** até a última tela. Marque a caixa que diz que o
   CloudFormation pode criar recursos do IAM (é o papel do vigia, com a
   permissão mínima) e clique em **Enviar**.
6. Espere a situação da pilha virar **CREATE_COMPLETE** (1 a 2 minutos).
7. **Confirme o e-mail.** Chega uma mensagem "AWS Notification - Subscription
   Confirmation". Clique em **Confirm subscription**. Sem isso, nenhum aviso
   chega.
8. **Confira.** Em **Lambda**, abra `taemdia-vigia`, aba **Testar**, clique em
   **Testar**: o resultado deve ser `"Site no ar."`. Em **CloudWatch**,
   **Alarmes**, os três aparecem. Em até 10 minutos, todos ficam **OK**.

Nos primeiros minutos pode chegar um aviso de "monitor parado" seguido de um
de volta ao normal. É o alarme olhando antes da primeira execução do vigia.

**Para mudar algo depois:** CloudFormation, pilha `taemdia-monitor`,
**Atualizar**, **Substituir o modelo atual**, e envie o arquivo novo.

**Para desligar tudo:** CloudFormation, pilha `taemdia-monitor`, **Excluir**.

## Onde ver

- **Situação agora:** CloudWatch, **Alarmes**.
- **O que o vigia viu:** CloudWatch, **Grupos de logs**,
  `/aws/lambda/taemdia-vigia`. Cada falha diz o que falhou ("A API respondeu
  502.", "A API respondeu, mas o banco não."). Os registros somem depois de 14
  dias.

## Por que o /health pergunta ao banco

Antes, o `/health` respondia "ok" sem olhar nada além de si mesmo. Com o
PostgreSQL parado, a API continuava viva e jurando que estava tudo bem, e o
monitor ficaria tranquilo com o sistema sem conseguir ler nem gravar coisa
nenhuma.

Agora ele faz um `SELECT 1` e responde **503** quando o banco não responde.
Está em `backend/app/main.py`.

## O que o monitor do site não cobre

- **Memória e disco do servidor.** Exigiriam o agente do CloudWatch rodando
  dentro de uma máquina de 909 MB, disputando memória com o sistema. O RFC
  menciona Prometheus com Grafana, que também não cabem nela. A memória da
  API aparece no painel, logo abaixo.
- **A conexão com o WhatsApp.** Se ela cair, as mensagens vão para a fila de
  reenvio (FE01) e saem quando ela volta, mas o monitor não avisa. A tela de
  Cobranças mostra o que está "Na fila".

A lentidão aparece no painel: tempo médio, as respostas acima de 2 segundos e
os percentis de cada rota.

## Conferência

- `backend/tests/test_monitor_aws.py` lê o modelo e confere a agenda de 1
  minuto, os três alarmes avisando o e-mail (inclusive na volta), a permissão
  mínima e o prazo dos registros. Também tira o código do vigia de dentro do
  modelo e o executa com um site de mentira: tudo no ar, API fora, API viva
  com o banco parado, página fora e uma falha que se resolve na segunda
  tentativa.
- `backend/tests/test_monitoramento.py` garante que o `/health` responde 503
  com o banco fora do ar.

## Painel de monitoramento (dentro do sistema)

O monitor acima responde "o site está no ar?". O painel responde o resto:
quem acessou, o que pediu, em quanto tempo o sistema respondeu e o que
quebrou. Fica em **Monitoramento**, na barra lateral, e só a administração
(`ADMIN_EMAILS`) vê. Inspirado no painel do colega Dereck (E-monitor).

| Aba | O que mostra |
|---|---|
| Visão geral | requisições, erros do servidor, lentas (acima de 2 s), tempo médio, tempo no ar, memória e o gráfico por hora |
| Identidades | cada conta e cada IP sem login, com o risco calculado e os botões de bloquear |
| Jornada | o passo a passo de uma conta, com as rotas traduzidas em frases e separado em sessões |
| Performance | p50, p95 e p99 de cada rota, e as requisições mais lentas |
| Web Vitals | a velocidade de cada tela no navegador de quem usa |
| Erros | as respostas com erro, agrupadas por rota e código |

**Como coleta.** Um "porteiro" na entrada da API anota cada requisição e
deixa o registro numa fila; uma thread grava em lote a cada 2 segundos. A
requisição nunca espera o monitoramento. Fica de fora o `/health` e o próprio
painel.

**Bloqueios.** Bloquear um IP ou uma conta vale na hora no processo que
recebeu o pedido e em até 1 minuto no outro (a produção roda 2 processos).
Conta bloqueada perde também a sessão que já estava aberta. A administração
não pode ser bloqueada, e IP bloqueado ainda alcança a entrada, para quem
administra conseguir desbloquear.

**Retenção.** Os registros são apagados depois de 14 dias, pelo agendador,
toda madrugada (3h30). Está no aviso de privacidade.

Detalhes e decisões: `docs/especificacoes/painel-de-monitoramento.md`.
