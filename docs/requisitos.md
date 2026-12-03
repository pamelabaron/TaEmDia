# Requisitos e casos de uso

Retirados do RFC, que é a fonte de verdade do projeto: [RFC-TaEmDia.pdf](rfc/RFC-TaEmDia.pdf) (versão 2.0, de 02/12/2026). A coluna **Situação** diz como cada requisito está hoje, conforme o capítulo 8 do RFC.

## Requisitos funcionais (RF)

| Código | Descrição | Situação |
|---|---|---|
| RF01 | O sistema deve permitir que o vendedor acesse o sistema exclusivamente via autenticação Google OAuth 2.0, sem necessidade de cadastro manual de senha. | Entregue |
| RF02 | O sistema deve criar automaticamente o perfil do vendedor na primeira autenticação bem-sucedida com o Google. | Entregue |
| RF03 | O sistema deve permitir que o vendedor encerre sua sessão (logout) a qualquer momento. | Entregue |
| RF04 | O sistema deve permitir que o vendedor cadastre um cliente com nome completo, número de WhatsApp, CPF (opcional) e endereço (opcional). | Entregue |
| RF05 | O sistema deve impedir o cadastro de dois clientes com o mesmo número de WhatsApp. | Entregue |
| RF06 | O sistema deve permitir que o vendedor edite os dados de um cliente cadastrado. | Entregue |
| RF07 | O sistema deve exibir o histórico completo de compras e pagamentos de cada cliente. | Entregue |
| RF08 | O sistema deve exibir o saldo devedor atual de cada cliente. | Entregue |
| RF09 | O sistema deve permitir que o vendedor registre uma nova venda informando valor total, número de parcelas e data da primeira parcela. | Entregue |
| RF10 | O sistema deve calcular automaticamente as datas de vencimento de todas as parcelas. | Entregue |
| RF11 | O sistema deve permitir que o vendedor visualize o cronograma de parcelas de uma venda. | Entregue |
| RF12 | O sistema deve permitir que o vendedor registre o pagamento de uma ou mais parcelas manualmente. | Entregue |
| RF13 | O sistema deve atualizar automaticamente o status da parcela para pendente, pago ou atrasado, com base na data atual. | Entregue |
| RF14 | O sistema deve permitir que o vendedor cancele uma venda. | Entregue |
| RF15 | O sistema deve enviar mensagens de cobrança automaticamente via WhatsApp nas datas configuradas pelo vendedor. | Entregue |
| RF16 | O sistema deve permitir que o vendedor configure com quantos dias de antecedência a mensagem de lembrete será enviada antes do vencimento. | Entregue |
| RF17 | O sistema deve permitir que o vendedor ative ou desative o envio automático por cliente individualmente. | Entregue |
| RF18 | O sistema deve registrar no histórico do cliente cada mensagem enviada, com data, hora e conteúdo. | Entregue |
| RF19 | O sistema deve permitir que o vendedor dispare uma cobrança manual a qualquer momento. | Entregue |
| RF20 | O sistema deve disponibilizar templates padrão de mensagem de cobrança (lembrete, vencimento e atraso). | Entregue |
| RF21 | O sistema deve permitir que o vendedor crie e edite templates personalizados de mensagem. | Entregue |
| RF22 | O sistema deve suportar variáveis dinâmicas nos templates: {nome_cliente}, {valor_parcela}, {data_vencimento} e {dias_atraso}. | Entregue |
| RF23 | O sistema deve permitir a visualização prévia da mensagem antes de salvar o template. | Entregue |
| RF24 | O sistema deve permitir que o vendedor filtre cobranças e pagamentos por período, cliente e status. | Entregue com ajuste: filtro por período (hoje, semana, mês); por cliente, pelo perfil |
| RF25 | O sistema deve classificar automaticamente os clientes em categorias de comportamento de pagamento: Bom Pagador, Pagador Regular e Inadimplente. | Entregue |
| RF26 | O sistema deve exibir o ranking de clientes ordenado por classificação. | Entregue |
| RF27 | O sistema deve atualizar o ranking automaticamente sempre que um pagamento for registrado. | Entregue |
| RF28 | O sistema deve alertar o vendedor caso a conexão com o WhatsApp seja interrompida. | Entregue |
| RF29 | O sistema deve permitir que o vendedor habilite ou desabilite o envio de mensagens com opções de resposta para cada cliente individualmente. | Entregue |
| RF30 | O sistema deve enviar mensagens de cobrança com opções de resposta numeradas ao final: “1 - Já paguei”, “2 - Vou pagar hoje”, “3 - Não consigo pagar”. | Entregue |
| RF31 | Ao receber a opção 1 (já paguei), o sistema deve marcar a parcela como 'aguardando confirmação' e notificar o vendedor no painel da aplicação para verificação manual. | Entregue |
| RF32 | Ao receber a opção 2 (vou pagar hoje), o sistema deve avisar o vendedor. Se não houver baixa na parcela, o sistema mantém a cobrança agendada. | Entregue |
| RF33 | Ao receber a opção 3 (não consigo pagar), o sistema deve registrar a negativa, gerar um alerta no painel do vendedor e incluir o cliente na lista de atenção do resumo diário. | Entregue |
| RF34 | O sistema deve ignorar mensagens de texto enviadas pelo devedor ao agente, respondendo com a mensagem: 'Este canal é destinado apenas ao recebimento de cobranças. Para mais informações, entre em contato diretamente com o vendedor.' | Alterado: texto livre é ignorado, sem resposta automática (o número é o da própria vendedora) |
| RF35 | O sistema deve consolidar ao final do dia os seguintes dados: cobranças enviadas, pagamentos confirmados, valor recebido, respostas recebidas por tipo e clientes sem resposta. | Entregue e ampliado: também por e-mail, com o PDF do dia |
| RF36 | O sistema deve enviar o resumo analítico diário como mensagem formatada na conversa do WhatsApp do vendedor com o agente, no horário configurado pelo vendedor. | Entregue e ampliado: também por e-mail, com o PDF do dia |
| RF37 | O sistema deve permitir que o vendedor configure o horário de envio do resumo diário. | Entregue |
| RF38 | O sistema deve permitir que o vendedor habilite ou desabilite o envio do resumo diário. | Entregue |

