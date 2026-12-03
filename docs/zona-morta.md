# Zona morta

Erros que **já foram cometidos neste projeto**. Cada linha custou tempo real.
Vale consultar antes de mexer na área correspondente.

## Ambiente (Windows + Docker + terminal)

| Armadilha | O que fazer |
|---|---|
| Heredoc grande no Bash quebra com aspas e acentos (`unexpected EOF`) | Gravar o conteúdo num arquivo e rodar a partir dele |
| `perl -pi -e` com `\n` na substituição insere **quebra de linha real** e corrompe o arquivo | Usar `sed`/`awk`, ou reescrever o arquivo inteiro |
| `docker run -w /app` no Git Bash vira `C:/Program Files/Git/app` | Prefixar `MSYS_NO_PATHCONV=1` |
| Terminal mostra `OlÃ¡` e quadradinho no lugar de emoji | É só exibição do console. **Não "consertar" o dado**. Conferir no navegador |
| `getComputedStyle` durante uma transição devolve o **valor inicial**, não o final | Medir a posição real com `getBoundingClientRect()` |
| Varrer `querySelectorAll('*')` atrás de quem passa da borda **não enxerga pseudo-elementos** (`::before`/`::after`). A varredura voltou vazia com a página rolando 279px para o lado | Comparar `scrollWidth` com `clientWidth`; para achar o culpado, desligar o suspeito com um `<style>` injetado e medir de novo |
| `docker compose restart frontend` pode deixar o `ng serve` morto | Usar `up -d --force-recreate frontend` e aguardar uns 45s |
| O `.env` da máquina com a chave real do WhatsApp era herdado pelos testes: a suíte podia mandar mensagem de verdade | O `conftest.py` zera `EVOLUTION_API_KEY`. Teste nunca fala com o WhatsApp real |

## Angular e Material

| Armadilha | O que fazer |
|---|---|
| `as` em `@else if` **não compila** (`NG5002`). Quebrou o build três vezes | O alias só vale no `@if` principal: usar `@else { @if (x; as y) { … } }` |
| O tema `azure-blue` **não existe** no Material 17 (só do 18 em diante) | Conferir `node_modules/@angular/material/prebuilt-themes/` antes de escolher |
| Rota nova acessada direto cai no `/painel` | Esperar o `ng serve` recompilar; o curinga `**` engole rota que ainda não existe |
| Tema próprio e páginas maiores estouram o limite de tamanho do build | Ajustar `budgets` no `angular.json`. Não é erro de código |
| Crase dentro de comentário nos `styles` inline do componente (que já estão entre crases) **fecha a string** e quebra o build (`TS2304: Cannot find name`) | Nos estilos inline, citar código entre aspas, nunca entre crases |
| Luz ou brilho que sangra para fora do container (`inset` negativo) alarga o documento e a página rola para os lados | Recortar na raiz da página com `overflow-x: clip`. **Não usar `hidden`**: ele cria área de rolagem própria e o cabeçalho `sticky` para de grudar |
| Valor calculado (`computed`) que lê um campo comum não recalcula quando o campo muda. A busca de clientes não filtrava nada | O que entra num `computed` precisa ser `signal` |
| Constante declarada entre o `@Component` e a classe quebra a compilação | Declarar antes do decorador |
| `color: var(--perigo)` num botão do Material não pega: o "Excluir" e o "Excluir minha conta" saíram brancos. O Material pinta texto e borda por variáveis próprias | Usar `--mdc-text-button-label-text-color` (mat-button) ou `--mdc-outlined-button-label-text-color` e `--mdc-outlined-button-outline-color` (mat-stroked-button), e medir a cor com `getComputedStyle` |
| Depois de rodar a suíte do frontend, o `ng serve` ficou servindo dependências pela metade: a tela não montava e o console só mostrava 404 | `docker compose up -d --force-recreate frontend` e esperar o "Local:" no log antes de conferir |

Vale usar a favor: **estilos globais no `styles.scss` alcançam classes de
componente**. Foi assim que os alvos de toque de todas as telas foram
corrigidos de um lugar só.

## Tema escuro

