import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/** Qual mini tela do sistema acompanha o slide. */
export type Visual = 'carteira' | 'mensagem' | 'resumo' | 'indicadores';

export interface Slide { icone: string; titulo: string; texto: string; visual: Visual; }

/** Os recursos apresentados na página de entrada, no tom do pôster. */
export const SLIDES: Slide[] = [
  {
    icone: 'groups',
    titulo: 'Gestão da carteira de clientes',
    texto: 'Centralize o cadastro de clientes, vendas e vencimentos, à vista ou parcelados, em um único sistema.',
    visual: 'carteira',
  },
  {
    icone: 'send',
    titulo: 'Cobrança automática pelo WhatsApp',
    texto: 'No vencimento, a cobrança é enviada automaticamente pelo WhatsApp do próprio vendedor, em horário comercial.',
    visual: 'mensagem',
  },
  {
    icone: 'summarize',
    titulo: 'Resumo diário',
    texto: 'Ao final do dia, o vendedor recebe um resumo consolidado das cobranças realizadas e das respostas dos clientes.',
    visual: 'resumo',
  },
  {
    icone: 'insights',
    titulo: 'Indicadores e ranking',
    texto: 'O painel apresenta valores em aberto, inadimplência e montante recebido, e o ranking classifica os clientes pelo comportamento de pagamento.',
    visual: 'indicadores',
  },
];

/** Tempo de cada slide na tela. Com seis, e depois quatro e meio, a troca parecia parada. */
export const INTERVALO_MS = 3500;

/** Distância mínima do gesto de deslizar. Abaixo disso é um toque comum. */
const DESLIZE_MINIMO = 40;

/** Onde a luz de fundo fica em cada slide: ela acompanha a troca. */
const LUZ = ['-22%', '18%', '-8%', '24%'];

/** Altura das barras do gráfico de exemplo, em porcentagem. */
const BARRAS = [38, 52, 44, 68, 60, 86];

/**
 * Carrossel dos recursos, logo abaixo da capa.
 *
 * Cada slide traz, ao lado do texto, uma mini tela do próprio sistema, para o
 * recurso ser visto e não só descrito. Os slides ficam empilhados no mesmo
 * lugar e trocam por opacidade: a altura do bloco é a do slide mais alto e a
 * página não pula quando o texto muda de tamanho.
 *
 * A bolinha do slide atual vira uma barra que enche até a próxima troca, e
 * mostra que o carrossel está andando. Para só com o foco do teclado dentro,
 * para quem navega pelas setas não perder o slide. Com o mouse em cima ele
 * continua: parado ali, parecia travado. Nunca passa sozinho para quem pediu
 * menos movimento.
 */