## Requisitos não funcionais (RNF)

| Código | Descrição |
|---|---|
| RNF01 | O tempo de resposta das operações comuns (cadastro, consulta, atualização de status) deve ser inferior a 500ms em condições normais de uso. |
| RNF02 | O sistema deve processar e disparar as mensagens de cobrança agendadas dentro de uma janela de até 5 minutos do horário configurado. |
| RNF03 | O sistema deve suportar pelo menos 50 usuários simultâneos na versão inicial, com arquitetura preparada para escalabilidade. |
| RNF04 | O sistema deve utilizar autenticação via Google OAuth 2.0. Nenhuma senha de usuário será armazenada pelo sistema; a responsabilidade de autenticação é delegada ao Google. |
| RNF05 | O sistema deve gerenciar sessões autenticadas por meio de tokens JWT (JSON Web Token) com tempo de expiração configurável, emitidos após a validação do token Google. |
| RNF06 | Todas as comunicações entre cliente e servidor devem ser realizadas via HTTPS. |
| RNF07 | O sistema deve garantir isolamento de dados entre usuários: cada vendedor acessa apenas os seus próprios clientes e cobranças. |
| RNF08 | O sistema deve ter disponibilidade mínima de 99% em dias úteis. |
| RNF09 | O sistema deve ser responsivo e funcionar corretamente em dispositivos móveis (smartphones e tablets), além de desktops. |
| RNF10 | A interface deve ser simples e objetiva, projetada para usuários com baixo conhecimento técnico, sem necessidade de treinamento formal. |
| RNF11 | O sistema deve exibir mensagens de erro claras e compreensíveis em linguagem não técnica. |
| RNF12 | As operações mais frequentes (registrar pagamento, ver inadimplentes, disparar cobrança) devem ser acessíveis em no máximo 2 cliques a partir do painel principal. |
| RNF13 | O backend do sistema deve ser desenvolvido em Python, com banco de dados PostgreSQL. |

