# WhatsApp de verdade, um número por vendedor

Data: 11/11/2026 · Situação: implementado

Decisão: cada vendedor conecta o próprio número, em vez de um número único
para o sistema. Requisitos: RFC 5.3.7 (camada do WhatsApp), UC09 (respostas do devedor),
UC10 (resumo diário), RN14 (parcela em aberto mais antiga), RNF07 (isolamento
entre contas).

## Problema

O sistema usava **uma conexão de WhatsApp para todos os vendedores**
(`EVOLUTION_INSTANCIA=taemdia`). Ao ligar o modo real apareceram cinco falhas:

1. **Sequestro do número.** Qualquer assinante via o QR Code e o botão
   "Desconectar" da conexão única.
2. **Resposta no vendedor errado.** O webhook procurava a parcela pelo número do
   devedor entre **todos** os vendedores. Quem compra de duas vendedoras e
   responde "1" podia marcar a parcela da outra (fere o RNF07).
3. **Formato do webhook.** O endpoint esperava `{"numero", "texto"}`; a
   Evolution manda `{"event": "messages.upsert", "instance", "data": {...}}`.
   Toda resposta real seria recusada com 422.
4. **Instância nunca criada.** O sistema pedia o QR Code de uma instância que
   ninguém criou; a Evolution responde 404.
5. **Imagem inexistente.** `atendai/evolution-api` saiu do Docker Hub. A versão
   2 (`evoapicloud/evolution-api`) também exige banco de dados; com
   `DATABASE_ENABLED=false` ela não sobe ("Database provider invalid").
   Conferido em 2026-11-11 rodando a imagem.

## Desenho

**Uma instância por vendedor**, com nome derivado do id:
`<EVOLUTION_INSTANCIA>-<vendedor_id>` (ex.: `taemdia-3f2a...`). Nome
determinístico: não precisa de coluna nova nem de migração, e o webhook descobre
o vendedor pelo nome da instância.

| Peça | Mudança |
|---|---|
| `whatsapp/instancias.py` (novo, puro) | `nome_da_instancia(vendedor_id)` e `vendedor_da_instancia(nome)` |
| `whatsapp/evolution_webhook.py` (novo, puro) | `ler_mensagem(payload)`: devolve instância, número e texto, ou `None` para evento que não é mensagem recebida (outros eventos, `fromMe`, grupo, sem texto) |
| `clientes/regras.py` | `variantes_do_numero(numero)`: o WhatsApp às vezes identifica celular brasileiro antigo **sem o nono dígito**; a busca aceita as duas formas |
| `whatsapp/client.py` | `get_whatsapp_client(vendedor_id)`; ao receber 404 no estado, cria a instância e devolve o QR Code |
| `cobrancas/repository.py` | busca por número **filtrada por `vendedor_id`** e pelas variantes do número |
| `agente/service.py` | `processar_resposta(vendedor_id, numero, texto)` |
| `cobrancas/router.py` | serviço montado com o cliente do vendedor logado; webhook lê o formato da Evolution e responde 200 para evento ignorado (para a Evolution não reenviar) |
| `agente/agendador.py` | monta os serviços por vendedor dentro do laço |
| `docker-compose*.yml` | imagem `evoapicloud/evolution-api:v2.3.7`, banco `evolution` no mesmo PostgreSQL, evento `MESSAGES_UPSERT` ligado, limite de memória |
| `docs/whatsapp-conectar.md` | passo a passo novo, incluindo o servidor |

Simulador: continua um só, compartilhado. Ele não envia nada, então não há
número para separar.

## Servidor (pelo Session Manager)

909 MB de RAM. A Evolution usa uns 224 MB parada (medido). Antes de ligar:
swap de 2 GB, `mem_limit` no container, `COMPOSE_PROFILES=whatsapp`,
`EVOLUTION_API_KEY` e `WEBHOOK_TOKEN` no `.env` do servidor.

## Testes

- Funções puras: nome da instância (ida e volta, nome alheio), leitura do
  webhook (texto simples, texto estendido, `fromMe`, grupo, outro evento,
  número em `remoteJidAlt`), variantes do número.
- Isolamento: duas vendedoras com o mesmo devedor; a resposta pela instância
  de uma não toca a parcela da outra.
- Cliente Evolution: 404 no estado cria a instância e devolve o QR Code.
- Webhook: evento ignorado devolve 200; token continua obrigatório.
- Agendador: cada vendedor envia pela própria instância.
