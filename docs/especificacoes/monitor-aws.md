# Monitor do site pela AWS

Data: 24/11/2026 · Situação: implementado (falta a autora criar a pilha na AWS)

> **Pedido do orientador.** O monitor rodava no GitHub a cada 30 minutos. Se o
> site caísse logo depois de uma consulta, a autora ficava até meia hora sem
> saber. O orientador pediu para tirar o monitor do GitHub e fazer pela AWS,
> onde o sistema já está. Requisito tocado: monitoramento básico do RFC
> (critério 4 do Demo Day).

Uma observação sobre os minutos do GitHub: o repositório é público, e
repositório público não consome a cota de minutos das Actions. O motivo que
pesa na troca é o tempo de resposta a uma falha.

## O que muda

| | Antes (GitHub) | Agora (AWS) |
|---|---|---|
| Frequência | a cada 30 minutos (com atraso em horário de pico) | a cada 1 minuto |
| Tempo até o aviso | até uns 35 minutos | uns 2 a 3 minutos |
| Aviso de que voltou | não | sim, outro e-mail |
| Servidor travado por inteiro | só pelo site fora do ar | alarme próprio, pelo status check da EC2 |
| Se o próprio monitor parar | parava calado depois de 60 dias sem atividade | alarme próprio |
| Custo | zero | zero, dentro do nível gratuito da AWS |

## Caminhos considerados

1. **Lambda agendada (escolhido).** Um código curto roda a cada minuto, abre
   o site e falha quando algo está errado. O alarme olha as falhas. Código
   nosso, testável, dentro do nível gratuito.
2. **Health check do Route 53.** Sem código e a cada 30 segundos, mas pago à
   parte, e o alarme dele precisa morar em us-east-1, longe do servidor
   (us-east-2).
3. **CloudWatch Synthetics.** Feito para isso, mas cobra por execução: a cada
   poucos minutos passa de 10 dólares por mês. Descartado.

## Desenho

Tudo nasce de um arquivo só, `infra/monitor-aws.yaml`, um modelo do
CloudFormation. A autora envia o arquivo pelo site da AWS e a AWS cria as
peças. Apagar a pilha apaga tudo de uma vez.

| Peça | O que faz |
|---|---|
| Vigia (Lambda, Python 3.12, 128 MB) | Consulta `/api/health` (precisa voltar 200 **e** `"banco":"ok"`) e a página inicial (precisa voltar 200). Tenta de novo depois de 5 segundos antes de acusar. Se algo falhar, termina com erro e diz o quê |
| Agenda (regra do EventBridge) | Roda o vigia a cada 1 minuto |
| Alarme "site fora do ar" | Dispara com 2 minutos seguidos de erro do vigia. Avisa quando dispara e quando volta ao normal |
| Alarme "monitor parado" | Dispara se o vigia não rodar nenhuma vez em 10 minutos |
| Alarme "servidor travado" | Dispara com 2 minutos seguidos de falha no status check da EC2, que a AWS mede de graça |
| Aviso (tópico do SNS) | Manda o e-mail. A AWS pede confirmação do endereço uma vez |
| Registros do vigia | Guardados por 14 dias, como os do painel |

O que a autora informa ao criar: o e-mail que recebe os avisos e o ID da
máquina. O endereço do site já vem preenchido.

**Permissões.** O vigia só pode escrever o próprio registro (a política
básica da Lambda). Não lê banco, não mexe no servidor, não cria nada.

**Escrita do modelo.** As funções do CloudFormation vão na forma longa
(`Ref:`, `Fn::GetAtt:`), sem as abreviações com `!`. Assim o arquivo é YAML
comum e os testes o leem com `yaml.safe_load`, do mesmo jeito que já leem os
fluxos do GitHub.

## Custo

Pelas tabelas de preço da AWS, tudo fica no nível gratuito que não expira:

| Serviço | Uso por mês | Gratuito por mês |
|---|---|---|
| Lambda | uns 43 mil execuções curtas | 1 milhão de execuções |
| EventBridge | regra agendada | regra agendada não é cobrada |
| CloudWatch | 3 alarmes | 10 alarmes |
| SNS | poucos e-mails | 1.000 e-mails |

Vale conferir a página de cobrança da AWS um dia depois de criar.

## O que sai

- `.github/workflows/monitor.yml` é apagado.
- Os testes que conferiam esse fluxo passam a conferir o modelo novo.

## Testes

`backend/tests/test_monitor_aws.py`:

- **O modelo:** roda a cada 1 minuto; os alarmes avisam o tópico do e-mail,
  inclusive na volta ao normal; o alarme do site espera 2 minutos; existe o
  alarme do monitor parado e o do servidor; o vigia só tem a permissão básica;
  os registros expiram em 14 dias.
- **O código do vigia:** é lido de dentro do modelo e executado com um site de
  mentira, sem internet. Casos: tudo no ar; API fora; API viva com o banco
  parado; página fora; uma falha que se resolve na segunda tentativa.

Essa guarda entra na lista do `test_guardas_ativas.py`, para não pular em
silêncio no CI.

Os testes do `/health` (responde 503 com o banco parado) continuam onde estão,
em `test_monitoramento.py`.

## Documentos

- `docs/monitoramento.md`: reescrito, com o passo a passo de criação no site
  da AWS. Corrige também a frase de que o sistema "não mede lentidão", que
  deixou de ser verdade com o painel de monitoramento.
- `docs/decisoes-tecnicas.md`: a decisão e o preço dela.
- `GUIA-PROVA-DE-AUTORIA.md`: só o trecho de monitoramento.
- Fica com a autora: atualizar o RFC.

## O que este monitor não cobre

- Memória e disco do servidor. Exigiriam o agente do CloudWatch rodando numa
  máquina de 909 MB. O painel de monitoramento mostra a memória da API.
- A conexão com o WhatsApp. As mensagens que falham vão para a fila de
  reenvio (FE01), e a tela de Cobranças mostra o que está "Na fila".