## Regras de negócio (RN)

Do RFC:

| Código | Descrição |
|---|---|
| RN01 | Apenas usuários autenticados via Google OAuth podem acessar qualquer funcionalidade do sistema |
| RN02 | Cada vendedor só pode visualizar, editar e operar sobre os próprios clientes, vendas e cobranças. |
| RN03 | O número de WhatsApp do cliente é obrigatório e deve ser único por conta de vendedor. Não é permitido cadastrar dois clientes com o mesmo número na mesma conta. |
| RN04 | O valor mínimo de uma venda registrada é de R$ 1,00. Vendas com valor zero não são permitidas. |
| RN05 | O número de parcelas deve ser entre 1 (à vista) e 60 (parcelamento máximo de 5 anos). |
| RN06 | O status de uma parcela é calculado automaticamente pelo sistema: 'Pendente' (antes do vencimento), 'Atrasada' (após o vencimento sem pagamento) e 'Paga' (após confirmação do vendedor). |
| RN07 | O sistema não deve enviar mais de 3 mensagens automáticas de cobrança para o mesmo cliente na mesma data, independentemente do número de parcelas vencidas. |
| RN08 | O envio automático de cobranças deve respeitar o horário comercial: entre 08h00 e 20h00, no horário de Brasília. |
| RN09 | Caso o vendedor desative o envio automático para um cliente específico, nenhuma mensagem automática deve ser enviada para esse cliente, mesmo que existam parcelas em atraso. |
| RN10 | A resposta do devedor deve ser associada à parcela mais recente em aberto daquele cliente. Caso existam múltiplas parcelas em aberto, o sistema associa à parcela de vencimento mais antigo. |
| RN11 | A resposta 'opção 1' (já paguei) não confirma o pagamento automaticamente. Ela gera uma notificação para o vendedor no painel do sistema. Somente o vendedor pode confirmar o pagamento. |
| RN12 | Cada resposta do devedor pode ser processada apenas uma vez por parcela. Se o devedor enviar a mesma opção múltiplas vezes, somente o registro mais recente é considerado. |
| RN13 | O canal de conversa do vendedor com o agente no WhatsApp é exclusivo para recebimento do resumo diário analítico. O vendedor não pode enviar comandos ou ações ao sistema por esse canal; todas as operações são realizadas no aplicativo web. |
| RN14 | O resumo diário só é enviado se houver pelo menos uma atividade registrada no dia. Dias sem atividade não geram envio. |
| RN15 | A classificação 'Bom Pagador' exige: mínimo 90% de parcelas pagas em dia e média de atraso inferior a 3 dias. |
| RN16 | A classificação 'Inadimplente' é atribuída a clientes com mais de 30% de parcelas em atraso nos últimos 12 meses ou com parcela em aberto há mais de 60 dias. |

Regras que entraram depois do RFC (capítulo 8.3), cada uma com especificação própria em `docs/especificacoes/`:

| Código | Descrição |
|---|---|
| RN-A01 | Conta nova começa com 7 dias de teste. |
| RN-A02 | Cada comprovante aprovado soma 30 dias, contados a partir do que for maior entre hoje e a validade atual. |
| RN-A03 | Comprovante recusado não muda a validade da assinatura. |
| RN-A04 | Só pode haver um comprovante em análise por vez. |
| RN-E01 | A conta excluída fica guardada até o maior entre 30 dias depois do pedido e o fim da assinatura. Entrar de novo nesse prazo reativa tudo. |
| RN-E02 | Passado o prazo, a conta e todos os dados dela são apagados. |
| RN-E03 | Os dias de teste valem uma vez por e-mail. O sistema guarda só um código (hash) do e-mail, nunca o e-mail. |
| RN-E04 | Conta excluída não cobra ninguém, e a sessão aberta é encerrada na hora. |
| RN-R03 | O resumo diário pode ir para um número de WhatsApp diferente do que faz as cobranças. |

