# Painel de monitoramento (administração)

Data: 11/11/2026 · Situação: implementado

Inspirado no painel de monitoramento do colega Dereck (`Dereckkk1/E-monitor`,
`docs/features/admin-monitoring.md`), com as mesmas seis abas. Requisitos
tocados: RNF07 (isolamento: aqui é a exceção documentada da administração),
RN01 (acesso autenticado) e LGPD.

> **Escopo novo.** O painel não consta no RFC. É uma decisão tomada depois,
> para a administração enxergar o uso e os erros do sistema, e deve ser
> apresentada como tal.

## O que responde

Quem acessou, o que pediu, em quanto tempo o sistema respondeu e o que quebrou.
Só a administração (`ADMIN_EMAILS`) vê, pela trava `exigir_admin` que já existe.

## Coleta

```
requisição → PorteiroDeMonitoramento (ASGI) → rota → resposta
                │ IP ou conta bloqueada? 403 (menos /admin, /auth, /health)
                └─ depois da resposta: Coletor.registrar(amostra)   (não bloqueia)
                                         │ fila de 5000; cheia = descarta e conta
                                         └─ thread: grava em lote a cada 2 s ou 200
```

- Amostra: instante, rota **padrão** (`/clientes/{cliente_id}`, sem o id real),
  método, status, duração em ms, IP (`X-Real-IP` do Nginx), vendedor do token
  (lido sem consultar o banco), erro (5xx), lenta (> 2 s).
- Fora da coleta: `/health`, `OPTIONS`, o próprio painel e o envio de Web Vitals
  (senão o painel mede a si mesmo).
- Cada processo da API tem o seu coletor (a produção roda 2 workers).
- **Retenção de 14 dias** (o Dereck usa 30; o servidor tem 909 MB). Limpeza
  diária pelo agendador, que já existe.

## Bloqueios

- **IP:** tabela `ip_bloqueado`.
- **Conta:** `vendedor.ativo = false`. A administração não pode bloquear a si
  mesma nem outra conta de `ADMIN_EMAILS`.
- O porteiro guarda os dois conjuntos em memória e relê do banco a cada 60 s;
  quem bloqueia atualiza o próprio processo na hora. Corte em até 1 minuto,
  **inclusive para quem já tem sessão aberta** (o original do Dereck só barrava
  o próximo login, com até 8 h de exposição).

## Tabelas (migração nova)

| Tabela | Uma linha por |
|---|---|
| `requisicao_log` | requisição |
| `ip_bloqueado` | IP bloqueado |
| `web_vital` | métrica de velocidade enviada pelo navegador |

## Endpoints (`/admin/monitoramento`, todos com `exigir_admin`)

`visao-geral`, `linha-do-tempo`, `rotas`, `erros`, `lentas`, `atores`, `ator`,
`web-vitals`, `ips-bloqueados` (GET/POST/DELETE), `contas/{id}/bloquear`,
`contas/{id}/desbloquear`. Período: `1h | 24h | 7d | 14d`, padrão 24h.
Fora do prefixo: `POST /web-vitals` (qualquer conta logada).

## Regras puras (`monitoramento/regras.py`)

- **Risco** (igual ao original): 404s até 40 pontos, diversidade de rotas até
  35 (com 5+ requisições), anônimo +15, volume +5/+10 (200+/500+).
  Baixo < 15 ≤ médio < 35 ≤ alto < 60 ≤ crítico.
- **Saúde da rota:** crítico se p95 > 5 s ou erro > 5%; atenção se p95 > 1 s ou
  erro > 1%; senão saudável.

## Tela (`/monitoramento`)

Abas: Visão geral (números, tempo no ar, memória, gráfico por hora em SVG
próprio), Identidades (IP x conta, risco, bloquear), Jornada (passo a passo de
uma conta, rota traduzida em frase, sessões por 30 min sem uso, repetições
agrupadas), Performance (p50/p95/p99 por rota), Web Vitals (LCP, INP, CLS, FCP,
TTFB por tela), Erros. Cores de estado do tema: verde saudável, laranja
atenção, vermelho crítico, com texto escuro por cima.

## LGPD

`/privacidade` ganha o parágrafo: IP e caminho no sistema guardados por 14 dias,
para segurança e diagnóstico.

## Testes

Backend: regras (risco, saúde), coletor (lote, fila cheia descarta sem travar),
porteiro (rota padrão, sem o id; exclusões; 403 para IP e conta bloqueados;
administração passa), endpoints (vendedor comum 403; números batem com o banco),
limpeza (só o antigo). Frontend: tradução de rota em frase, sessões, rajadas,
tela montada com contraste medido no tema escuro.
