# Arquitetura

O TáEmDia em três níveis do modelo C4: o sistema visto de fora (contexto), as
partes que rodam separadas (containers) e a organização interna da API
(componentes). O RFC traz a versão planejada no capítulo 5; este documento
mostra como o sistema está hoje, em produção (capítulo 8.4 do RFC explica as
diferenças).

## Nível 1. Contexto

Quem usa o sistema e com quem ele conversa.

```mermaid
flowchart LR
    vendedora(["Vendedora<br/><i>usa o site para cadastrar,<br/>cobrar e acompanhar</i>"])
    admin(["Administração<br/><i>confere comprovantes e<br/>acompanha o uso</i>"])
    cliente(["Cliente da vendedora<br/><i>recebe a cobrança e<br/>responde 1, 2 ou 3</i>"])

    sistema["<b>TáEmDia</b><br/>cobrança de vendas parceladas<br/>pelo WhatsApp"]

    google["Google<br/><i>login (OAuth 2.0)</i>"]
    whatsapp["WhatsApp<br/><i>pelo número da própria vendedora</i>"]
    gmail["Gmail (SMTP)<br/><i>resumo do dia por e-mail</i>"]

    vendedora -->|navegador, HTTPS| sistema
    admin -->|navegador, HTTPS| sistema
    sistema -->|confere quem é| google
    sistema -->|cobranças e resumo| whatsapp
    whatsapp -->|mensagens| cliente
    cliente -->|resposta 1, 2 ou 3| whatsapp
    sistema -->|resumo com PDF| gmail
```

O cliente da vendedora **nunca entra no sistema**: ele só recebe mensagens e
responde pelo WhatsApp.

## Nível 2. Containers

Tudo roda numa instância EC2 da AWS, em containers Docker. Só o Nginx fica
exposto à internet.

```mermaid
flowchart TB
    navegador(["Navegador"])

    subgraph ec2["AWS EC2 (Docker Compose)"]
        nginx["<b>Nginx</b><br/>HTTPS, arquivos do site,<br/>API sob /api"]
        frontend["<b>Site</b><br/>Angular 17 compilado"]
        api["<b>API</b><br/>Python 3.12, FastAPI<br/>2 processos"]
        agendador["<b>Agendador</b><br/>APScheduler, 1 processo<br/>varredura, resumo, limpezas"]
        db[("<b>PostgreSQL 16</b><br/>dados do sistema<br/>e da Evolution")]
        evolution["<b>Evolution API</b><br/>uma conexão de WhatsApp<br/>por vendedora"]
    end

    google["Google OAuth"]
    gmail["Gmail SMTP"]
    vigia["<b>AWS Lambda</b> taemdia-vigia<br/>+ alarmes do CloudWatch"]

    navegador -->|HTTPS| nginx
    nginx --> frontend
    nginx -->|/api| api
    api --> db
    agendador --> db
    api -->|HTTP interno| evolution
    agendador -->|HTTP interno| evolution
    evolution -->|webhook: respostas| api
    evolution --> db
    api --> google
    agendador --> gmail
    vigia -->|a cada minuto: /api/health| nginx
```

| Container | Por que separado |
|---|---|
| Nginx | Único ponto público: HTTPS, compressão e o caminho `/api` |
| Site | Arquivos estáticos do Angular, servidos pelo Nginx |
| API | Regras de negócio e acesso ao banco. Roda com dois processos |
| Agendador | Processo único. Dentro da API, cada processo criaria o seu e a mesma cobrança sairia duas vezes |
| PostgreSQL | Banco do sistema, sem porta pública |
| Evolution API | Ponte com o WhatsApp. Isolada atrás de um contrato no código (`whatsapp/client.py`) |

Fora do servidor:

- **GitHub Actions** testa, analisa (SonarQube Cloud), compila as imagens e
  publica no GitHub Container Registry. O servidor só baixa e troca, por ordem
  do Systems Manager da AWS, sem SSH. Ver [Deploy automático](deploy-automatico.md).
- **AWS Lambda e CloudWatch** conferem o site a cada minuto e avisam por
  e-mail se ele cair. Ver [Monitoramento](monitoramento.md).

## Nível 3. Componentes da API

O backend é um pacote por assunto, e cada um tem as mesmas camadas. Uma
requisição sempre desce nesta ordem, sem pular camada:

```mermaid
flowchart LR
    req(["Requisição HTTP"]) --> porteiro
    porteiro["<b>Porteiro</b><br/>anota a requisição,<br/>barra IP, conta bloqueada<br/>ou excluída"] --> router
    router["<b>Router</b><br/>HTTP, login (JWT)<br/>e trava da assinatura"] --> schema
    schema["<b>Schema</b><br/>Pydantic: confere<br/>formato e limites"] --> service
    service["<b>Service</b><br/>regras de negócio"] --> regras
    regras["<b>Regras</b><br/>funções puras<br/>(datas, valores, status)"]
    service --> repository
    repository["<b>Repository</b><br/>única camada que toca o banco<br/>sempre filtra por vendedor_id"] --> banco[("PostgreSQL")]
    service --> clientes_ext["<b>Clientes externos</b><br/>WhatsApp, Google, e-mail<br/>(com simulador)"]
```

| Módulo | Responsabilidade |
|---|---|
| `auth` | Login com Google, emissão e validação do JWT, exclusão da própria conta |
| `clientes` | Carteira de clientes, telefone e CPF validados |
| `vendas` | Vendas parceladas, cálculo das parcelas, status derivado das datas |
| `cobrancas` | Envio manual e automático, limites diários, fila de reenvio, webhook |
| `agente` | Respostas 1, 2 e 3, resumo do dia e os trabalhos do agendador |
| `templates` | Textos das mensagens, com vários textos por tipo e um em uso |
| `relatorios` | Painel, ranking e PDF |
| `configuracoes` | Preferências da vendedora (antecedência, resumo, envio automático) |
| `assinatura` | Teste de 7 dias, comprovantes de Pix e a trava de escrita |
| `conta` | Prazo de guarda da conta excluída e limpeza |
| `monitoramento` | Painel da administração, bloqueios de IP e conta |
| `whatsapp` e `correio` | Contratos dos serviços externos, cada um com simulador |

Os detalhes de cada escolha (por que o status da parcela não é gravado, por
que o login é só pelo Google, por que o agendador é separado) estão em
[Decisões técnicas](decisoes-tecnicas.md).