## Casos de uso

### UC01. Criar conta e configurar o sistema


**Ator principal:**
Vendedor

**Pré-condição:**
O vendedor ainda não possui cadastro no sistema.

**Fluxo principal:**
1. O vendedor acessa a página inicial do sistema.
2. Clica em 'Entrar com Google'.
3. O sistema redireciona para o fluxo de autenticação OAuth 2.0 do Google.
4. O vendedor autoriza o acesso com sua conta Google e é redirecionado de volta ao sistema.
5. O sistema cria ou recupera a conta vinculada ao e-mail Google e redireciona para o painel principal.
6. Na primeira utilização, o vendedor é guiado para conectar seu número de WhatsApp.

**Pós-condição:**
O vendedor tem acesso ao sistema autenticado via conta Google.

### UC02. Cadastrar cliente


**Ator principal:**
Vendedor

**Pré-condição:**
O vendedor está autenticado no sistema.

**Fluxo principal:**
1. O vendedor acessa o módulo de clientes.
2. Clica em 'Novo Cliente'.
3. Preenche nome, número do WhatsApp, CPF (opcional) e endereço (opcional).
4. O sistema salva o cadastro e exibe o perfil do cliente.

**Fluxo alternativo:**
Se o número de WhatsApp já estiver cadastrado, o sistema exibe alerta e impede duplicação.

### UC03. Registrar venda parcelada


**Ator principal:**
Vendedor

**Pré-condição:**
O cliente já está cadastrado no sistema.

**Fluxo principal:**
1. O vendedor acessa o perfil do cliente.
2. Clica em 'Nova Venda'.
3. Informa o valor total, a quantidade de parcelas e a data da primeira parcela.
4. O sistema calcula automaticamente os vencimentos de cada parcela.
5. O sistema registra a venda e exibe o cronograma de pagamentos.

**Pós-condição:**
As parcelas ficam agendadas e o sistema começa a monitorar os vencimentos.

### UC04. Enviar cobrança automática via WhatsApp


**Ator principal:**
Sistema (automatizado) / Vendedor (manual)

**Pré-condição:**
Existe uma parcela com vencimento próximo ou em atraso.

**Fluxo principal (automático):**
1. Na data configurada, o sistema identifica as parcelas a vencer.
2. Gera a mensagem com base no template configurado pelo vendedor.
3. Envia a mensagem via WhatsApp.
4. Registra o envio no histórico do cliente com data e hora.

**Fluxo alternativo (manual):**
O vendedor pode acionar o envio manualmente a partir do perfil do cliente ou da lista de inadimplentes.

### UC05. Confirmar pagamento


**Ator principal:**
Vendedor

**Fluxo principal:**
1. O vendedor acessa o perfil do cliente ou o painel de cobranças.
2. Localiza a parcela paga.
3. Clica em 'Marcar como pago'.
4. O sistema atualiza o status da parcela, registra a data de pagamento e recalcula o saldo devedor.

**Pós-condição:**
O ranking de pagadores é atualizado automaticamente com base no comportamento de pagamento.

### UC06. Visualizar painel financeiro e relatórios


**Ator principal:**
Vendedor

**Fluxo principal:**
1. O vendedor acessa o painel principal.
2. Visualiza indicadores: total a receber, total recebido no mês, clientes inadimplentes, parcelas vencidas.
3. Acessa a seção de relatórios para filtrar por período, cliente ou status.
4. Pode exportar relatório em PDF.

### UC07. Visualizar ranking de pagadores


**Ator principal:**
Vendedor

**Fluxo principal:**
1. O vendedor acessa o módulo de ranking.
2. O sistema exibe os clientes classificados por comportamento de pagamento.
3. O vendedor pode filtrar por período ou segmento.

### UC08. Configurar templates de mensagens de cobrança


**Ator principal:**
Vendedor

**Fluxo principal:**
1. O vendedor acessa as configurações do sistema.
2. Acessa a seção de templates de mensagens.
3. Cria ou edita templates utilizando variáveis dinâmicas.
4. Define quando a mensagem deve ser enviada.
5. Salva as configurações.

