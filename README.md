# TáEmDia

Cobrança de vendas parceladas pelo WhatsApp, para quem vende no fiado e cobra
cliente por cliente.

> Projeto de Portfólio. Engenharia de Software, Católica SC.
> Autora: Pâmela Baron, 2026.

No ar em https://taemdia.app.br

---

## O problema

Quem vende parcelado por conta própria controla os vencimentos de cabeça, no
caderno ou numa planilha, e cobra mandando mensagem uma a uma. Toma tempo, e
cobrar dá vergonha.

A ideia saiu de um caso real e foi conferida numa pesquisa com quem vende assim:

- todos os que responderam vendem parcelado;
- 83,3% cobram na mão, pelo WhatsApp;
- metade tem dificuldade de cobrar sem parecer insistente;
- 83,3% usariam um sistema como este.

Os sistemas que existem (Asaas, Conta Azul, Bling) são feitos para cobrança
formal, com boleto, ou são ERPs inteiros. Para quem só quer lembrar o cliente
da parcela, sobram.

## O que o sistema faz

A vendedora cadastra o cliente, registra a venda e diz em quantas vezes. O
sistema calcula os vencimentos e manda as mensagens pelo WhatsApp dela: um
lembrete antes, um aviso no dia e a cobrança se atrasar. O cliente responde
1, 2 ou 3, e ela vê no painel quem pagou, quem prometeu e quem sumiu.

| Parte | O que faz |
|---|---|
| Entrada | Login pela conta Google, sem senha para criar |
| Clientes | Carteira com as compras, os pagamentos e quanto cada um deve |
| Vendas | Parcelamento de 1 a 60 vezes, com os vencimentos calculados |
| Cobrança | Mensagens automáticas pelo WhatsApp da vendedora, e o "Cobrar agora" |
| Respostas | O cliente responde 1, 2 ou 3 e o sistema registra |
| Mensagens | Textos editáveis, com nome, valor e data preenchidos sozinhos |
| Painel | Quanto falta receber, quanto entrou no mês e quem está atrasado |
| Ranking | Quem paga em dia e quem costuma atrasar |
| Resumo diário | O que aconteceu no dia, pelo WhatsApp, por e-mail (com PDF) ou pelos dois |
| Assinatura | Sete dias de teste e renovação por Pix, com conferência do comprovante |
| Monitoramento | Painel da administração: acessos, erros e tempo de resposta |

### Regras que o sistema não deixa quebrar

- Mensagem automática só sai em **horário comercial** (8h às 20h, em Brasília).
- No máximo **três mensagens automáticas por cliente por dia**.
- **"Já paguei" não dá baixa.** A parcela fica esperando a vendedora conferir.
- **Cada vendedora conecta o próprio número.** A resposta do cliente só mexe na
  carteira de quem cobrou.
- **Uma conta nunca vê os dados de outra.**

## Do que é feito

| Camada | Tecnologia |
|---|---|
| Interface | Angular 17, TypeScript, Angular Material |
| API | Python 3.12, FastAPI, Pydantic |
| Banco | PostgreSQL 16, SQLAlchemy, Alembic |
| Entrada | Google OAuth 2.0 e JWT |
| WhatsApp | Evolution API, com um simulador para desenvolver sem celular |
| Agendamento | APScheduler |
| Execução | Docker e Docker Compose |

O backend é organizado em camadas, um pacote por assunto:
**router** (HTTP) → **service** (regras) → **repository** (banco). O repository
é a única camada que fala com o banco.

```
taemdia/
├── backend/
│   ├── app/
│   │   ├── core/          configuração, relógio e JWT
│   │   ├── db/            conexão e base dos modelos
│   │   └── modules/       auth, clientes, vendas, cobrancas, agente, whatsapp,
│   │                      templates, relatorios, configuracoes, assinatura,
│   │                      monitoramento
│   ├── alembic/           migrações do banco
│   └── tests/
├── frontend/
│   └── src/app/
│       ├── core/          serviços, regras e interceptor
│       └── pages/         as telas
├── docs/                  documentação técnica
└── docker-compose.yml
```

## Como rodar

Precisa só do **Docker Desktop**:

```bash
docker compose up
```

- Interface: http://localhost:4200
- API: http://localhost:8000
- Documentação da API: http://localhost:8000/docs

O passo a passo está em [COMO-RODAR.md](COMO-RODAR.md).

## Testes

```bash
docker compose exec backend pytest
```

```bash
docker compose --profile testes run --rm frontend-testes
```

São 727 testes no backend, cobrindo 95% do código, e 260 no frontend, cobrindo
75%. As metas eram 75% e 25%. Como os testes são pensados está em
[docs/testes.md](docs/testes.md).

## Documentação

| Documento | Sobre |
|---|---|
| [RFC](docs/rfc/RFC-TaEmDia.pdf) | A proposta do projeto, versão 2.0, com a situação atual no capítulo 8 |
| [docs/requisitos.md](docs/requisitos.md) | Requisitos, regras de negócio e casos de uso |
| [docs/arquitetura.md](docs/arquitetura.md) | Diagramas C4: contexto, containers e componentes |
| [docs/roteiro-do-avaliador.md](docs/roteiro-do-avaliador.md) | Passo a passo para testar o sistema em produção |
| [docs/evidencias/](docs/evidencias/) | Prints de cobertura, CI/CD e monitoramento |
| [COMO-RODAR.md](COMO-RODAR.md) | Instalar e rodar |
| [docs/convencoes.md](docs/convencoes.md) | As regras que valem para o código inteiro |
| [docs/zona-morta.md](docs/zona-morta.md) | Erros já cometidos no projeto, e como evitar cada um |
| [docs/decisoes-tecnicas.md](docs/decisoes-tecnicas.md) | Por que cada escolha foi feita |
| [docs/modelo-de-dados.md](docs/modelo-de-dados.md) | Tabelas e relações |
| [docs/testes.md](docs/testes.md) | Estratégia e cobertura de testes |
| [docs/whatsapp-conectar.md](docs/whatsapp-conectar.md) | Conectar o número de WhatsApp |
| [docs/monitoramento.md](docs/monitoramento.md) | Monitor do site e painel da administração |
| [docs/deploy.md](docs/deploy.md) | Colocar no servidor |
| [docs/checklist-seguranca.md](docs/checklist-seguranca.md) | O que foi conferido de segurança |
| [docs/google-oauth-setup.md](docs/google-oauth-setup.md) | Configurar o login com Google |

As especificações das partes que não estavam no RFC (assinatura, WhatsApp por
vendedor, painel de monitoramento e resumo por e-mail) ficam em
`docs/especificacoes/`.

## O que conta como sucesso

São as metas definidas no RFC:

- a API responde em menos de 500 ms nas operações comuns;
- o tempo gasto com cobrança manual cai pelo menos pela metade;
- mais de 90% das cobranças automáticas são entregues;
- o painel e os relatórios saem sozinhos, sem planilha;
- os clientes inadimplentes aparecem e são classificados sem trabalho manual.

## O que ficou de fora

- Entrada por e-mail e senha: o acesso é só pela conta Google.
- Cobrança por boleto ou Pix automático: o sistema lembra, não recebe.
- Aplicativo para celular: é um site que funciona no celular.
- Mais de uma pessoa na mesma conta.
- Aviso por SMS. O e-mail existe só para o resumo diário da vendedora; as
  cobranças aos clientes saem só pelo WhatsApp.