@Component({
  selector: 'app-carrossel',
  standalone: true,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <section class="carrossel" [class.parado]="!andando()"
             aria-roledescription="carrossel" aria-label="Recursos do TáEmDia"
             (focusin)="pausar(true)" (focusout)="pausar(false)"
             (pointerdown)="inicioToque($event)" (pointerup)="fimToque($event)">
      <div class="brilho" aria-hidden="true"
           [style.transform]="'translate3d(' + luz[atual()] + ', 0, 0)'"></div>

      <button mat-icon-button class="seta anterior" type="button" aria-label="Recurso anterior" (click)="anterior()">
        <mat-icon>chevron_left</mat-icon>
      </button>

      <div class="palco" [attr.aria-live]="automatico() ? 'off' : 'polite'">
        @for (s of slides; track s.titulo; let i = $index) {
          <article class="slide" [class.ativo]="i === atual()"
                   aria-roledescription="slide" [attr.aria-label]="(i + 1) + ' de ' + slides.length"
                   [attr.aria-hidden]="i !== atual()">
            <div class="texto">
              <span class="icone" aria-hidden="true"><mat-icon>{{ s.icone }}</mat-icon></span>
              <h2>{{ s.titulo }}</h2>
              <p>{{ s.texto }}</p>
            </div>

            <div class="visual" aria-hidden="true">
              <div class="tela">
                @switch (s.visual) {
                  @case ('carteira') {
                    <div class="tela-topo">Clientes</div>
                    <div class="linha"><span class="avatar">AS</span><span class="nome">Ana Souza</span>
                      <span class="valor">R$ 320,00</span><span class="estado pago">Em dia</span></div>
                    <div class="linha"><span class="avatar">CL</span><span class="nome">Carlos Lima</span>
                      <span class="valor">R$ 150,00</span><span class="estado pendente">Pendente</span></div>
                    <div class="linha"><span class="avatar">JR</span><span class="nome">Joana Reis</span>
                      <span class="valor">R$ 90,00</span><span class="estado atraso">Em atraso</span></div>
                  }
                  @case ('mensagem') {
                    <div class="tela-topo"><span class="online"></span> Ana Souza</div>
                    <div class="msg">Olá, Ana! A parcela de <strong>R$ 150,00</strong> vence hoje.
                      <span class="hora">09:00 <mat-icon>done_all</mat-icon></span></div>
                    <div class="msg resposta">Já paguei, obrigada!</div>
                  }
                  @case ('resumo') {
                    <div class="tela-topo">Resumo do dia</div>
                    <div class="item"><span class="item-icone"><mat-icon>send</mat-icon></span>
                      <span>Cobranças enviadas</span><strong>12</strong></div>
                    <div class="item"><span class="item-icone"><mat-icon>payments</mat-icon></span>
                      <span>Pagamentos informados</span><strong>5</strong></div>
                    <div class="item"><span class="item-icone"><mat-icon>forum</mat-icon></span>
                      <span>Respostas recebidas</span><strong>3</strong></div>
                  }
                  @case ('indicadores') {
                    <div class="tela-topo">Recebido no mês</div>
                    <div class="montante">R$ 4.820,00</div>
                    <div class="barras">
                      @for (h of barras; track $index) {
                        <span class="barra" [style.height.%]="h"></span>
                      }
                    </div>
                  }
                }
              </div>
            </div>
          </article>
        }
      </div>

      <button mat-icon-button class="seta proximo" type="button" aria-label="Próximo recurso" (click)="proximo()">
        <mat-icon>chevron_right</mat-icon>
      </button>

      <div class="bolinhas">
        @for (s of slides; track s.titulo; let i = $index) {
          <button type="button" class="bolinha" [class.ativa]="i === atual()"
                  [attr.aria-current]="i === atual()" [attr.aria-label]="'Ir para ' + s.titulo"
                  (click)="irPara(i)">
            <span class="pilula">
              @if (i === atual() && andando()) {
                <span class="progresso" [style.animation-duration.ms]="intervalo"></span>
              }
            </span>
          </button>
        }
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .carrossel {
      position: relative; isolation: isolate;
      display: grid; grid-template-columns: auto minmax(0, 1fr) auto;
      grid-template-areas: "anterior palco proximo" ". bolinhas .";
      align-items: center; column-gap: 20px; row-gap: 36px;
      max-width: 1140px; margin: 0 auto; padding: 72px 28px 88px;
      touch-action: pan-y;
    }

    /* A luz atrás do carrossel muda de lugar a cada slide, devagar. É o que
       faz a troca parecer um acontecimento da página, e não só do texto. */
    .brilho {
      position: absolute; z-index: -1; pointer-events: none;
      left: 50%; top: 50%; width: 44rem; height: 26rem;
      margin: -13rem 0 0 -22rem;
      background: radial-gradient(closest-side, rgba(149, 96, 232, 0.24), rgba(149, 96, 232, 0.08) 55%, transparent);
      filter: blur(30px);
      transition: transform 1.6s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .anterior { grid-area: anterior; }
    .proximo { grid-area: proximo; }
    .palco { grid-area: palco; display: grid; }

    /* O slide que sai some rápido; o que entra espera ele sumir. Quem dá vida
       à chegada são as peças de dentro, cada uma no seu tempo. */
    .slide {
      grid-area: 1 / 1;
      display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 56px; align-items: center;
      opacity: 0; visibility: hidden;
      transition: opacity 0.22s ease-in, visibility 0s linear 0.22s;
    }
    .slide.ativo {
      opacity: 1; visibility: visible;
      transition: opacity 0.3s ease-out 0.18s, visibility 0s;
    }

    .icone {
      display: inline-grid; place-items: center; width: 56px; height: 56px;
      border-radius: 16px; margin-bottom: 20px;
      background: linear-gradient(150deg, rgba(201, 169, 255, 0.22), rgba(201, 169, 255, 0.06));
      color: var(--lilas-300);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10), 0 8px 20px -10px rgba(149, 96, 232, 0.7);
    }
    .icone mat-icon { font-size: 28px; width: 28px; height: 28px; }
    h2 {
      font-size: clamp(1.8rem, 3.2vw, 2.6rem); color: var(--texto);
      margin: 0 0 14px; letter-spacing: -0.03em; line-height: 1.08; text-wrap: balance;
    }
    .texto p {
      color: var(--texto-suave); margin: 0; max-width: 30em;
      font-size: 1.06rem; line-height: 1.65; text-wrap: pretty;
    }

    /* A mini tela do sistema. Mesmo vidro do celular da capa, para as duas
       parecerem da mesma família. */
    .visual { display: flex; justify-content: center; }
    .tela {
      position: relative; width: 100%; max-width: 380px; text-align: left;
      padding: 18px 18px 14px; border-radius: 20px;
      background: linear-gradient(160deg, var(--superficie-2), var(--fundo-800));
      border: 1px solid rgba(201, 169, 255, 0.16);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.08),
        0 2px 4px rgba(8, 5, 12, 0.3),
        0 18px 40px -16px rgba(8, 5, 12, 0.7),
        0 40px 80px -40px rgba(149, 96, 232, 0.45);
    }
    .tela::after {
      content: ""; position: absolute; inset: 0; border-radius: 20px; pointer-events: none;
      background: linear-gradient(152deg, rgba(255, 255, 255, 0.06) 0%, rgba(255, 255, 255, 0) 40%);
    }
    .tela-topo {
      display: flex; align-items: center; gap: 8px;
      font-size: 0.8rem; font-weight: 600; color: var(--texto-suave);
      padding-bottom: 12px; margin-bottom: 4px;
      border-bottom: 1px solid rgba(201, 169, 255, 0.12);
    }
    .online { width: 8px; height: 8px; border-radius: 50%; background: var(--sucesso); }

    .linha {
      display: grid; grid-template-columns: 32px minmax(0, 1fr) auto auto;
      align-items: center; gap: 10px; padding: 11px 0;
      font-size: 0.85rem; color: var(--texto);
    }
    .linha + .linha { border-top: 1px solid rgba(201, 169, 255, 0.07); }
    .avatar {
      display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%;
      background: var(--ameixa-800); color: var(--lilas-300); font-size: 0.7rem; font-weight: 700;
    }
    .nome { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .valor { color: var(--texto-suave); font-variant-numeric: tabular-nums; }
    /* No escuro, cor de estado leva texto escuro por cima. */
    .estado {
      font-size: 0.68rem; font-weight: 700; padding: 3px 9px; border-radius: 999px;
      color: var(--fundo-900); white-space: nowrap;
    }
    .estado.pago { background: var(--sucesso); }
    .estado.pendente { background: var(--texto-suave); }
    .estado.atraso { background: var(--alerta); }

    .msg {
      font-size: 0.86rem; line-height: 1.5; color: var(--texto);
      padding: 10px 12px 6px; margin-top: 10px; max-width: 88%;
      background: var(--superficie); border: 1px solid var(--borda);
      border-radius: 14px; border-bottom-left-radius: 4px;
    }
    .hora {
      display: flex; justify-content: flex-end; align-items: center; gap: 3px;
      font-size: 0.68rem; color: var(--texto-suave); margin-top: 2px;
    }
    .hora mat-icon { font-size: 14px; width: 14px; height: 14px; color: var(--lilas-400); }
    .msg.resposta {
      margin-left: auto; width: fit-content; padding: 8px 14px;
      background: var(--ameixa-600); border-color: transparent; color: #fff;
      border-radius: 14px; border-bottom-right-radius: 4px; font-weight: 500;
    }

    .item {
      display: grid; grid-template-columns: 34px minmax(0, 1fr) auto;
      align-items: center; gap: 12px; padding: 10px 0;
      font-size: 0.86rem; color: var(--texto);
    }
    .item + .item { border-top: 1px solid rgba(201, 169, 255, 0.07); }
    .item-icone {
      display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px;
      background: rgba(201, 169, 255, 0.12); color: var(--lilas-300);
    }
    .item-icone mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .item strong { font-size: 1.1rem; color: var(--lilas-300); font-variant-numeric: tabular-nums; }

    .montante {
      font-size: 1.9rem; font-weight: 600; color: var(--texto);
      letter-spacing: -0.03em; margin-top: 10px; font-variant-numeric: tabular-nums;
    }
    .barras { display: flex; align-items: flex-end; gap: 8px; height: 110px; margin-top: 14px; }
    .barra {
      flex: 1; border-radius: 6px 6px 2px 2px; transform-origin: bottom;
      background: linear-gradient(180deg, var(--lilas-500), var(--ameixa-700));
    }
    .barra:last-child { background: linear-gradient(180deg, var(--lilas-300), var(--lilas-600)); }

    /* A chegada do slide. O texto sobe saindo do desfoque, a tela desliza
       da direita, e o conteúdo dela aparece em sequência, como se o sistema
       estivesse sendo usado naquele momento. */
    .slide.ativo .texto > * { animation: surge 0.6s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .slide.ativo .texto > :nth-child(1) { animation-delay: 0.18s; }
    .slide.ativo .texto > :nth-child(2) { animation-delay: 0.25s; }
    .slide.ativo .texto > :nth-child(3) { animation-delay: 0.32s; }
    .slide.ativo .tela { animation: tela-entra 0.75s cubic-bezier(0.16, 1, 0.3, 1) 0.22s both; }
    .slide.ativo .tela > :nth-child(2) { animation: surge 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.45s both; }
    .slide.ativo .tela > :nth-child(3) { animation: surge 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.55s both; }
    .slide.ativo .tela > :nth-child(4) { animation: surge 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.65s both; }
    .slide.ativo .barra { animation: cresce 0.8s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .slide.ativo .barra:nth-child(1) { animation-delay: 0.55s; }
    .slide.ativo .barra:nth-child(2) { animation-delay: 0.61s; }
    .slide.ativo .barra:nth-child(3) { animation-delay: 0.67s; }
    .slide.ativo .barra:nth-child(4) { animation-delay: 0.73s; }
    .slide.ativo .barra:nth-child(5) { animation-delay: 0.79s; }
    .slide.ativo .barra:nth-child(6) { animation-delay: 0.85s; }
    /* Depois de chegar, a tela flutua bem de leve: a página não fica parada. */
    .slide.ativo .visual { animation: flutua 6s ease-in-out 1s infinite; }

    @keyframes surge {
      from { opacity: 0; transform: translateY(12px); filter: blur(4px); }
      to   { opacity: 1; transform: none; filter: none; }
    }
    @keyframes tela-entra {
      from { opacity: 0; transform: translate3d(32px, 6px, 0) scale(0.95) rotate(1.5deg); filter: blur(8px); }
      to   { opacity: 1; transform: none; filter: none; }
    }
    @keyframes cresce {
      from { transform: scaleY(0); }
      to   { transform: none; }
    }
    @keyframes flutua {
      0%, 100% { transform: translateY(0); }
      50%      { transform: translateY(-8px); }
    }

    /* Setas com moldura própria: sem ela sumiam no fundo. Ao passar o mouse,
       a flecha anda para o lado que aponta. */
    .seta {
      color: var(--texto-suave);
      background: rgba(39, 30, 49, 0.6);
      border: 1px solid rgba(201, 169, 255, 0.18);
      transition: color 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
    }
    .seta mat-icon { transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1); }
    .seta:hover { color: var(--texto); background: var(--superficie-2); border-color: rgba(201, 169, 255, 0.45); }
    .anterior:hover mat-icon { transform: translateX(-3px); }
    .proximo:hover mat-icon { transform: translateX(3px); }

    /* A bolinha do slide atual estica e vira uma barra que enche até a
       próxima troca. Estica pelo recorte, e não pela largura, para não
       recalcular o layout a cada quadro. */
    .bolinhas { grid-area: bolinhas; display: flex; justify-content: center; gap: 2px; }
    .bolinha {
      width: 40px; height: 24px; padding: 0; border: 0; background: none; cursor: pointer;
      display: grid; place-items: center; border-radius: 12px;
    }
    .pilula {
      position: relative; overflow: hidden;
      width: 32px; height: 6px; border-radius: 3px;
      background: rgba(201, 169, 255, 0.28);
      clip-path: inset(0 13px round 3px);
      transition: clip-path 0.4s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.2s ease;
    }
    .bolinha:hover .pilula { background: rgba(201, 169, 255, 0.5); }
    .bolinha.ativa .pilula { clip-path: inset(0 0 round 3px); }
    /* Parado (foco do teclado dentro, ou menos movimento pedido), a barra fica acesa
       inteira: mostra o slide atual sem prometer uma troca. */
    .carrossel.parado .bolinha.ativa .pilula { background: var(--lilas-300); }
    .progresso {
      position: absolute; inset: 0; border-radius: 3px;
      background: var(--lilas-300); transform-origin: left;
      animation: enche linear both;
    }
    @keyframes enche {
      from { transform: scaleX(0); }
      to   { transform: none; }
    }
    .bolinha:focus-visible { outline: 2px solid var(--lilas-300); outline-offset: 2px; }
    @media (pointer: coarse) { .bolinha { width: 44px; height: 44px; } }

    @media (max-width: 760px) {
      .carrossel {
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas: "palco palco palco" "anterior bolinhas proximo";
        padding: 52px 16px 60px; row-gap: 28px; column-gap: 8px;
      }
      .slide { grid-template-columns: minmax(0, 1fr); gap: 32px; text-align: center; }
      .texto p { margin: 0 auto; }
      .tela { max-width: 340px; }
      .brilho { width: 30rem; margin-left: -15rem; }
    }

    /* Menos movimento pedido: as peças aparecem no lugar, sem deslizar nem
       flutuar. A troca continua por opacidade, que não desloca nada. */
    @media (prefers-reduced-motion: reduce) {
      .slide.ativo .texto > *, .slide.ativo .tela, .slide.ativo .tela > *,
      .slide.ativo .barra, .slide.ativo .visual { animation: none; }
      .brilho, .seta mat-icon, .pilula { transition: none; }
      .anterior:hover mat-icon, .proximo:hover mat-icon { transform: none; }
    }
  `],
})
export class CarrosselComponent implements OnInit, OnDestroy {
  readonly slides = SLIDES;
  readonly intervalo = INTERVALO_MS;
  readonly luz = LUZ;
  readonly barras = BARRAS;
  readonly atual = signal(0);
  /** Passando sozinho? Desligado, o leitor de tela anuncia cada troca. */
  readonly automatico = signal(true);
  readonly pausado = signal(false);
  /** A barra de progresso só aparece quando a troca vai mesmo acontecer. */
  readonly andando = computed(() => this.automatico() && !this.pausado());

  private timer?: ReturnType<typeof setInterval>;
  private toqueX: number | null = null;

  ngOnInit(): void {
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.automatico.set(!reduzir);
    this.ligar();
  }

  ngOnDestroy(): void {
    this.desligar();
  }

  proximo(): void { this.mostrar(this.atual() + 1); }
  anterior(): void { this.mostrar(this.atual() - 1); }
  irPara(i: number): void { this.mostrar(i); }

  pausar(sim: boolean): void {
    this.pausado.set(sim);
    if (sim) this.desligar(); else this.ligar();
  }

  inicioToque(e: PointerEvent): void { this.toqueX = e.clientX; }

  fimToque(e: PointerEvent): void {
    if (this.toqueX === null) return;
    const dx = e.clientX - this.toqueX;
    this.toqueX = null;
    if (Math.abs(dx) < DESLIZE_MINIMO) return;
    if (dx < 0) this.proximo(); else this.anterior();
  }

  /** Troca e recomeça a contagem: quem acabou de escolher um slide tem o tempo todo para ler. */
  private mostrar(i: number): void {
    const n = this.slides.length;
    this.atual.set(((i % n) + n) % n);
    if (!this.pausado()) this.ligar();
  }

  private ligar(): void {
    this.desligar();
    if (!this.andando()) return;
    this.timer = setInterval(() => this.atual.set((this.atual() + 1) % this.slides.length), INTERVALO_MS);
  }

  private desligar(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }
}
