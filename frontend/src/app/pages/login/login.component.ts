import { AfterViewInit, Component, OnDestroy, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { CarrosselComponent } from './carrossel.component';

interface Recurso { titulo: string; texto: string; icone: string; largo?: 'mensagem' | 'resumo'; }
interface Passo { numero: string; titulo: string; texto: string; }

const RECURSOS: Recurso[] = [
  {
    titulo: 'Mensagens personalizadas', icone: 'edit_note', largo: 'mensagem',
    texto: 'Textos definidos pelo vendedor, com nome, valor e data preenchidos automaticamente.',
  },
  {
    titulo: 'Carteira de clientes organizada', icone: 'groups',
    texto: 'Histórico de compras, pagamentos realizados e saldo devedor de cada cliente.',
  },
  {
    titulo: 'Cobrança automatizada', icone: 'schedule_send',
    texto: 'Lembrete antes do vencimento, aviso no dia e cobrança em caso de atraso, conforme a configuração do vendedor.',
  },
  {
    titulo: 'Indicadores financeiros', icone: 'insights',
    texto: 'Valores a receber, montante recebido no mês e clientes em atraso.',
  },
  {
    titulo: 'Ranking de pagadores', icone: 'emoji_events',
    texto: 'Classificação dos clientes conforme o comportamento de pagamento.',
  },
  {
    titulo: 'Resumo diário', icone: 'summarize', largo: 'resumo',
    texto: 'Ao final do dia, por WhatsApp ou e-mail, o consolidado das cobranças, dos pagamentos e das respostas.',
  },
];

const PASSOS: Passo[] = [
  { numero: '1', titulo: 'Cadastro do cliente', texto: 'Nome e número de WhatsApp são suficientes para iniciar.' },
  { numero: '2', titulo: 'Registro da venda', texto: 'Valor e forma de pagamento, à vista ou parcelada, com os vencimentos calculados automaticamente.' },
  { numero: '3', titulo: 'Cobrança automática', texto: 'No vencimento, a mensagem é enviada ao cliente pelo WhatsApp.' },
  { numero: '4', titulo: 'Confirmação do pagamento', texto: 'Com o pagamento recebido, o vendedor registra a baixa com um clique.' },
];

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, RouterLink, CarrosselComponent],
  template: `
    <div class="pagina" (pointermove)="acenderVidro($event)">

      <header class="topo">
        <span class="marca"><mat-icon>task_alt</mat-icon> TáEmDia</span>
      </header>

      <section class="capa">
        <!-- As luzes que se deslocam atrás da capa. Puramente decorativas,
             por isso escondidas de leitor de tela. Ficam no documento, e não
             num pseudo-elemento, porque cada uma precisa de um movimento
             próprio: três camadas num elemento só só poderiam se mover
             juntas, e movimento igual lê como um bloco deslizando. -->
        <div class="luzes" aria-hidden="true">
          <span class="luz luz-a"></span>
          <span class="luz luz-b"></span>
          <span class="luz luz-c"></span>
        </div>
        <div class="grade" aria-hidden="true"></div>

        <div class="capa-texto">
          <h1>Você vende.<br><span class="destaque">A gente cobra.</span></h1>
          <p class="subtitulo">
            O TáEmDia envia automaticamente aos clientes, pelo WhatsApp, a cobrança
            de cada venda no vencimento e informa ao vendedor quais pagamentos
            foram realizados.
          </p>
          <button mat-flat-button color="primary" class="btn-grande" (click)="entrar()">
            <mat-icon>login</mat-icon> Continuar com Google
          </button>
          <!-- RN-A01: conta nova começa com 7 dias de teste, e o cadastro é só
               o login do Google, sem cartão. -->
          <p class="teste-gratis"><mat-icon>verified</mat-icon> Teste grátis por 7 dias. Sem cartão de crédito.</p>
        </div>

        <!-- O único momento encenado da página. A conversa acontece sozinha
             ao abrir: a cobrança chega, o cliente responde, a etiqueta muda.
             É a promessa do produto representada, não enfeite.

             Cada peça entra com um atraso próprio, imitando o ritmo de uma
             conversa de verdade. A resposta do cliente demora mais que a
             cobrança, porque gente demora. -->
        <div class="capa-visual" aria-hidden="true">
          <div class="halo"></div>
          <div class="celular">
            <div class="celular-topo"><span class="bolinha"></span> Cliente</div>
            <div class="balao recebido entra" style="--atraso: 0.5s">
              Olá, Cliente! Tudo bem? Só para lembrar que a sua parcela de
              <strong>R$ 100,00</strong> vence dia <strong>10/09</strong>.
              <div class="opcoes">1 - Já paguei<br>2 - Vou pagar hoje<br>3 - Não consigo pagar</div>
            </div>
            <div class="digitando entra" style="--atraso: 1.6s">
              <span></span><span></span><span></span>
            </div>
            <div class="balao enviado entra" style="--atraso: 2.9s">1</div>
            <div class="etiqueta-status entra" style="--atraso: 3.5s">
              <mat-icon>schedule</mat-icon> Aguardando sua confirmação
            </div>
          </div>

          <!-- O fim da cena: o vendedor confirma, e aparece o que o sistema
               fez pelo dia dele. Chegam depois da conversa, em sequência. -->
          <div class="aviso aviso-pago" style="--atraso: 4.3s">
            <span class="aviso-icone ok"><mat-icon>check</mat-icon></span>
            <span><strong>Pagamento confirmado</strong><small>R$ 100,00 · parcela 2 de 5</small></span>
          </div>
          <div class="aviso aviso-envio" style="--atraso: 4.8s">
            <span class="aviso-icone"><mat-icon>send</mat-icon></span>
            <span><strong>12 cobranças enviadas</strong><small>hoje, em horário comercial</small></span>
          </div>
          <div class="aviso aviso-total" style="--atraso: 5.3s">
            <span class="aviso-icone"><mat-icon>trending_up</mat-icon></span>
            <span><strong>R$ 1.240,00</strong><small>recebidos hoje</small></span>
          </div>
        </div>
      </section>

      <!-- Logo abaixo da capa: os quatro recursos, um de cada vez. -->
      <app-carrossel />

      <section class="faixa problema com-grao">
        <h2>A cobrança manual no dia a dia</h2>
        <p class="secao-texto">
          Uma pesquisa com microempreendedores identificou as principais dificuldades da cobrança manual.
        </p>
        <dl class="numeros">
          <div class="numero">
            <dt>83,3%</dt>
            <dd>realizam a cobrança manualmente pelo WhatsApp</dd>
          </div>
          <div class="numero">
            <dt>50%</dt>
            <dd>têm dificuldade de cobrar sem parecer insistentes</dd>
          </div>
          <div class="numero">
            <dt>83,3%</dt>
            <dd>utilizariam um sistema como o TáEmDia</dd>
          </div>
        </dl>
      </section>

      <section class="faixa">
        <h2>Como funciona</h2>
        <p class="secao-texto">O vendedor registra a venda e confirma o pagamento, e o sistema conduz a cobrança.</p>
        <div class="passos">
          @for (p of passos; track p.numero) {
            <div class="passo vidro">
              <span class="passo-numero">{{ p.numero }}</span>
              <h3>{{ p.titulo }}</h3>
              <p>{{ p.texto }}</p>
            </div>
          }
        </div>
      </section>

      <section class="faixa claro">
        <h2>Recursos do sistema</h2>
        <p class="secao-texto">Clientes, vendas e pagamentos centralizados em um único sistema.</p>
        <ul class="recursos">
          @for (r of recursos; track r.titulo) {
            <li class="recurso vidro" [class.largo]="r.largo">
              <span class="icone-luz" aria-hidden="true"><mat-icon>{{ r.icone }}</mat-icon></span>
              <h3>{{ r.titulo }}</h3>
              <p>{{ r.texto }}</p>
              @if (r.largo === 'mensagem') {
                <!-- As variáveis são as mesmas da tela de mensagens. -->
                <div class="amostra" aria-hidden="true">
                  Olá, <span class="var">{{ variaveis[0] }}</span>! A parcela de
                  <span class="var">{{ variaveis[1] }}</span> vence em
                  <span class="var">{{ variaveis[2] }}</span>.
                </div>
              }
              @if (r.largo === 'resumo') {
                <div class="pastilhas" aria-hidden="true">
                  <span><mat-icon>send</mat-icon> 12 cobranças</span>
                  <span><mat-icon>payments</mat-icon> 5 pagamentos</span>
                  <span><mat-icon>forum</mat-icon> 3 respostas</span>
                </div>
              }
            </li>
          }
        </ul>
      </section>

      <section class="faixa">
        <h2>Cobrança responsável</h2>
        <p class="secao-texto">A cobrança automática segue regras que preservam a relação com o cliente.</p>
        <div class="garantias">
          <div class="garantia vidro">
            <span class="icone-luz" aria-hidden="true"><mat-icon>schedule</mat-icon></span>
            <div>
              <h3>Horário e frequência controlados</h3>
              <p>As mensagens são enviadas apenas em horário comercial, com limite de três por dia para cada cliente.</p>
            </div>
          </div>
          <div class="garantia vidro">
            <span class="icone-luz" aria-hidden="true"><mat-icon>fact_check</mat-icon></span>
            <div>
              <h3>Confirmação pelo vendedor</h3>
              <p>Quando o cliente informa que já pagou, a parcela aguarda a conferência do vendedor antes da baixa.</p>
            </div>
          </div>
          <div class="garantia vidro">
            <span class="icone-luz" aria-hidden="true"><mat-icon>lock</mat-icon></span>
            <div>
              <h3>Privacidade dos dados</h3>
              <p>Cada carteira é acessível apenas ao próprio vendedor, com os dados protegidos.</p>
            </div>
          </div>
        </div>
      </section>

      <section class="chamada">
        <div class="chamada-painel">
          <div class="chamada-halo" aria-hidden="true"></div>
          <div class="chamada-grade" aria-hidden="true"></div>
          <h2>Comece a organizar sua carteira de clientes</h2>
          <p>O acesso é feito com a conta Google, sem necessidade de cadastrar senha.</p>
          <button mat-flat-button class="btn-grande botao-claro" (click)="entrar()">
            <mat-icon>login</mat-icon> Continuar com Google
          </button>
          <p class="teste-gratis"><mat-icon>verified</mat-icon> Teste grátis por 7 dias. Sem cartão de crédito.</p>
        </div>
      </section>

      <footer class="rodape">
        <span><strong>TáEmDia</strong> · Gestão de carteira de clientes e cobranças automáticas via WhatsApp</span>
        <nav class="rodape-links">
          <a routerLink="/privacidade">Privacidade</a>
          <a routerLink="/termos">Termos de uso</a>
        </nav>
        <span class="rodape-fraco">© {{ ano }} TáEmDia</span>
      </footer>
    </div>
  `,
  styles: [`
    /* A aurora da capa sangra para fora do container de propósito, e sem um
       recorte aqui ela alargava o documento: a página rolava para os lados.
       O recorte é "clip", não "hidden": "hidden" transformaria este elemento
       numa área de rolagem própria e o cabeçalho fixo (.topo, sticky) deixaria
       de grudar no topo. */
    .pagina { background: var(--superficie); overflow-x: clip; }
    /* Sem recuo nas laterais. A regra global de ".pagina" dá 16px de margem,
       que nas telas internas separa o conteúdo da borda; aqui ela deixava uma
       tira em volta do cabeçalho e das faixas, que têm fundo próprio e devem
       ir de uma borda à outra. Cada seção já cuida do próprio respiro interno.
       Só fica o recuo que o aparelho exige: o do entalhe da câmera com o
       celular deitado e o da barra inferior. Em tela comum esses valores são
       zero. */
    .pagina {
      padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
    }

    /* Navegador sem "overflow: clip" (Safari anterior ao 16): a aurora não
       sangra para os lados, para não haver o que recortar. */
    @supports not (overflow: clip) {
      .capa::before { left: 0; right: 0; }
    }
    h1, h2, h3 { color: var(--texto); }

    /* topo fixo */
    .topo {
      position: sticky; top: 0; z-index: 10;
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 28px;
      background: rgba(20, 15, 26, 0.86);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--borda);
    }
    .marca {
      display: flex; align-items: center; gap: 8px;
      font-weight: 600; font-size: 1.15rem; color: var(--lilas-300);
    }

    /* apresentação */
    .capa {
      position: relative;
      display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 48px; align-items: center;
      /* Sem altura mínima de tela cheia: em monitor alto ela abria um vão
         enorme entre o topo e o título. O carrossel vem logo depois. */
      padding: 48px 28px 64px; max-width: 1220px; margin: 0 auto;
    }
    /* Aurora atrás da capa, agora em movimento.
       Sangra para fora do container de propósito: luz contida numa caixa
       parece adesivo.

       Cada luz é um círculo desfocado que se desloca no seu próprio ritmo,
       com duração e atraso diferentes dos vizinhos. Durações que não são
       múltiplas entre si é o que impede o conjunto de voltar ao mesmo arranjo
       e virar um laço visível: as três só se repetiriam juntas depois de
       muitos minutos.

       O movimento é lento de propósito, na casa dos 20 segundos. Luz de fundo
       que se percebe mexendo disputa com o texto; o que se quer é a sensação
       de que a tela respira. */
    /* O seletor é .capa > .luzes, e não só .luzes, de propósito. A regra
       ".capa > *" mais abaixo põe position: relative em todo filho direto,
       tem a mesma especificidade e vem depois: com o seletor curto, ela
       vencia, as luzes voltavam para o fluxo e ocupavam uma coluna da grade,
       empurrando o texto da capa para o lado. */
    .capa > .luzes {
      position: absolute; inset: -10% -30% -20% -30%;
      pointer-events: none; z-index: 0;
      overflow: hidden;
      /* A camada passa do fim da capa e entra no carrossel. Sem o esfumado,
         o corte do overflow aparecia como uma linha reta atrás do texto. */
      -webkit-mask-image: linear-gradient(to bottom, #000 62%, transparent);
      mask-image: linear-gradient(to bottom, #000 62%, transparent);
    }
    .luz {
      position: absolute; display: block;
      border-radius: 50%;
      /* O desfoque é o que transforma o círculo em luz. Sem ele, é uma bola
         roxa no fundo da página. */
      filter: blur(70px);
      /* Avisa o navegador para preparar a camada antes de o movimento
         começar, em vez de recalcular a cada quadro. */
      will-change: transform;
    }
    /* A primeira versão percorria 7% da própria largura: 42 pixels numa forma
       de 608. Medido, andava; olhado, não. Agora cada luz percorre perto de
       um sexto do próprio tamanho, e cada uma num eixo diferente, para o
       conjunto não parecer um bloco escorregando. */
    .luz-a {
      width: 30rem; height: 20rem; left: 8%; top: 10%;
      background: rgba(149, 96, 232, 0.26);
      animation: deriva-a 23s ease-in-out infinite alternate;
    }
    .luz-b {
      width: 32rem; height: 26rem; left: 56%; top: 2%;
      background: rgba(177, 132, 255, 0.42);
      animation: deriva-b 31s ease-in-out infinite alternate;
    }
    .luz-c {
      width: 28rem; height: 22rem; left: 66%; top: 52%;
      background: rgba(200, 107, 255, 0.30);
      animation: deriva-c 37s ease-in-out infinite alternate;
    }

    /* Só transform e opacity: são as duas propriedades que o navegador anima
       sem recalcular o layout da página a cada quadro. Animar largura ou
       posição aqui travaria a rolagem em celular. */
    /* Uma puxa para a direita e desce, outra atravessa para a esquerda, a
       terceira sobe. Direções distintas são o que faz o fundo parecer vivo
       em vez de deslizar inteiro. */
    @keyframes deriva-a {
      from { transform: translate3d(0, 0, 0) scale(1); }
      to   { transform: translate3d(19%, 14%, 0) scale(1.2); }
    }
    @keyframes deriva-b {
      from { transform: translate3d(0, 0, 0) scale(1.12); }
      to   { transform: translate3d(-22%, 11%, 0) scale(0.88); }
    }
    @keyframes deriva-c {
      from { transform: translate3d(0, 0, 0) scale(0.92); }
      to   { transform: translate3d(-14%, -24%, 0) scale(1.18); }
    }

    /* Quem pediu menos movimento no sistema vê as luzes paradas, na posição
       inicial. A página não perde nada: a aurora continua lá, só não anda. */
    @media (prefers-reduced-motion: reduce) {
      .luz { animation: none; }
    }
    .capa > * { position: relative; z-index: 1; }
    /* Trama fina de pontos, acesa atrás do celular e apagada nas bordas. Dá
       textura de produto ao fundo sem disputar com o texto. O seletor longo
       vence a regra ".capa > *" logo acima. */
    .capa > .grade {
      position: absolute; inset: 0 -30%; z-index: 0; pointer-events: none;
      background-image: radial-gradient(circle, rgba(221, 199, 255, 0.18) 1px, transparent 1.6px);
      background-size: 26px 26px;
      -webkit-mask-image: radial-gradient(ellipse 34% 62% at 66% 48%, #000 15%, transparent 75%);
              mask-image: radial-gradient(ellipse 34% 62% at 66% 48%, #000 15%, transparent 75%);
    }
    .teste-gratis {
      display: flex; align-items: center; gap: 6px;
      margin: 16px 0 0; font-size: 0.9rem; color: var(--texto-suave);
    }
    .teste-gratis mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--sucesso); }
    .selo {
      display: inline-block; background: rgba(201, 169, 255, 0.14); color: var(--lilas-300);
      padding: 6px 14px; border-radius: 999px; font-size: 0.8rem; font-weight: 600;
      margin-bottom: 18px;
    }
    /* O título estava em 2.7rem, tamanho de subtítulo. Numa página que existe
       para convencer, o título é o elemento; cresce até caber na largura e
       fecha o espacejamento, que é o que faz texto grande parecer desenhado em
       vez de apenas ampliado. */
    .capa h1 {
      font-size: clamp(2.6rem, 5.4vw, 5rem);
      line-height: 0.98;
      margin: 0 0 22px;
      letter-spacing: -0.038em;
      font-weight: 700;
    }

    /* O único momento autorado de movimento do site, na primeira dobra. As
       demais seções entram sem animação: repetir a mesma entrada em tudo é o
       que faz um site parecer um modelo preenchido. */
    .capa-texto > *, .capa-visual { animation: entrar 700ms cubic-bezier(0.16, 1, 0.3, 1) both; }
    .capa-texto > *:nth-child(1) { animation-delay: 40ms; }
    .capa-texto > *:nth-child(2) { animation-delay: 110ms; }
    .capa-texto > *:nth-child(3) { animation-delay: 180ms; }
    .capa-texto > *:nth-child(4) { animation-delay: 240ms; }
    .capa-texto > *:nth-child(5) { animation-delay: 300ms; }
    .capa-visual { animation-delay: 200ms; }
    @keyframes entrar {
      from { opacity: 0; transform: translateY(14px); filter: blur(6px); }
      to   { opacity: 1; transform: none; filter: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .capa-texto > *, .capa-visual { animation: none; }
    }
    /* Sem traço atrás: o destaque é a própria cor, no verde mais saturado da
       paleta, que já se separa do texto escuro em volta. */
    // Lilás, não ameixa: a ameixa média sobre o fundo escuro dava 2,9 de
    // contraste, abaixo do mínimo de 3 para texto grande.
    .destaque { color: var(--lilas-400); }
    .subtitulo { font-size: 1.1rem; color: var(--texto-suave); line-height: 1.6; margin: 0 0 28px; max-width: 30em; }
    .btn-grande { height: 50px; padding: 0 28px !important; font-size: 1rem; }
    .btn-grande mat-icon { margin-right: 8px; }

    /* ilustração da conversa */
    .capa-visual { position: relative; display: flex; justify-content: center; padding: 40px 0; }

    /* Halo de luz que gira devagar atrás do celular: é o ponto mais aceso
       da capa, e puxa o olho para o produto. */
    .halo {
      position: absolute; left: 50%; top: 50%; width: 440px; height: 440px;
      margin: -220px 0 0 -220px; border-radius: 50%; pointer-events: none;
      background: conic-gradient(from 0deg, var(--lilas-500), rgba(200, 107, 255, 0.9),
                                 var(--ameixa-500), var(--lilas-400), var(--lilas-500));
      filter: blur(70px); opacity: 0.5;
      animation: gira 16s linear infinite;
    }
    @keyframes gira { to { rotate: 360deg; } }

    /* Em pé sobre a mesa: inclinado, e se endireita quando o mouse chega. */
    .celular {
      transform: perspective(1400px) rotateY(-12deg) rotateX(5deg) rotate(1deg);
      transition: transform 0.9s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .capa-visual:hover .celular { transform: perspective(1400px) rotateY(-3deg) rotateX(1deg); }

    .aviso {
      position: absolute; z-index: 2;
      display: flex; align-items: center; gap: 10px;
      padding: 10px 16px 10px 10px; border-radius: 14px;
      background: rgba(39, 30, 49, 0.82);
      backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(221, 199, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08),
                  0 14px 34px -14px rgba(0, 0, 0, 0.7),
                  0 24px 60px -30px rgba(149, 96, 232, 0.6);
      text-align: left; white-space: nowrap;
      animation: chega-aviso 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--atraso) both,
                 flutua-aviso 7s ease-in-out calc(var(--atraso) + 0.7s) infinite;
    }
    .aviso strong { display: block; font-size: 0.84rem; color: var(--texto); }
    .aviso small { display: block; font-size: 0.72rem; color: var(--texto-suave); }
    .aviso-icone {
      display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px;
      background: rgba(201, 169, 255, 0.16); color: var(--lilas-300); flex: none;
    }
    .aviso-icone.ok { background: var(--sucesso); color: var(--fundo-900); }
    .aviso-icone mat-icon { font-size: 19px; width: 19px; height: 19px; }
    .aviso-pago { top: -2%; left: -6%; }
    .aviso-envio { top: 46%; right: -8%; animation-duration: 0.7s, 8s; }
    .aviso-total { bottom: -3%; left: -2%; animation-duration: 0.7s, 9s; }
    @media (max-width: 1200px) { .aviso-envio { right: -1%; } }

    @keyframes chega-aviso {
      from { opacity: 0; transform: translateY(14px) scale(0.9); filter: blur(6px); }
      to   { opacity: 1; transform: none; filter: none; }
    }
    @keyframes flutua-aviso {
      0%, 100% { transform: translateY(0); }
      50%      { transform: translateY(-9px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .halo { animation: none; }
      .aviso { animation: none; }
      .celular, .capa-visual:hover .celular { transform: none; transition: none; }
    }
    .celular {
      position: relative;
      width: 300px; text-align: left; background: var(--superficie-2); border: 1px solid rgba(201, 169, 255, 0.16);
      border-radius: 22px; padding: 16px;
      /* Sombra em camadas: contato curto e escuro perto do objeto, difusa e
         clara longe. Uma sombra só, grande e uniforme, boia. */
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.08),
        0 1px 2px rgba(39, 26, 56, 0.10),
        0 8px 16px -6px rgba(39, 26, 56, 0.14),
        0 28px 56px -20px rgba(39, 26, 56, 0.28);
    }
    /* Reflexo no vidro: uma faixa clara na diagonal do canto superior. */
    .celular::after {
      content: ""; position: absolute; inset: 0; border-radius: 22px;
      pointer-events: none;
      background: linear-gradient(152deg, rgba(255, 255, 255, 0.07) 0%,
                                  rgba(255, 255, 255, 0) 38%);
    }
    .celular > * { position: relative; z-index: 1; }

    /* A encenação da conversa.
       Começa invisível e deslocada, e chega no lugar com desaceleração: a
       curva é a mesma do resto do sistema, para o movimento parecer da mesma
       mão. "backwards" mantém a peça invisível durante o atraso; sem isso
       ela pisca na tela antes de a animação começar. */
    .entra {
      /* "both", e não "backwards": o primeiro mantém a peça escondida durante
         a espera E preserva o estado final depois. Só com "backwards" o
         elemento volta ao que era quando a animação acaba, e a conversa
         inteira terminava invisível.

         A opacidade base fica em 1, não em 0: se as animações não rodarem,
         por navegador antigo ou falha qualquer, o conteúdo aparece. Página
         que depende de animação para ser lida é página que some sozinha. */
      animation: chega 520ms cubic-bezier(0.16, 1, 0.3, 1) var(--atraso, 0s) both;
    }
    .balao.recebido.entra { animation-name: chega-da-esquerda; }
    .balao.enviado.entra { animation-name: chega-da-direita; }

    @keyframes chega {
      from { opacity: 0; transform: translateY(10px); }
      to   { opacity: 1; transform: none; }
    }
    /* Os balões entram do lado de quem fala, como numa conversa de verdade:
       o do cliente da esquerda, a resposta da direita. */
    @keyframes chega-da-esquerda {
      from { opacity: 0; transform: translate3d(-14px, 8px, 0) scale(0.96); }
      to   { opacity: 1; transform: none; }
    }
    @keyframes chega-da-direita {
      from { opacity: 0; transform: translate3d(14px, 8px, 0) scale(0.96); }
      to   { opacity: 1; transform: none; }
    }

    /* Os três pontinhos de "digitando". Existem por um motivo de ritmo: sem
       eles, a resposta do cliente aparece do nada e a cena fica mecânica.
       Com eles, há uma pausa que se lê como alguém pensando.
       Somem quando a resposta chega. */
    .digitando {
      display: flex; gap: 4px; align-items: center;
      align-self: flex-end;
      padding: 10px 14px; border-radius: 14px; border-bottom-right-radius: 4px;
      background: rgba(201, 169, 255, 0.12);
      width: fit-content; margin-left: auto;
      /* Dois tempos na mesma peça: entra, e some quando a resposta chega.
         O primeiro é "both" pelo mesmo motivo do resto; o segundo é
         "forwards" para o desaparecimento ficar. */
      animation: chega 400ms ease-out var(--atraso, 0s) both,
                 some 300ms ease-in 2.9s forwards;
    }
    .digitando span {
      width: 6px; height: 6px; border-radius: 50%;
      background: var(--lilas-300); opacity: 0.5;
      animation: pulsa 1.2s ease-in-out infinite;
    }
    .digitando span:nth-child(2) { animation-delay: 0.18s; }
    .digitando span:nth-child(3) { animation-delay: 0.36s; }

    @keyframes pulsa {
      0%, 60%, 100% { opacity: 0.35; transform: translateY(0); }
      30%           { opacity: 1;    transform: translateY(-3px); }
    }
    @keyframes some {
      to { opacity: 0; height: 0; padding: 0; margin: 0; overflow: hidden; }
    }

    /* Com menos movimento pedido, a conversa aparece inteira e parada. O
       conteúdo é o mesmo; o que se perde é só a encenação. */
    @media (prefers-reduced-motion: reduce) {
      .entra, .digitando, .digitando span { animation: none; opacity: 1; }
      .digitando { display: none; }
    }
    .celular-topo {
      display: flex; align-items: center; gap: 8px;
      font-size: 0.82rem; color: var(--texto-suave); font-weight: 600;
      padding-bottom: 12px; border-bottom: 1px solid rgba(201, 169, 255, 0.16); margin-bottom: 14px;
    }
    .bolinha { width: 9px; height: 9px; border-radius: 50%; background: var(--verde-500); }
    .balao { font-size: 0.85rem; line-height: 1.5; padding: 11px 14px; border-radius: 14px; margin-bottom: 10px; }
    .balao.recebido { background: var(--superficie); border: 1px solid var(--borda); border-bottom-left-radius: 4px; }
    .balao.enviado {
      background: var(--verde-500); color: #fff; margin-left: auto; width: fit-content;
      border-bottom-right-radius: 4px; font-weight: 600; padding: 8px 18px;
    }
    .opcoes {
      margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--borda);
      color: var(--texto-suave); font-size: 0.8rem;
    }
    .etiqueta-status {
      display: flex; align-items: center; gap: 6px; justify-content: center;
      font-size: 0.75rem; color: var(--alerta); background: var(--alerta-bg);
      padding: 7px; border-radius: 8px; margin-top: 6px;
    }
    .etiqueta-status mat-icon { font-size: 15px; width: 15px; height: 15px; }

    /* faixas */
    .faixa { padding: 72px 28px; max-width: 1060px; margin: 0 auto; text-align: center; }
    /* A faixa clara não pode ser só cinza claro entre duas faixas escuras,
       senão vira o vão entre elas. Ganha luz própria, da mesma família. */
    /* Sem luz aqui, de propósito. Quando toda seção tem a sua aurora, a luz
       deixa de ser acontecimento e vira textura de fundo: o olho para de
       registrar. A página passa a alternar seção acesa e seção calma, e é a
       alternância que cria o ritmo. Esta é calma. */
    /* A faixa tinha a mesma cor da página e só se via pelas duas bordas de
       1px, que liam como risco. Agora sobe um degrau de cor que entra e sai
       em degradê: a mudança de assunto aparece sem linha nenhuma. */
    .faixa.claro {
      position: relative; max-width: none;
      background:
        radial-gradient(70rem 26rem at 50% 0%, rgba(201, 169, 255, 0.07), transparent 70%),
        linear-gradient(180deg, transparent 0, var(--superficie-2) 160px,
                        var(--superficie-2) calc(100% - 160px), transparent 100%);
    }
    .faixa.claro > * { max-width: 1060px; margin-left: auto; margin-right: auto; }
    .faixa h2 {
      font-size: clamp(1.9rem, 3.4vw, 2.9rem);
      margin: 0 0 12px; letter-spacing: -0.03em; line-height: 1.04;
    }
    .secao-texto { color: var(--texto-suave); margin: 0 auto 40px; max-width: 40em; font-size: 1.02rem; }

    /* dados da pesquisa */
    /* A faixa da pesquisa é o pico da página: fundo petróleo, muito mais
       profundo que o verde, com o lima acendendo de baixo. É o contraste que
       faltava. Verde sobre verde não brilha. */
    /* A faixa da pesquisa é o pico da página, e agora tem uma fotografia por
       baixo. Ela entra como textura, não como ilustração: fica escura,
       tingida de ameixa e coberta pelo roxo, de modo que o olho registre
       profundidade e presença humana sem parar para olhar a foto.

       Foto de pessoa diante de um laptop num escritório bem iluminado é uma
       das imagens mais repetidas da internet. Tratada assim, deixa de se ler
       como retrato de catálogo e passa a ser atmosfera. */
    /* O fundo escuro chega e vai embora em degradê. Antes a faixa começava
       num corte reto logo abaixo do carrossel. */
    .problema {
      position: relative; overflow: hidden; max-width: none;
      /* A rampa tem tons intermediários: uma reta de duas cores começava
         seca e o olho via a quina como uma linha. */
      background: linear-gradient(180deg,
        var(--superficie) 0, color-mix(in srgb, var(--superficie) 82%, var(--fundo-900)) 70px, color-mix(in srgb, var(--superficie) 45%, var(--fundo-900)) 150px, color-mix(in srgb, var(--superficie) 15%, var(--fundo-900)) 220px, var(--fundo-900) 280px,
        var(--fundo-900) calc(100% - 240px), color-mix(in srgb, var(--superficie) 40%, var(--fundo-900)) calc(100% - 110px), var(--superficie) 100%);
    }
    /* A foto da faixa.
       Na primeira versão ela entrava com uns 3% da luz original (brilho 42%,
       opacidade 50%, e uma camada escura de 80% por cima) e virava um vulto.
       Pior: o rosto caía bem atrás do título. Clarear só piorava a leitura.
       A saída foi dar a ela um lugar próprio: no computador, a pessoa fica à
       esquerda e o texto à direita, sobre o escuro; no celular, ela fica no
       alto e o texto começa abaixo do rosto. Em nenhum dos dois o texto passa
       por cima dela.
       Dessaturada para o roxo por cima tingir uma imagem neutra, e não brigar
       com o azul da janela e o verde da planta da foto original. */
    .problema::before {
      content: ""; position: absolute; inset: 0;
      background-image: url("/assets/equipe-trabalhando.webp");
      background-repeat: no-repeat;
      filter: grayscale(1) brightness(0.92) contrast(1.05);
    }
    /* A camada de cor por cima da foto. Separada do ::before para que a foto
       possa ser filtrada sem o filtro alcançar o roxo. O véu sobre a pessoa é
       roxo-escuro e não preto: assim ela pertence à paleta e não parece foto
       de banco de imagem colada na página. */
    .problema::after {
      content: ""; position: absolute; inset: 0; pointer-events: none;
    }

    /* Celular: foto no alto, texto embaixo. */
    @media (max-width: 899.98px) {
      .faixa.problema { padding-top: 300px; }
      .problema::before {
        /* Nunca mais estreita que a faixa: com altura fixa, num tablet a foto
           virava uma caixa no meio com bordas duras dos dois lados. */
        background-size: max(100%, 510px) auto;
        background-position: 30% 0;
        /* A borda da foto se dissolve, em vez de ser coberta: coberta, ela
           deixava um degrau visível logo abaixo do título. */
        -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 90px, #000 210px, transparent 336px);
                mask-image: linear-gradient(180deg, transparent 0, #000 90px, #000 210px, transparent 336px);
      }
      .problema::after {
        -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 90px, #000 calc(100% - 120px), transparent);
                mask-image: linear-gradient(180deg, transparent 0, #000 90px, #000 calc(100% - 120px), transparent);
        background-image: linear-gradient(180deg,
          rgba(34, 22, 54, 0.42) 0, rgba(34, 22, 54, 0.52) 190px,
          rgba(20, 15, 28, 0.95) 318px, rgba(20, 15, 28, 0.96) 100%);
      }
    }

    /* Computador: a pessoa à esquerda, o texto numa coluna à direita. */
    @media (min-width: 900px) {
      .faixa.problema {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 34rem);
        column-gap: 48px;
        padding-right: max(40px, calc((100% - 1160px) / 2));
        text-align: left;
      }
      .problema > h2, .problema > .secao-texto, .problema > .numeros { grid-column: 2; }
      .problema > h2 { text-wrap: balance; }
      .faixa.problema > .secao-texto { margin-left: 0; }
      .faixa.problema > .numeros { max-width: none; margin: 0; }
      .problema::before {
        background-size: auto 112%;
        /* Em tela muito larga a foto acompanha o conteúdo, em vez de ficar
           presa na borda esquerda longe do texto. */
        background-position: left max(0px, calc(50% - 760px)) top 18%;
        -webkit-mask-image: linear-gradient(90deg, #000 0, #000 42%, transparent 64%),
                            linear-gradient(180deg, transparent 0, #000 200px, #000 calc(100% - 160px), transparent);
        -webkit-mask-composite: source-in;
                mask-image: linear-gradient(90deg, #000 0, #000 42%, transparent 64%),
                            linear-gradient(180deg, transparent 0, #000 200px, #000 calc(100% - 160px), transparent);
                mask-composite: intersect;
      }
      .problema::after {
        -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 200px, #000 calc(100% - 160px), transparent);
                mask-image: linear-gradient(180deg, transparent 0, #000 200px, #000 calc(100% - 160px), transparent);
        background-image:
          radial-gradient(36rem 24rem at 92% -10%, rgba(134, 99, 187, 0.50), transparent 62%),
          linear-gradient(90deg,
            rgba(34, 22, 54, 0.40) 0%, rgba(34, 22, 54, 0.48) 34%,
            rgba(20, 15, 28, 0.87) 56%, rgba(20, 15, 28, 0.93) 100%);
      }
    }
    /* O conteúdo precisa subir acima das duas camadas. */
    .problema > * { position: relative; z-index: 1; }
    .problema h2, .problema .secao-texto { color: #fff; }
    .problema .secao-texto { opacity: 0.85; }
    /* Três números enormes lado a lado é o painel de métricas que toda página
       de produto exibe, e some do olho justamente por isso. Aqui são achados
       de pesquisa, então se leem como achados: um por linha, o número à
       esquerda na largura de uma coluna, a frase ao lado, filete entre eles.
       O número perdeu o brilho em volta: luz colorida atrás de texto é
       enfeite, e aqui ela competia com a própria leitura. */
    .numeros {
      max-width: 760px; margin: 0 auto; text-align: left;
    }
    /* As três linhas entram escalonadas quando a seção chega na tela.
       Lista que aparece como lista justifica o escalonamento; o resto da
       página não ganha isso de propósito, porque animar toda seção ao rolar
       é o efeito mais cansativo que existe e cancela a si mesmo.

       O atraso total é curto (0,24s entre a primeira e a última): escalonar
       demais faz esperar, e esperar por enfeite irrita. */
    /* O esconde depende da classe "pronta", que só o próprio componente põe
       depois de montar. Sem ela, os números aparecem normalmente.
       Importa: se o script falhar, ou o navegador não tiver
       IntersectionObserver, a classe "visivel" nunca chega, e sem esta
       precaução os três números ficariam invisíveis para sempre. Conteúdo
       que depende de animação para existir é conteúdo que some sozinho. */
    .numeros.pronta:not(.visivel) .numero { opacity: 0; }
    .numeros.visivel .numero {
      animation: sobe 560ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
    }
    .numeros.visivel .numero:nth-child(2) { animation-delay: 0.12s; }
    .numeros.visivel .numero:nth-child(3) { animation-delay: 0.24s; }

    @keyframes sobe {
      from { opacity: 0; transform: translateY(14px); }
      to   { opacity: 1; transform: none; }
    }

    /* Com menos movimento pedido, as três aparecem juntas e paradas. */
    @media (prefers-reduced-motion: reduce) {
      .numeros.pronta:not(.visivel) .numero { opacity: 1; }
      .numeros.visivel .numero { animation: none; }
    }

    .numero {
      display: grid; grid-template-columns: 5.4rem 1fr;
      gap: 0 28px; align-items: baseline;
      padding: 22px 0;
      border-top: 1px solid rgba(201, 169, 255, 0.18);
    }
    .numero:last-child { border-bottom: 1px solid rgba(201, 169, 255, 0.18); }
    .numero dt {
      font-family: "Outfit", "Hanken Grotesk", sans-serif;
      font-size: 2.3rem; font-weight: 600;
      color: var(--lilas-300);
      line-height: 1; letter-spacing: -0.04em;
      font-variant-numeric: tabular-nums;
    }
    .numero dd {
      margin: 0; font-size: 1rem; line-height: 1.5;
      color: #fff; opacity: 0.88;
    }

    /* Chamada final: luzes radiais sobre o fundo escuro, em vez do degradê
       linear de 45°, que deixa qualquer tela com cara de modelo pronto. */
    /* O fecho é o ponto mais escuro da página. Sem brilho atrás: quem tem de
       acender aqui é o botão, e luz em volta dele tira dele a atenção. */
    /* O escuro do fecho chega aos poucos, e uma luz bem fraca fica atrás do
       botão. Ela some antes do rodapé: encostada nele, era cortada em reta. */
    .chamada {
      position: relative;
      background:
        linear-gradient(180deg,
          var(--superficie) 0, color-mix(in srgb, var(--superficie) 82%, var(--fundo-900)) 70px, color-mix(in srgb, var(--superficie) 45%, var(--fundo-900)) 150px, color-mix(in srgb, var(--superficie) 15%, var(--fundo-900)) 220px, var(--fundo-900) 280px);
      padding: 96px 28px 110px; text-align: center;
    }

    /* rodapé */
    .rodape {
      display: flex; flex-direction: column; align-items: center; gap: 6px;
      padding: 34px 28px; background: var(--fundo-900);
      /* Filete que some nas pontas, em vez de uma borda de lado a lado. */
      border-top: 1px solid transparent;
      border-image: linear-gradient(90deg, transparent, rgba(201, 169, 255, 0.2), transparent) 1;
      font-size: 0.85rem; color: var(--texto-suave); text-align: center;
    }
    /* Exigência da LGPD, e também o item que mais falta em página gerada:
       documento publicado que ninguém acha é o mesmo que inexistente. */
    .rodape-links { display: flex; gap: var(--vao-grupo); flex-wrap: wrap; }
    .rodape-links a {
      color: var(--texto-suave); text-decoration: none; font-size: 0.88rem;
      background: linear-gradient(currentColor, currentColor) left bottom / 0 1px no-repeat;
      transition: color 0.2s ease, background-size 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .rodape-links a:hover { color: var(--lilas-300); background-size: 100% 1px; }
    .rodape-fraco { color: var(--texto-fraco); font-size: 0.8rem; }

    /* Reação ao mouse.
       Os deslocamentos usam "translate" e "scale", e não "transform": a
       animação de rolagem logo abaixo ocupa o "transform" dos mesmos
       elementos, e animação vence regra comum. As propriedades separadas
       somam com ela em vez de brigar. */
    .mat-mdc-unelevated-button {
      transition: translate 0.25s cubic-bezier(0.16, 1, 0.3, 1), scale 0.12s ease,
                  box-shadow 0.25s ease, filter 0.25s ease;
    }
    /* A sombra de brilho do mouse vem do styles.scss, que vale para o sistema todo. */
    .mat-mdc-unelevated-button:hover { translate: 0 -2px; filter: brightness(1.1); }
    .mat-mdc-unelevated-button:active { translate: 0 0; scale: 0.97; }
    .mat-mdc-unelevated-button mat-icon { transition: translate 0.25s cubic-bezier(0.16, 1, 0.3, 1); }
    .mat-mdc-unelevated-button:hover mat-icon { translate: 3px 0; }

    .numero dt { transition: translate 0.35s cubic-bezier(0.16, 1, 0.3, 1); }
    .numero:hover dt { translate: 4px 0; }

    /* Aparecimento na rolagem. Títulos e itens sobem saindo do desfoque
       conforme entram na tela, presos à própria rolagem: quem rola devagar vê
       devagar, quem volta vê ao contrário. Navegador sem esse recurso mostra
       tudo parado, e nada fica escondido. */
    @supports (animation-timeline: view()) {
      @media (prefers-reduced-motion: no-preference) {
        .faixa > h2, .faixa > .secao-texto, .passo, .recurso, .garantia, .chamada-painel {
          animation: revela linear both;
          animation-timeline: view();
          animation-range: entry 0% entry 70%;
        }
      }
    }
    @keyframes revela {
      from { opacity: 0; transform: translateY(26px); filter: blur(5px); }
      to   { opacity: 1; transform: none; filter: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      .mat-mdc-unelevated-button:hover, .mat-mdc-unelevated-button:hover mat-icon,
      .numero:hover dt, .vidro:hover, .vidro:hover .icone-luz { translate: none; scale: none; rotate: none; }
      .passos::after, .chamada-halo, .amostra .var { animation: none; }
    }

    /* ------------------------------------------------------------ vidro
       A mesma superfície dos avisos que flutuam na capa, para a página
       inteira falar a mesma língua. A luz acompanha o mouse (as variáveis
       --mx e --my vêm de acenderVidro) e a borda acende ao passar. */
    .vidro {
      position: relative; isolation: isolate;
      border-radius: 20px; padding: 24px; text-align: left;
      background:
        radial-gradient(360px circle at var(--mx, -400px) var(--my, -400px), rgba(201, 169, 255, 0.13), transparent 62%),
        linear-gradient(160deg, rgba(45, 35, 57, 0.72), rgba(20, 15, 26, 0.62));
      border: 1px solid rgba(221, 199, 255, 0.12);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 18px 40px -22px rgba(0, 0, 0, 0.8);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
      transition: translate 0.45s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.45s ease;
    }
    /* A borda acesa é um degradê recortado só na aresta. */
    .vidro::before {
      content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px;
      background: linear-gradient(140deg, rgba(221, 199, 255, 0.75), rgba(177, 132, 255, 0.08) 42%, rgba(200, 107, 255, 0.55));
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor; mask-composite: exclude;
      opacity: 0; transition: opacity 0.35s ease; pointer-events: none;
    }
    .vidro:hover {
      translate: 0 -4px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 30px 60px -28px rgba(149, 96, 232, 0.6);
    }
    .vidro:hover::before { opacity: 1; }
    .vidro h3 { font-size: 1.08rem; margin: 0 0 8px; color: var(--texto); letter-spacing: -0.015em; transition: color 0.2s ease; }
    .vidro:hover h3 { color: var(--lilas-300); }
    .vidro p { font-size: 0.92rem; color: var(--texto-suave); margin: 0; line-height: 1.6; }

    .icone-luz {
      display: grid; place-items: center; width: 46px; height: 46px;
      border-radius: 14px; margin-bottom: 18px;
      background: linear-gradient(150deg, rgba(201, 169, 255, 0.26), rgba(201, 169, 255, 0.06));
      color: var(--lilas-300);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 10px 24px -12px rgba(149, 96, 232, 0.9);
      transition: rotate 0.4s cubic-bezier(0.16, 1, 0.3, 1), scale 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .icone-luz mat-icon { font-size: 23px; width: 23px; height: 23px; }
    .vidro:hover .icone-luz { rotate: -6deg; scale: 1.08; }

    /* ------------------------------------------------------------ passos
       Quatro cartões sobre um trilho, com o número numa esfera acesa
       apoiada nele. Uma luz percorre o trilho do primeiro ao último passo:
       a ordem se lê pelo movimento. */
    .passos {
      position: relative;
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px;
      padding-top: 30px;
    }
    .passos::before, .passos::after {
      content: ""; position: absolute; left: 12.5%; right: 12.5%; pointer-events: none;
    }
    .passos::before {
      top: 29px; height: 2px;
      background: linear-gradient(90deg, rgba(201, 169, 255, 0.08), rgba(201, 169, 255, 0.45) 50%, rgba(201, 169, 255, 0.08));
    }
    /* A luz que corre: um brilho só, levado pela posição do fundo. */
    .passos::after {
      top: 24px; height: 12px;
      background: radial-gradient(closest-side, rgba(236, 224, 255, 1), rgba(177, 132, 255, 0.4) 55%, transparent) no-repeat;
      background-size: 90px 12px;
      animation: corre 4.8s cubic-bezier(0.65, 0, 0.35, 1) infinite;
    }
    @keyframes corre {
      0%   { background-position: -12% 0; opacity: 0; }
      12%  { opacity: 1; }
      88%  { opacity: 1; }
      100% { background-position: 112% 0; opacity: 0; }
    }
    .passo.vidro { padding: 0 20px 24px; z-index: 1; }
    .passo-numero {
      display: grid; place-items: center;
      width: 40px; height: 40px; border-radius: 50%; margin: -20px 0 18px;
      background: radial-gradient(circle at 32% 28%, var(--lilas-300), var(--lilas-600));
      color: var(--fundo-900); font-weight: 700; font-variant-numeric: tabular-nums;
      box-shadow: 0 0 0 6px var(--superficie), 0 0 26px rgba(177, 132, 255, 0.7);
      transition: scale 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .passo:hover .passo-numero { scale: 1.12; }

    /* ------------------------------------------------------------ recursos
       Mosaico de quatro colunas: dois cartões largos trazem uma amostra do
       recurso funcionando, e os outros quatro preenchem em volta. */
    .recursos {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px;
      list-style: none; margin: 0 auto; padding: 0;
    }
    .recurso.largo { grid-column: span 2; }
    .amostra {
      margin-top: 18px; padding: 14px 16px; border-radius: 14px;
      background: rgba(15, 11, 20, 0.55); border: 1px solid rgba(221, 199, 255, 0.1);
      font-size: 0.92rem; line-height: 1.9; color: var(--texto);
    }
    /* As variáveis acendem uma depois da outra, como se o sistema estivesse
       preenchendo a mensagem. */
    .amostra .var {
      padding: 2px 8px; border-radius: 7px; font-weight: 600; font-size: 0.84rem;
      background: rgba(201, 169, 255, 0.14); color: var(--lilas-300);
      animation: acende 3.6s ease-in-out infinite;
    }
    .amostra .var:nth-of-type(2) { animation-delay: 1.2s; }
    .amostra .var:nth-of-type(3) { animation-delay: 2.4s; }
    @keyframes acende {
      0%, 40%, 100% { background: rgba(201, 169, 255, 0.14); box-shadow: none; }
      14%           { background: rgba(201, 169, 255, 0.34); box-shadow: 0 0 18px rgba(177, 132, 255, 0.55); }
    }
    .pastilhas { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
    .pastilhas span {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 7px 12px; border-radius: 999px; font-size: 0.84rem; font-weight: 600;
      background: rgba(15, 11, 20, 0.55); border: 1px solid rgba(221, 199, 255, 0.12);
      color: var(--texto);
    }
    .pastilhas mat-icon { font-size: 16px; width: 16px; height: 16px; color: var(--lilas-400); }

    /* ------------------------------------------------------------ garantias */
    .garantias { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }

    /* ------------------------------------------------------------ fecho
       Um painel com a mesma luz da capa: halo girando por baixo e trama de
       pontos. A página termina tão acesa quanto começa. */
    .chamada-painel {
      position: relative; overflow: hidden; isolation: isolate;
      max-width: 980px; margin: 0 auto; padding: 76px 32px;
      border-radius: 28px;
      background: linear-gradient(160deg, rgba(63, 42, 89, 0.55), rgba(20, 15, 26, 0.75));
      border: 1px solid rgba(221, 199, 255, 0.16);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 40px 100px -40px rgba(149, 96, 232, 0.65);
    }
    .chamada-halo {
      position: absolute; z-index: -1; left: 50%; top: 100%;
      width: 720px; height: 720px; margin: -360px 0 0 -360px; border-radius: 50%;
      background: conic-gradient(from 0deg, var(--lilas-500), rgba(200, 107, 255, 0.9),
                                 var(--ameixa-500), var(--lilas-400), var(--lilas-500));
      filter: blur(90px); opacity: 0.5;
      animation: gira 18s linear infinite;
    }
    .chamada-grade {
      position: absolute; inset: 0; z-index: -1; pointer-events: none;
      background-image: radial-gradient(circle, rgba(221, 199, 255, 0.16) 1px, transparent 1.6px);
      background-size: 24px 24px;
      -webkit-mask-image: radial-gradient(ellipse 60% 70% at 50% 50%, #000 10%, transparent 75%);
              mask-image: radial-gradient(ellipse 60% 70% at 50% 50%, #000 10%, transparent 75%);
    }
    .chamada h2 { color: #fff; font-size: clamp(1.9rem, 3.6vw, 2.8rem); margin: 0 0 12px; letter-spacing: -0.03em; }
    .chamada p { color: #fff; opacity: 0.85; margin: 0 0 30px; }
    .chamada .teste-gratis { justify-content: center; margin: 18px 0 0; color: var(--texto-suave); opacity: 1; }
    .botao-claro {
      background: var(--lilas-300) !important; color: var(--fundo-900) !important;
      box-shadow: 0 14px 36px -12px rgba(201, 169, 255, 0.8) !important;
    }

    /* telas menores */
    @media (max-width: 900px) {
      .capa { grid-template-columns: 1fr; gap: 40px; padding: 44px 20px 60px; text-align: center; }
      .capa h1 { font-size: 2.6rem; }
      .teste-gratis { justify-content: center; }
      .celular, .capa-visual:hover .celular { transform: none; }
      .aviso-pago { left: 2%; }
      .aviso-envio { right: 2%; }
      .subtitulo { margin-left: auto; margin-right: auto; }
      .recursos { grid-template-columns: repeat(2, 1fr); }
      .garantias { grid-template-columns: 1fr; max-width: 560px; margin: 0 auto; }
      /* Em duas colunas o trilho horizontal deixaria de acompanhar a ordem
         (que passa a ser em zigue-zague): sai de cena, com a luz dele. */
      .passos { grid-template-columns: repeat(2, 1fr); row-gap: 40px; }
      .passos::before, .passos::after { display: none; }
      .chamada-painel { padding: 56px 22px; }
      .faixa { padding: 52px 20px; }
    }
    @media (max-width: 600px) {
      /* Uma coluna: o desencontro deixa de fazer sentido e vira buraco. */
      .topo { padding: 10px 16px; }
      /* A frase é curta: cabe maior. O teto em 10vw segura as telas de 320px. */
      .capa h1 { font-size: clamp(2rem, 10vw, 2.4rem); }
      .numeros, .recursos, .garantias, .passos { grid-template-columns: 1fr; }
      .recurso.largo { grid-column: auto; }
      .chamada { padding: 64px 16px 72px; }
      .numero strong { font-size: 2.2rem; }
      .celular { width: 100%; max-width: 300px; }
      .halo { width: 320px; height: 320px; margin: -160px 0 0 -160px; }
      .aviso { padding: 8px 12px 8px 8px; }
      .aviso-pago { top: 0; left: 0; }
      .aviso-envio { display: none; }
      .aviso-total { bottom: 0; right: 0; left: auto; }
      .btn-grande { width: 100%; }
    }
  `],
})
export class LoginComponent implements AfterViewInit, OnDestroy {
  private observador?: IntersectionObserver;

