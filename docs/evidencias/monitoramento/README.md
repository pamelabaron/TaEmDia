# Monitoramento

Duas camadas: um monitor na AWS, que confere o site de fora a cada minuto e
avisa por e-mail, e o painel de monitoramento dentro do sistema, para a
administração ver uso, erros e lentidão. Prints de 03/12/2026.

## Monitor na AWS

Três alarmes no CloudWatch: site fora do ar, monitor parado e servidor travado.

![Alarmes do CloudWatch](01-cloudwatch-alarmes.png)

A função `taemdia-vigia` roda a cada minuto e consulta a API e a página:

![Execuções da função na AWS](02-lambda-execucoes.png)

O e-mail que chega quando o site volta ao normal (dados da conta cobertos):

![E-mail de alerta do CloudWatch](03-email-alerta.png)

O `/health` pergunta ao banco, e o monitor confere o `"banco":"ok"`:

![Resposta do health](04-health.png)

## Painel de monitoramento do sistema

Só a administração vê. As abas Identidades e Jornada, que mostram quem
acessou, ficaram de fora destes prints (LGPD).

![Visão geral](05-painel-visao-geral.png)

![Erros](06-painel-erros.png)

![Performance](07-painel-performance.png)
