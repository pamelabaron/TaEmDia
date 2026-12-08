# Deploy em Produção (AWS EC2)

Guia para colocar o TáEmDia no ar em um servidor, com HTTPS.
Corresponde ao Sprint 10 / Marco M4 do RFC.

> **Antes de começar:** este passo envolve criar uma conta na AWS, que exige
> cartão de crédito mesmo no nível gratuito. Esse cadastro precisa ser feito por
> você. O restante já está preparado no projeto.

**Escolhas desta instalação:** instância `t3.micro` (gratuita nos 12 primeiros
meses de uma conta nova) e domínio próprio, o `taemdia.app.br`, registrado no
Registro.br.

---

## Visão geral

Em produção o sistema roda assim:

```
Internet  →  Nginx (HTTPS)  →  ┬→  frontend (Angular compilado)
                               └→  backend (FastAPI)  →  PostgreSQL
                                                      →  Evolution API

                   agendador (processo separado)  →  PostgreSQL
```

Só o Nginx fica exposto. Banco, Evolution API e agendador ficam na rede interna
do Docker, sem porta pública.

**Por que o agendador é um container separado:** a API sobe com dois workers, e
cada worker é um processo. Se o agendador subisse dentro dela, cada processo
criaria o seu, e o mesmo cliente receberia a mesma cobrança duas vezes, furando
o limite diário da RN10. O serviço `agendador` roda com um processo só, e a API
sobe com `AGENDADOR_ATIVO=false`. Há um teste que quebra a suíte se essa
configuração for desfeita (`backend/tests/test_topologia_producao.py`).

---

## Passo 1. Criar o servidor

1. Acesse **https://aws.amazon.com** e crie sua conta.
2. No console, vá em **EC2 → Executar instância**.
3. Escolha:
   - **Nome:** `taemdia`
   - **Sistema:** Ubuntu Server 24.04 LTS
   - **Tipo:** `t3.micro`
   - **Armazenamento:** aumente para **20 GB** (o padrão de 8 GB fica apertado
     com as imagens do Docker)
   - **Par de chaves:** crie um novo e **guarde o arquivo `.pem`**. É ele que
     dá acesso ao servidor. Não dá para baixar de novo depois.
   - **Regras de firewall:** libere as portas **22** (SSH), **80** e **443**.
4. Anote o **IP público** da instância.

> **Cuidado com o IP:** por padrão o IP muda toda vez que a instância é
> reiniciada. Em **Rede e segurança → IPs elásticos**, aloque um IP elástico e
> associe à instância. Enquanto ele estiver associado a uma instância ligada,
> não há cobrança.

## Passo 2. Apontar o domínio (Registro.br)

O domínio é o `taemdia.app.br`, registrado no Registro.br e com os
servidores DNS do próprio Registro.br.

1. No Registro.br, abra o domínio, vá em **DNS** e depois em
   **Configurar zona DNS**.
2. Crie duas entradas do tipo **A**, as duas com o IP elástico da instância:
   uma com o nome vazio (o `taemdia.app.br`) e outra com o nome `www`.
3. Clique em **Salvar alterações**.

Na primeira configuração, o Registro.br leva cerca de 2 horas para ativar a
zona. Confira, no seu computador:

```bash
nslookup taemdia.app.br
```

> Antes do domínio próprio, o endereço era um subdomínio gratuito do DuckDNS,
> `taemdia.duckdns.org`. Ele pode continuar apontando para o mesmo IP enquanto
> durar a troca.

O IP que responder precisa ser o da instância. Se ainda não for, aguarde alguns
minutos.

## Passo 3. Preparar o servidor

Conecte via SSH (no PowerShell do seu computador):

```bash
ssh -i caminho/para/sua-chave.pem ubuntu@taemdia.app.br
```

> Se o Windows recusar a chave por "permissões muito abertas", clique com o
> botão direito no arquivo `.pem` → Propriedades → Segurança → Avançadas →
> Desabilitar herança → remova todos os usuários menos o seu.

Já dentro do servidor, instale o Docker:

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker ubuntu
```

Saia (`exit`) e conecte de novo, para o Docker valer sem `sudo`.

### Memória de troca (obrigatório no t3.micro)

O `t3.micro` tem 1 GB de memória, e **compilar o Angular não cabe nisso**: o
build morre sem explicação clara. Estes comandos criam 2 GB de memória de troca
em disco, que o sistema usa quando a memória real acaba:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Confira (a linha `Swap:` deve mostrar 2,0Gi):

```bash
free -h
```

A troca continua valendo depois de reiniciar, por causa da última linha.

## Passo 4. Baixar o projeto

```bash
git clone https://github.com/pamelabaron/TaEmDia.git
cd TaEmDia
```

## Passo 5. Configurar os segredos

```bash
cp .env.example .env
nano .env
```

Preencha, no mínimo:

```
AMBIENTE=producao
POSTGRES_PASSWORD=<uma senha forte>
DATABASE_URL=postgresql+psycopg://taemdia:<a mesma senha>@db:5432/taemdia
JWT_SECRET=<chave aleatória com 32+ caracteres>
WEBHOOK_TOKEN=<outro segredo aleatório>
FRONTEND_URL=https://taemdia.app.br
GOOGLE_REDIRECT_URI=https://taemdia.app.br/auth/google/callback
GOOGLE_CLIENT_ID=<do Google Cloud>
GOOGLE_CLIENT_SECRET=<do Google Cloud>
ADMIN_EMAILS=p.baron@catolicasc.edu.br
PIX_CHAVE=<sua chave Pix>
PIX_NOME=<nome que aparece no Pix>
```

Para gerar segredos aleatórios:

```bash
openssl rand -hex 32
```

Para salvar no `nano`: `Ctrl+O`, `Enter`, `Ctrl+X`.

> **Importante:** no Google Cloud, adicione o novo endereço
> `https://taemdia.app.br/auth/google/callback` nos *URIs de
> redirecionamento autorizados*, e o endereço `https://taemdia.app.br` nas
> *origens JavaScript autorizadas* (ver `docs/google-oauth-setup.md`).

