# Como conectar o WhatsApp de verdade

**Cada vendedor conecta o próprio número.** A cobrança chega ao devedor pelo
WhatsApp de quem vendeu, que ele já conhece, e a resposta volta para a carteira
de quem cobrou, nunca para a de outro vendedor (RNF07).

O sistema funciona em **dois modos**:

| Modo | O que acontece | Quando usar |
|---|---|---|
| **Simulador** (padrão) | As mensagens são geradas e registradas no histórico, mas **não são enviadas**. | Para desenvolver, testar e demonstrar sem depender do celular. |
| **Real** (Evolution API) | Cada mensagem sai pelo WhatsApp do vendedor dono da parcela. | Com clientes reais. |

Enquanto `EVOLUTION_API_KEY` estiver vazia, o sistema fica no simulador.

---

## No computador (desenvolvimento)

1. No `.env`, preencha `EVOLUTION_API_KEY` com uma senha inventada por você.
2. Suba o serviço do WhatsApp junto com o resto:
   ```bash
   docker compose --profile whatsapp up -d
   ```
   Na primeira vez ele baixa a imagem (uns 390 MB) e cria sozinho o banco
   `evolution` dentro do mesmo PostgreSQL.
3. Recrie a API para ela ler a chave: `docker compose up -d --force-recreate backend`.
4. Siga "Conectar o número", abaixo.

## No servidor (produção)

O servidor tem 909 MB de memória, e o serviço do WhatsApp usa uns 230 MB
parado. Por isso o primeiro passo é uma memória de reserva no disco (swap).
Todos os comandos vão no Session Manager, na pasta do sistema.

**1. Memória de reserva (uma vez só).** Confira antes se já existe com
`free -m` (linha "Swap"). Se estiver zerada:
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

**2. Configuração.** No `.env` do servidor, confira ou acrescente:
```
EVOLUTION_API_URL=http://evolution:8080
EVOLUTION_API_KEY=<uma senha longa inventada>
WEBHOOK_TOKEN=<outra senha longa inventada>
COMPOSE_PROFILES=whatsapp
```
`COMPOSE_PROFILES=whatsapp` faz o deploy automático subir o WhatsApp junto com
o resto. Sem essa linha, o serviço fica desligado.

**3. Subir.**
```bash
docker compose -f docker-compose.prod.yml up -d && docker compose -f docker-compose.prod.yml restart nginx
```

**4. Conferir.** Depois de um minuto, `docker compose -f docker-compose.prod.yml ps`
deve mostrar o serviço `evolution` como "Up", e `free -m` deve mostrar memória
livre ou swap em uso, nunca o sistema travado.

## Conectar o número (cada vendedor faz no seu)

1. Entre no sistema com a **sua** conta e abra **WhatsApp** no menu.
2. Na primeira vez o sistema cria a sua conexão e mostra um **QR Code**.
3. No celular do número que vai cobrar: **WhatsApp → Configurações → Aparelhos
   conectados → Conectar um aparelho**, e escaneie o QR Code.
4. Aguarde alguns segundos. A tela percebe sozinha e passa a mostrar **Conectado**, com o número que entrou.

Cada vendedor vê e desconecta **só o próprio número**.

> Se o QR Code não aparecer, aguarde alguns segundos e recarregue a página. O serviço
> leva um instante para iniciar.

## Testar

No perfil de um cliente, clique em **Cobrar** numa parcela. A mensagem chega no
WhatsApp do cliente, enviada pelo número do vendedor. Responda "1" pelo celular
do cliente: a parcela passa a **Aguardando confirmação**.

---

## Desligar

- Desconectar o seu número: botão **Desconectar** na tela WhatsApp.
- Voltar ao simulador: apague `EVOLUTION_API_KEY` no `.env` e recrie a API.
- Parar o serviço no servidor: tire `COMPOSE_PROFILES=whatsapp` do `.env` e rode
  `docker compose -f docker-compose.prod.yml --profile whatsapp stop evolution`.

---

## Como o sistema se comporta

- **Envio automático**: o agendador varre as parcelas de hora em hora, das **08h
  às 20h** (horário de Brasília), e envia lembrete, vencimento ou atraso pelo
  WhatsApp de cada vendedor. Respeita o limite de **3 mensagens automáticas por
  cliente por dia**.
- **Respostas do devedor**: o cliente responde **1**, **2** ou **3**. Texto livre
  não muda nada no sistema e não recebe resposta automática: como o número é o
  seu WhatsApp, a mensagem chega no seu celular e é você quem responde.
  A resposta só é procurada na carteira do vendedor que recebeu a mensagem.
- **Celular sem o nono dígito**: o WhatsApp às vezes identifica celulares antigos
  sem o nove. O sistema procura das duas formas.
- **"1 - Já paguei" não confirma o pagamento**: a parcela fica como *Aguardando
  confirmação* e **você** decide se marca como paga.
- **Resumo diário**: sai do seu WhatsApp para o número configurado (ou para o
  seu próprio), no horário escolhido, e só se houve atividade no dia.
- **Vendedor sem número conectado**: as mensagens ficam *Na fila* e são
  reenviadas quando ele conectar.
- **Cuidado com banimento**: o WhatsApp bane números que mandam muita mensagem
  automática. Comece com poucos clientes reais.