| Armadilha | O que fazer |
|---|---|
| Trocar o tema sem trocar `define-light-theme` por `define-dark-theme` deixa menu, campo e diálogo com texto escuro sobre fundo escuro | A troca é no `styles.scss`, junto da paleta |
| Cor de estado clara com texto branco em cima. As quatro etiquetas do ranking ficaram abaixo de 2,6 de contraste | No escuro, superfície de estado leva texto escuro |
| Branco sobre o tom 400 da paleta dá 3,44, abaixo do mínimo de 4,5 | A cor principal do Material precisa ser 500 ou mais escura para aguentar texto branco |
| Trio de cor solto (`--tom-rgb: 168, 227, 74`) escapa de qualquer busca por `rgb(` | Procurar também por `-rgb:` ao trocar paleta |
| `var(--verde-300)` não existia entre os apelidos e virou valor vazio, sem erro de compilação | Ao criar apelidos, cobrir **todos** os tons em uso |
| Realce do mouse com o tom 50 da paleta, que no escuro é quase branco: o nome do cliente sumia | Realce usa `--superficie-2`, um degrau acima do cartão |

Conferência: `tema-escuro.spec.ts` monta cada tela e **mede** o contraste de
todo texto. Foi ele que achou os problemas acima. Olhar não acha.

## Cobertura e testes do frontend

| Armadilha | O que fazer |
|---|---|
| Encolher um contêiner no teste **não aciona `@media`**: a regra responde à largura da janela, não do elemento. Um teste de 320px acusou o Painel estourando, mas ele estava no arranjo de 4 colunas porque a janela do karma é larga | Responsividade se mede no navegador com a tela emulada. No karma dá para medir contraste, estados e hierarquia, não arranjo que depende de `@media` |
| `karma.conf.js` criado na raiz do frontend é **ignorado**. O `ChromeHeadlessCI` "não existe" e nada roda | Declarar `"karmaConfig": "karma.conf.js"` em `architect.test.options` no `angular.json` |
| A cobertura do Karma só conta arquivo que **algum teste importa**. A primeira medição deu 72%, mas o total eram 9 arquivos de 35 | `src/app/cobertura.spec.ts` importa todos. `test_cobertura_frontend.py` confere que a lista continua completa |
| `npm ci` num container que compartilha `node_modules` com o `ng serve` apaga as dependências do site em desenvolvimento | Instalar só se faltar: `[ -d node_modules/@angular/cli ] || npm install` |
| `TestBed.createComponent()` **não dispara o `ngOnInit`** | Chamar `fixture.detectChanges()` antes de esperar a chamada HTTP |
| Canalizar a saída para o `tail` faz `$?` devolver o estado do `tail`, não o do comando. Pareceu que o CI passava com 10 testes falhando | Redirecionar para arquivo e ler `$?`, ou usar `PIPESTATUS` |

## Deploy e servidor

| Armadilha | O que fazer |
|---|---|
| O Systems Manager roda o script com `/bin/sh`, que no Ubuntu é o **dash**, não o bash. `set -euo pipefail` morre na primeira linha com "Illegal option" | Usar `set -eu` no script que vai para o servidor, e conferir com `sh -n` antes |
| `up -d --build` recria os containers, que ganham endereço interno novo, e o Nginx continua procurando no antigo. O site responde **502** | O `restart nginx` faz parte do deploy, não é passo opcional |
| Arquivo montado pelo Docker para dentro de `/app` (que é a pasta `backend/`) cria um **arquivo vazio** no disco, e alguns foram commitados. O CI ficou vermelho 5 envios seguidos lendo um `docker-compose.prod.yml` de 0 byte | Os restos estão no `.gitignore`. A busca dos testes ignora arquivo vazio (`backend/tests/caminhos.py`) |
| A imagem `atendai/evolution-api` saiu do Docker Hub, e a versão 2 exige banco de dados. O serviço do WhatsApp nunca tinha subido, então ninguém viu | Imagem `evoapicloud/evolution-api`, com banco próprio no mesmo PostgreSQL. `test_whatsapp_compose.py` trava as duas decisões |
| Limite de envio do Nginx igual ao tamanho máximo do arquivo: o comprovante de 4,99 MB era recusado, porque o envio leva também os outros campos | O limite do Nginx tem folga (6m para um arquivo de 5 MB) |

## Backend e testes

