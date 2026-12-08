# Testes Automatizados

O backend é coberto por testes automatizados com **pytest**, conforme exigido no
RFC (cobertura mínima de 75% no backend).

## Como rodar

Com o sistema no ar (`docker compose up`), execute:

```bash
docker compose exec backend pytest
```

Isso roda toda a suíte e mostra o relatório de cobertura no terminal.

Para rodar só um arquivo:

```bash
docker compose exec backend pytest tests/test_ranking.py
```

## Resultado atual

| Métrica | Valor |
|---|---|
| Testes | **724** (mais 3 que só rodam com o repositório inteiro visível) |
| Cobertura do backend | **95%** |
| Meta do RFC | 75% ✅ |

Medido em 24/11/2026.

O relatório detalhado em HTML fica em `backend/htmlcov/index.html` (abra no
navegador) e o `backend/coverage.xml` é o formato lido pelo SonarCloud.

## O que é testado

São 53 arquivos em `backend/tests/`. Os principais:

**Unitários** (regras soltas, sem banco, rodam em milissegundos):

| Arquivo | O que cobre |
|---|---|
| `test_regras_cobranca.py` | Horário comercial (RN11), escolha do template por data, variáveis da mensagem, opções de resposta, limite diário (RN10) |
| `test_ranking.py` | Classificação bom/regular/inadimplente/sem histórico (RN15/RN16) |
| `test_vendas_calculos.py` | Divisão em parcelas (centavos), vencimentos mensais (fim de mês, ano bissexto), status da parcela (RN09) |
| `test_templates.py` | Substituição de variáveis e templates padrão |
| `test_security.py` | Emissão e validação do token de sessão (JWT) |
| `test_regras_cliente.py` | CPF e telefone do cliente (RN-C01 e RN-C02) |
| `test_regras_assinatura.py` | Vigência da assinatura (RN-A01 a RN-A04) |

**De integração** (chamam a API com o banco de testes):

| Arquivo | O que cobre |
|---|---|
| `test_fluxo_completo.py` | O caminho inteiro: login, cliente, venda, cobrança, resposta, pagamento e resumo (Marco M4) |
| `test_api_clientes.py` | Cadastro, WhatsApp único (RF05), soft delete e **isolamento entre contas** (RNF07) |
| `test_api_vendas.py` | Registro de venda, validações (RN06/RN07), pagamento, cancelamento e saldo devedor |
| `test_api_cobrancas.py` | Disparo manual, varredura automática e as regras de envio |
| `test_agente.py` | Respostas 1/2/3 do devedor, texto livre ignorado, resposta duplicada e resumo diário |
| `test_api_configuracoes.py` | Configurações do agente e validação de faixa |
| `test_api_relatorios.py` | Painel financeiro (KPIs) e ranking |
| `test_api_templates.py` | API de templates e prévia |
| `test_whatsapp_client.py` | Simulador e Evolution API (com respostas simuladas) |
| `test_whatsapp_por_vendedor.py` | Um WhatsApp por vendedor, cada um na sua instância (UC09, RNF07) |
| `test_cobranca_sem_repeticao.py` | Uma cobrança por parcela por dia, e nenhuma para quem disse que já pagou |
| `test_resumo_por_email.py` | Resumo diário por e-mail, com o PDF do dia anexo (UC10, RN-R02, RN-R03) |
| `test_trava_assinatura.py` | Todo endpoint que grava exige assinatura válida |
| `test_login_com_state.py` | Login com Google confere o `state` (UC01, RN01) |
| `test_seguranca.py` | Controles de segurança do checklist antes do deploy |
| `test_painel_monitoramento.py` | Painel da administração: acessos, erros, tempo de resposta e bloqueios |

**Guardas** (leem o código do projeto e acusam quando uma regra é quebrada):

| Arquivo | O que vigia |
|---|---|
| `test_dia_de_hoje_no_sistema.py` | Ninguém pergunta o dia ao servidor (UTC); todo mundo usa o de Brasília |
| `test_guardas_ativas.py` | Nenhuma guarda pula em silêncio por não achar o arquivo que devia ler |
| `test_cobertura_frontend.py` | A lista do `cobertura.spec.ts` continua com todos os arquivos do site |
| `test_monitor_aws.py` | O modelo do monitor da AWS, e o código do vigia executado com um site de mentira |

## Como funciona

- Os testes usam um **banco separado** (`taemdia_test`), criado automaticamente.
  Os dados reais nunca são tocados.
- Cada teste começa com o banco limpo.
- O agendador de tarefas fica desligado durante os testes.
- Nenhuma mensagem de WhatsApp nem e-mail sai de verdade: usa-se o simulador,
  mesmo que o `.env` da máquina tenha a chave real (o `conftest.py` apaga).

## Testes do frontend

```bash
docker compose --profile testes run --rm frontend-testes
```

Roda num container com Chromium embutido (`docker/frontend-testes.Dockerfile`),
sem instalar nada no computador. Na primeira vez a imagem é construída e as
dependências são instaladas; depois é rápido.

### Resultado atual

| Métrica | Valor |
|---|---|
| Testes | **260** |
| Comandos | 75,29% |
| Linhas | 77,37% |
| Ramos | 67,1% |
| Funções | 68,45% |
| Meta do playbook | 25% ✅ |

Medido em 23/11/2026.

### A meta de 25%

O playbook do portfólio exige 25% de cobertura no frontend. A meta está no
`frontend/karma.conf.js`, e o comando **falha** abaixo dela, nas quatro medidas
(comandos, linhas, ramos e funções).

### Por que existe o `cobertura.spec.ts`

O Karma só mede o que entra na compilação, e só entra o que algum teste importa.
Sem cuidado, a porcentagem mede apenas os arquivos que já têm teste: a primeira
medição deste projeto deu 72%, mas o total eram 9 arquivos de 35. Com todos
dentro, o número honesto era 27%.

`frontend/src/app/cobertura.spec.ts` importa todos os arquivos do site, para que
o denominador seja o site inteiro. O teste `backend/tests/test_cobertura_frontend.py`
confere que a lista continua completa: arquivo novo que ninguém importar lá
sairia da conta em silêncio.

### O que é testado

| Arquivo | Cobre |
|---|---|
| `core/regras-cliente.spec.ts` | CPF e telefone (RN-C01 e RN-C02) |
| `core/servicos.spec.ts` | Endereço e verbo de cada chamada à API |
| `core/erros.spec.ts` | A trava da assinatura (402) |
| `core/datas.spec.ts` | Conversão de UTC para o horário local |
| `app.component.spec.ts` | Menu e barra lateral |
| `pages/clientes/clientes.component.spec.ts` | Conferência do cadastro antes de chamar a API |
| `pages/configuracoes/cobranca.component.spec.ts` | Salvar e Cancelar, e o envio parcial de campos |

| `core/mascaras.spec.ts` | Formato do telefone e do CPF enquanto a pessoa digita |
| `core/dinheiro.spec.ts` | Dinheiro como `R$ 1.234,50` |
| `pages/cobrancas/cobrancas.component.spec.ts` | Histórico de cobranças, inclusive o resumo por e-mail |
| `pages/monitoramento/monitoramento.component.spec.ts` | Painel da administração |
| `tema-escuro.spec.ts` | Mede o contraste de todo texto em cada tela |

São 25 arquivos `.spec.ts`, cada um ao lado do arquivo que testa.

O contraste das cores é medido aqui. Já espaçamento, arranjo das telas e
tamanho de alvo de toque dependem da largura da janela, e isso se mede no
navegador com a tela emulada, usando `getBoundingClientRect()`.