  /**
   * Liga o escalonamento das linhas da pesquisa quando elas chegam na tela.
   *
   * Observador em vez de animar no carregamento: a faixa fica abaixo da
   * dobra, e animar no load faria o movimento acontecer sem ninguém ver.
   *
   * Observa uma vez e desliga. Deixar o observador vivo depois de a animação
   * ter rodado é trabalho a cada rolagem, para nada.
   *
   * Se o navegador não tiver IntersectionObserver, ou se o script falhar, a
   * classe nunca é posta e as linhas ficam visíveis paradas: o conteúdo
   * nunca depende da animação para existir.
   */
  ngAfterViewInit(): void {
    const numeros = document.querySelector('.numeros');
    if (!numeros || !('IntersectionObserver' in window)) return;

    // Só agora os números podem começar escondidos: a partir daqui existe
    // script vivo para revelá-los.
    numeros.classList.add('pronta');

    this.observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (!entrada.isIntersecting) continue;
          entrada.target.classList.add('visivel');
          this.observador?.unobserve(entrada.target);
        }
      },
      // Dispara quando um quarto da faixa apareceu: esperar a seção inteira
      // faria a animação rodar depois de a pessoa já estar lendo.
      { threshold: 0.25 },
    );
    this.observador.observe(numeros);
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
  }

  /**
   * Leva a luz de cada cartão de vidro até o ponteiro. Só escreve duas
   * variáveis no cartão sob o mouse: quem desenha é o CSS.
   */
  acenderVidro(e: PointerEvent): void {
    const alvo = (e.target as Element | null)?.closest?.('.vidro') as HTMLElement | null;
    if (!alvo) return;
    const r = alvo.getBoundingClientRect();
    alvo.style.setProperty('--mx', `${e.clientX - r.left}px`);
    alvo.style.setProperty('--my', `${e.clientY - r.top}px`);
  }

  private auth = inject(AuthService);
  /** As variáveis da amostra de mensagem, iguais às da tela de mensagens. */
  readonly variaveis = ['{nome_cliente}', '{valor_parcela}', '{data_vencimento}'];
  readonly recursos = RECURSOS;
  readonly passos = PASSOS;
  /** Atualiza sozinho na virada do ano. */
  readonly ano = new Date().getFullYear();

  entrar(): void {
    this.auth.entrarComGoogle();
  }
}
