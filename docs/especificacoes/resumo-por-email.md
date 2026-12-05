# Resumo diário por e-mail

Data: 20/11/2026 · Situação: implementado

> **Escopo novo.** O RFC deixa "notificação por e-mail" fora do escopo. A tela
> do Resumo diário, porém, já oferecia os canais E-mail e Ambos, e quem os
> escolhia não recebia nada: o agendador ignorava o canal e mandava sempre pelo
> WhatsApp. Este documento fecha essa promessa. Requisitos tocados: UC10
> (resumo diário), RN-R02 (dia parado não gera envio), RN-R03 (destino do
> resumo).

## O que muda para a vendedora

| Canal escolhido | Antes | Agora |
|---|---|---|
| WhatsApp | WhatsApp | WhatsApp |
| E-mail | WhatsApp (o e-mail nunca chegava) | E-mail |
| Ambos | Só WhatsApp | WhatsApp e e-mail |

O e-mail leva o mesmo resumo do WhatsApp, em texto, com o **PDF do dia em
anexo** (o mesmo do botão "Exportar PDF"). Continua valendo **um resumo por dia
em cada canal**, e dia sem movimento não gera envio.

Só o resumo da vendedora vai por e-mail. As cobranças aos clientes continuam só
pelo WhatsApp.

## Desenho

| Peça | O que faz |
|---|---|
| `modules/correio/client.py` | `EmailClient` com duas implementações, igual ao WhatsApp: o simulador (registra e não envia) e o Gmail (SMTP com STARTTLS, porta 587) |
| `get_email_client()` | Usa o Gmail quando `SMTP_USUARIO` e `SMTP_SENHA` estão preenchidos; senão, o simulador |
| `AgenteService.enviar_resumo_por_email` | Monta o texto e o PDF, envia e registra no histórico com o tipo `resumo_email` |
| `agendador.job_resumo_diario` | Lê o canal e envia em cada um que foi escolhido |

O histórico separa resumo de cobrança em vários lugares (limite de 3 por dia,
fila de reenvio, números do resumo). Os dois tipos de resumo (`resumo` e
`resumo_email`) ficam numa constante só, `TIPOS_DE_RESUMO`, para nenhum deles
contar como cobrança.

O e-mail que falha fica registrado como "pendente" e sai na rodada seguinte do
agendador, dentro da janela do horário escolhido. Não há fila de reenvio
própria: o resumo de ontem não interessa amanhã.

## Configuração (Gmail do projeto)

No `.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORTA=587
SMTP_USUARIO=conta-do-projeto@gmail.com
SMTP_SENHA=<senha de app, 16 letras>
EMAIL_REMETENTE=TáEmDia <conta-do-projeto@gmail.com>
```

A senha **não é a senha da conta**: é uma "senha de app", criada em Conta
Google → Segurança → Verificação em duas etapas → Senhas de app. Ela só
existe com a verificação em duas etapas ligada. O Gmail aceita 500 envios por
dia, o que sobra para o TCC.

## Correção feita junto

Os números do resumo contavam os envios pelo dia em UTC, não pelo de Brasília:
o que saía entre 21h e meia-noite entrava no resumo do dia seguinte. Agora a
janela do dia é a de Brasília (`janela_utc_do_dia`), como no resto do sistema.

## Testes

`backend/tests/test_resumo_por_email.py`: conteúdo do e-mail e do anexo,
envio com servidor falso, falha de conexão sem derrubar nada, escolha da
implementação pela configuração, um por dia em cada canal, os três canais no
agendador, e o resumo de e-mail fora da conta das cobranças.