## Passo 6. Emitir o certificado HTTPS

```bash
sudo apt install -y certbot
sudo certbot certonly --standalone -d taemdia.app.br -d www.taemdia.app.br
mkdir -p docker/nginx/certs
sudo cp /etc/letsencrypt/live/taemdia.app.br/fullchain.pem docker/nginx/certs/
sudo cp /etc/letsencrypt/live/taemdia.app.br/privkey.pem  docker/nginx/certs/
sudo chown $USER docker/nginx/certs/*.pem
```

O certificado vale para o `taemdia.app.br` e para o `www.taemdia.app.br`.

> **No servidor atual, a pasta tem o nome antigo.** O certificado nasceu para o
> `taemdia.duckdns.org` e depois foi ampliado (opção *Expand* do certbot) para
> valer também para o `taemdia.app.br` e o `www.taemdia.app.br`. O certbot
> mantém o nome da primeira pasta, então lá os arquivos ficam em
> `/etc/letsencrypt/live/taemdia.duckdns.org/`. Para conferir os nomes e as
> pastas: `sudo certbot certificates`.

## Passo 7. Subir o sistema

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

A primeira subida demora: o Angular é compilado no servidor, e no `t3.micro`
isso leva de 10 a 20 minutos usando a memória de troca. É normal parecer travado.

As migrations do banco são aplicadas automaticamente.

Acompanhe:

```bash
docker compose -f docker-compose.prod.yml logs -f backend
```

> Se a configuração estiver insegura, o backend **não sobe** e informa o que
> falta corrigir. É a validação descrita em `docs/checklist-seguranca.md`.

## Passo 8. Conferir

```bash
docker compose -f docker-compose.prod.yml ps
```

Devem aparecer, no ar: `db`, `backend`, `agendador`, `frontend` e `nginx`.

- `https://taemdia.app.br/health` deve responder `{"status":"ok"}`.
- Abra `https://taemdia.app.br`. Deve aparecer a página de apresentação.
- Faça login com Google e confira o painel.
- Confirme que o agendador está vivo:

```bash
docker compose -f docker-compose.prod.yml logs agendador | tail -5
```

Deve aparecer "Agendador em processo dedicado".

## Passo 9. WhatsApp (opcional)

```bash
docker compose -f docker-compose.prod.yml --profile whatsapp up -d
```

Depois vá em **Configurações** e escaneie o QR Code
(detalhes em `docs/whatsapp-conectar.md`).

> Use um **chip secundário**, nunca seu número pessoal: a Evolution API
> automatiza o WhatsApp por fora da API oficial, e existe risco de bloqueio.

---

## Manutenção

**Atualizar o sistema após novas mudanças:**
```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml restart nginx
```

> **O terceiro comando não é opcional.** O `up -d --build` recria o site e a
> API, e os containers novos ganham endereços internos novos. O Nginx guardou
> os antigos quando subiu e continua procurando por eles, então o site responde
> **502 Bad Gateway** até ele ser reiniciado. Já aconteceu uma vez, e o site
> ficou fora do ar sem nenhum erro aparecer no deploy.

**Renovar o certificado** (a cada 90 dias):
```bash
docker compose -f docker-compose.prod.yml stop nginx
sudo certbot renew
sudo cp /etc/letsencrypt/live/taemdia.duckdns.org/*.pem docker/nginx/certs/
sudo chown $USER docker/nginx/certs/*.pem
docker compose -f docker-compose.prod.yml start nginx
```

> O certificado foi emitido no modo `--standalone`: para renovar, o certbot
> precisa da porta 80 livre. Por isso o Nginx para antes e volta depois. O site
> fica fora do ar por cerca de um minuto.

**Backup do banco:**
```bash
docker compose -f docker-compose.prod.yml exec db \
  pg_dump -U taemdia taemdia > backup-$(date +%F).sql
```

**Ver o que está rodando:**
```bash
docker compose -f docker-compose.prod.yml ps
```

**Espaço em disco** (as imagens do Docker enchem os 20 GB com o tempo):
```bash
df -h
docker system prune -af   # remove imagens antigas não usadas
```

---

## Custos

O `t3.micro` é gratuito nos 12 primeiros meses de uma conta nova (750 horas por
mês, que cobrem o mês inteiro ligado). O domínio `taemdia.app.br` custa cerca de
R$ 40 por ano no Registro.br. Fora da
franquia, a instância fica em torno de US$ 7 a 9 por mês.

Para economizar depois da franquia, é possível manter o servidor ligado apenas
nos dias necessários e parar a instância no console da AWS. Mas note que, com o
servidor desligado, **as cobranças automáticas não são enviadas**, porque o
agendador depende de um servidor ligado.