**Observação:**
O sistema oferece templates padrão pré-configurados para facilitar o início de uso. O vendedor pode personalizá-los.

### UC09. Interagir com devedor via opções de resposta no WhatsApp


**Ator principal:**
Agente (automático)

**Ator secundário:**
Devedor (cliente)

**Pré-condição:**
Existe uma mensagem de cobrança configurada com interação habilitada e o sistema está conectado ao WhatsApp.

**Fluxo principal:**
1. O agente envia a mensagem de cobrança ao devedor com opções numeradas ao final.
2. O devedor recebe a mensagem e responde com o número correspondente à sua situação.
3. O agente monitora a conversa e detecta a resposta do devedor.
4. O sistema registra a resposta vinculada à parcela e ao cliente.
5. O agente executa a ação correspondente conforme a opção escolhida (ver fluxos alternativos).

**Fluxo alternativo A Opção 1 (já paguei):**
O sistema marca a parcela como 'aguardando confirmação' e notifica o vendedor para verificar e confirmar o pagamento manualmente no app.

**Fluxo alternativo B Opção 2 (vou pagar hoje):**
O sistema registra a intenção de pagamento e agenda um novo lembrete automático para o final do dia caso o pagamento não seja confirmado.

**Fluxo alternativo C Opção 3 (não consigo pagar):**
O sistema registra a negativa, gera um alerta para o vendedor no painel da aplicação e inclui o cliente na lista de atenção do resumo diário.

**Fluxo alternativo D Sem resposta:**
Se nenhuma resposta for recebida dentro do prazo configurado, o sistema mantém o status da parcela e inclui o cliente na lista de não respondentes do resumo diário.

**Restrição:**
O devedor não pode iniciar uma conversa com o agente. O canal de comunicação é unidirecional para envio de cobranças e recebimento das opções de resposta pré-definidas. Mensagens fora do padrão, exemplo texto livre, são ignoradas pelo sistema.

**Pós-condição:**
A resposta está registrada no histórico do cliente e o vendedor é notificado conforme o tipo de resposta recebida.

### UC10. Receber resumo analítico diário via WhatsApp


**Ator principal:**
Agente (automático)

**Ator secundário:**
Vendedor

**Pré-condição:**
O sistema está conectado ao WhatsApp e existe pelo menos uma atividade registrada no dia como cobrança enviada, pagamento confirmado ou resposta recebida.

**Fluxo principal:**
1. No horário configurado pelo vendedor, o agente consolida todos os eventos do dia.
2. O agente gera o resumo com as seguintes unificadas do dia.
3. O agente envia o resumo como mensagem formatada na conversa do WhatsApp do vendedor com o agente.
4. O vendedor recebe e lê o resumo diretamente no WhatsApp, sem precisar abrir o sistema.

**Restrição:**
A conversa do vendedor com o agente no WhatsApp é somente para recebimento de informativos. O vendedor não envia mensagens ao agente por esse canal, todas as ações (confirmar pagamento, editar clientes, configurar cobranças) são realizadas dentro do aplicativo web.

**Pós-condição:**
O vendedor tem visibilidade imediata da situação financeira do dia sem precisar acessar o sistema.

## Fluxos de negócio completos

O playbook pede ao menos três. O sistema tem cinco, de ponta a ponta:

1. **Venda parcelada:** cadastrar o cliente, registrar a venda e ver as parcelas calculadas (UC02, UC03).
2. **Cobrança e resposta:** a cobrança sai pelo WhatsApp, o cliente responde 1, 2 ou 3 e a parcela muda de situação (UC04, UC09).
3. **Pagamento e acompanhamento:** a vendedora confirma o pagamento, e o saldo, o painel e o ranking se atualizam (UC05, UC06, UC07).
4. **Resumo do dia:** o sistema consolida o dia e manda pelo WhatsApp ou por e-mail, com PDF (UC10).
5. **Assinatura:** teste de 7 dias, pagamento por Pix com envio do comprovante e conferência pela administração (capítulo 8.2 do RFC).
