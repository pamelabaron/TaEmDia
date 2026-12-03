# Monitoramento

Duas camadas: um monitor na AWS, que confere o site de fora a cada minuto e
avisa por e-mail, e o painel de monitoramento dentro do sistema, para a
administração ver uso, erros e lentidão.

| Arquivo | O que mostra |
|---|---|
| `01-cloudwatch-alarmes.png` | Os três alarmes no CloudWatch: site fora do ar, monitor parado e servidor travado |
| `02-lambda-execucoes.png` | A função `taemdia-vigia` rodando a cada minuto |
| `03-email-alerta.png` | Um e-mail de alerta recebido (se houver) |
| `04-health.png` | `https://taemdia.app.br/api/health` respondendo `"banco":"ok"` |
| `05-painel-visao-geral.png` | Painel de monitoramento, aba Visão geral |
| `06-painel-erros.png` | Painel de monitoramento, aba Erros |
| `07-painel-performance.png` | Painel de monitoramento, aba Performance |

Os prints do painel não mostram e-mail nem IP de quem acessou o sistema (LGPD).