| Armadilha | O que fazer |
|---|---|
| Chave estrangeira `NOT NULL` numa coluna que às vezes não tem dono (o resumo diário não pertence a um cliente) | Deixar `nullable` e usar **OUTER JOIN**. Com `JOIN` normal a linha some da listagem |
| `TestClient.get()` não aceita `json=` | Só `post`/`patch`/`put` aceitam |
| Substring traiçoeira: a URL `connectionState` **contém** `connect` | Comparar o caminho completo (`/instance/connect/`) |
| Texto de exemplo longo passa em validação de tamanho (`gere_uma_chave...` tem 40 caracteres) | Validar contra uma **lista de valores de exemplo**, não só pelo comprimento |
| Coluna nova + migração aplicada e **16 testes quebram** com `UndefinedColumn`. O banco de testes é outro (`taemdia_test`) e nasce de `Base.metadata.create_all`, que cria tabela que falta mas **não acrescenta coluna em tabela que já existe** | Apagar o banco de testes e deixar o conftest recriar: `docker compose exec db psql -U taemdia -d postgres -c "DROP DATABASE IF EXISTS taemdia_test;"` |
| Campo novo é aceito pela API, some, e a tela mostra vazio sem erro nenhum | O service monta o objeto **campo a campo** (não com `**model_dump()`), de propósito. Campo novo no schema precisa ser acrescentado lá também |
| `model_dump(exclude_unset=True)` inclui o campo enviado como `null`. Gravar isso numa coluna obrigatória derrubava a API com erro 500 (clientes, configurações e mensagens) | Ao aplicar uma edição, pular o `None` nos campos que o banco não aceita vazios |
| O teste de limite diário passava **por acaso**: o cenário tinha 3 parcelas, a primeira varredura gastava as 3 mensagens, e a repetição da mesma cobrança a cada hora ficou escondida. Um cliente com 1 parcela recebia 3 cobranças iguais por dia | Teste de limite prova o teto, não a ausência de repetição. Escrever o cenário mínimo (uma parcela) e rodar o dia inteiro de varreduras |
| `date.today()` devolve o dia do container (UTC). Entre 21h e meia-noite a parcela de hoje virava atrasada e o pagamento era gravado com a data de amanhã. Um teste também falhava só nesse horário | `hoje_brasilia()` em todo lugar. `test_dia_de_hoje_no_sistema.py` vigia o código inteiro |
| As respostas do resumo eram buscadas pelo dia em **UTC** (`datetime.combine(dia, time.min)`), enquanto as cobranças já usavam o de Brasília. A resposta das 21h à meia-noite sumia do resumo da noite, e o CI que rodou às 21h24 ficou vermelho e **travou o deploy** | Consulta por dia em coluna gravada em UTC usa sempre `janela_utc_do_dia(dia)`. Os testes em `test_dia_de_brasilia.py` fixam o horário, então pegam o erro a qualquer hora |
| `hoje.replace(year=...)` estoura no dia 29 de fevereiro | Tratar o ano não bissexto (cai para o dia 28) |
| `/health` respondia "ok" sem olhar o banco: com o PostgreSQL parado, o monitor ficaria verde | O `/health` faz `SELECT 1` e responde 503; o monitor confere `"banco":"ok"` no corpo, não só o código 200 |
| O Sonar analisava `frontend/src` mas só recebia a cobertura do backend, porque rodava dentro do job do backend. Toda linha de tela contava como sem teste, a cobertura do código novo caiu para 70% e o PR ficou vermelho com os 288 testes do frontend passando | A análise roda num job próprio, depois dos dois (`needs`), com os dois relatórios baixados e os caminhos do lcov acertados para `frontend/src/`. `test_analise_estatica.py` trava isso |
| Teste de guarda que lê YAML **como texto** tropeça em comentário (um comentário entre `schedule:` e `cron:`, outro citando "o curl" sem `-f`) | Ler com `yaml.safe_load`. Atenção: no YAML 1.1 a chave `on` vira o booleano `True` |
| Opção gravada pela tela que nenhuma regra lia: a chave de ligar e desligar cada mensagem não mudava nada | Para cada campo que a tela grava, existir um teste que mostre o efeito dele |

## Sinais de alerta

Estes são os erros que mais custaram, porque passaram por "pronto":

- **Troca do `import` sem trocar o uso.** A proteção das rotas ficou inativa e
  quase foi declarada concluída. Depois de refatorar, rodar o caso que deveria
  falhar e ver falhar.
- **"Responsivo" sem medir.** A auditoria seguinte achou 28 alvos de toque
  abaixo do mínimo. Medir é barato; supor é caro.
- **Dois estados diferentes com a mesma cor** ("Paga" e "Pendente", ambos
  verdes). Ao mexer em cor, comparar os estados lado a lado.

| Pensamento | Realidade |
|---|---|
| "É uma mudança pequena, não precisa testar" | As três falhas acima vieram de mudanças pequenas |
| "O código compila, então está certo" | Compilar não é funcionar. A proteção inativa compilava |
| "Já testei uma tela, as outras seguem o padrão" | Não seguem. Medir cada uma |
| "A captura de tela parece estranha, deve ser bug" | Conferir por medição antes de corrigir o que não está quebrado |
