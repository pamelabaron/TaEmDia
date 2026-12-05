import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Dashboard, DashboardService } from '../../core/dashboard.service';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';
import { AvisoWhatsappComponent } from '../../core/aviso-whatsapp.component';
import { formatarDinheiro } from '../../core/dinheiro';

interface Barra { label: string; valor: number; altura: number; }

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    MatCardModule, MatIconModule, MatProgressSpinnerModule, MatButtonModule,
    EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent, AvisoWhatsappComponent,
  ],
  template: `
    <div class="pagina">
      <div class="cabecalho">
        <h2>Painel</h2>
        <button mat-stroked-button (click)="exportarPdf()" [disabled]="exportando()">
          <mat-icon>picture_as_pdf</mat-icon> Exportar PDF
        </button>
      </div>

      <!-- Fora dos estados de carga: vale mesmo sem venda nenhuma (RF28). -->
      <app-aviso-whatsapp />

      @if (erro()) {
        <app-estado-erro
          titulo="Não deu para carregar os números"
          texto="Pode ter sido a conexão. Nenhum pagamento ou parcela se perdeu."
          (aoTentar)="carregar()" />
      } @else if (carregando()) {
        <app-esqueleto tipo="blocos" quantidade="4" rotulo="Calculando seus números" />
      } @else if (semMovimento()) {
        <app-estado-vazio
          titulo="Ainda não há o que somar"
          texto="Este painel mostra quanto você tem a receber, quanto já entrou
                 no mês e quanto está em atraso. Os números aparecem quando a
                 primeira venda for registrada."
          acao="Ir para os clientes"
          (aoAgir)="irParaClientes()" />
      } @else {
        @if (dados(); as d) {
        <div class="kpis">
          <mat-card class="kpi receber">
            <span class="rotulo">Total a receber</span>
            <span class="valor">{{ dinheiro(d.total_a_receber) }}</span>
          </mat-card>
          <mat-card class="kpi recebido">
            <span class="rotulo">Recebido no mês</span>
            <span class="valor">{{ dinheiro(d.recebido_no_mes) }}</span>
          </mat-card>
          <mat-card class="kpi atraso">
            <span class="rotulo">Em atraso</span>
            <span class="valor">{{ dinheiro(d.em_atraso) }}</span>
          </mat-card>
          <mat-card class="kpi inadimplentes">
            <span class="rotulo">Clientes inadimplentes</span>
            <span class="valor">{{ d.clientes_inadimplentes }}</span>
          </mat-card>
        </div>

        <mat-card class="bloco">
          <h3>Recebimentos por mês</h3>
          @if (barras().length === 0) {
            <p class="vazio">Ainda não há pagamentos registrados.</p>
          } @else {
            <div class="grafico">
              @for (b of barras(); track b.label) {
                <div class="coluna">
                  <span class="cifra">{{ dinheiro(b.valor) }}</span>
                  <div class="barra" [style.height.%]="b.altura"></div>
                  <span class="mes">{{ b.label }}</span>
                </div>
              }
            </div>
          }
        </mat-card>

        <mat-card class="bloco">
          <h3>Clientes em atraso</h3>
          @if (d.clientes_em_atraso.length === 0) {
            <p class="vazio">Nenhum cliente em atraso.</p>
          } @else {
            @for (c of d.clientes_em_atraso; track c.id) {
              <div class="linha-atraso clicavel" (click)="abrirPerfil(c.id)">
                <span><mat-icon>person</mat-icon> {{ c.nome }}</span>
                <span class="valor-atraso">{{ dinheiro(c.valor_atrasado) }}</span>
              </div>
            }
          }
        </mat-card>
        }
      }
    </div>
  `,
  styles: [`
    .pagina { max-width: 820px; margin: 0 auto; padding: 16px; }
    /* O espaço embaixo separa o "Exportar PDF" dos cartões. No celular o botão
       desce para a linha de baixo, e sem ele encostava no primeiro cartão. */
    .cabecalho { display: flex; align-items: center; justify-content: space-between;
                 gap: 12px; flex-wrap: wrap; margin-bottom: 24px; }
    .cabecalho h2 { margin: 0; }
    .centro { display: flex; justify-content: center; padding: 32px; }
    /* Quatro caixas de peso igual dizem que os quatro números importam igual.
       "Total a receber" é o que a pessoa abre o sistema para ver: ocupa duas
       colunas e é o único cartão escuro da tela. Os outros três recuam. */
    .kpis { display: grid; gap: var(--vao-dentro); margin-bottom: var(--vao-secao); }

    /* Celular: um embaixo do outro. */
    .kpis { grid-template-columns: 1fr; }

    /* Tablet: 2x2 exatos. Dar a linha inteira ao principal deixaria o quarto
       cartão sozinho ao lado de um vão: órfão numa grade lê como erro. */
    @media (min-width: 620px) {
      .kpis { grid-template-columns: repeat(2, 1fr); }
    }

    /* Computador: os quatro em linha, e o principal mais largo que os demais -
       é a largura, além da cor, que diz qual número manda. */
    @media (min-width: 960px) {
      .kpis { grid-template-columns: 1.5fr 1fr 1fr 1fr; }
      .kpi.receber { grid-column: auto; }
    }

    /* A cor do estado vem de uma luz no canto do cartão e do próprio número,
       não de uma tarja na lateral: a tarja é adesivo colado numa caixa branca,
       a luz pertence à superfície. */
    .kpi {
      display: flex; flex-direction: column; padding: 18px 16px 16px;
      overflow: hidden;
      --tom: var(--verde-800);
      --tom-rgb: 93, 64, 128;
    }
    .kpi::before {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background:
        radial-gradient(14rem 8rem at 100% 0%, rgba(var(--tom-rgb), 0.13), transparent 70%);
    }
    .kpi > * { position: relative; }
    /* Quando o painel abre, um brilho atravessa cada número, um depois do
       outro: chama o olho para o que mudou desde a última visita. */
    .kpi::after {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(105deg, transparent 30%, rgba(255, 255, 255, 0.10) 50%, transparent 70%);
      transform: translateX(-130%);
      animation: varre 1.3s cubic-bezier(0.16, 1, 0.3, 1) 0.6s both;
    }
    .kpi:nth-child(2)::after { animation-delay: 0.72s; }
    .kpi:nth-child(3)::after { animation-delay: 0.84s; }
    .kpi:nth-child(4)::after { animation-delay: 0.96s; }
    @keyframes varre { to { transform: translateX(130%); } }
    @media (prefers-reduced-motion: reduce) { .kpi::after { animation: none; display: none; } }
    .kpi .rotulo { font-size: 0.8rem; color: var(--texto-suave); letter-spacing: 0.01em; }
    .kpi .valor { font-size: 1.5rem; font-weight: 600; margin-top: 4px; color: var(--tom);
                  letter-spacing: -0.02em; }

    /* O principal também é maior, não só mais escuro e mais largo.
       Cor e largura dizem "este é diferente"; tamanho diz "olhe este
       primeiro". Com os quatro números no mesmo corpo, a tela informava
       quatro coisas e não ordenava nenhuma. */
    .kpi.receber .valor {
      /* O mínimo da escala garante a dominância mesmo na tela mais estreita:
         com a medida só em vw, no celular os quatro números voltavam a ficar
         do mesmo tamanho e a hierarquia sumia justamente onde cabe menos
         coisa na tela. */
      font-size: clamp(2.3rem, 5.5vw, 3rem);
      letter-spacing: -0.035em; line-height: 1.05; margin-top: 8px;
    }

    /* O cartão principal: petróleo com o lima acendendo no canto. É a única
       superfície escura do painel. Se houvesse duas, nenhuma seria o destaque. */
    .kpi.receber {
      --tom: var(--lilas-400); --tom-rgb: 201, 169, 255;
      background-color: var(--petroleo-900) !important;
      background-image:
        radial-gradient(18rem 12rem at 108% 118%, rgba(201, 169, 255, 0.42), transparent 64%),
        linear-gradient(148deg, var(--petroleo-800) 0%, var(--petroleo-900) 72%) !important;
      border-color: rgba(201, 169, 255, 0.22) !important;
      border-top-color: rgba(201, 169, 255, 0.34) !important;
      backdrop-filter: none;
      box-shadow:
        inset 0 1px 0 rgba(201, 169, 255, 0.18),
        var(--elev-3) !important;
      padding: 22px 20px 20px;
    }
    .kpi.receber::before { display: none; }
    .kpi.receber .rotulo { color: rgba(255, 255, 255, 0.72); }
    .kpi.receber .valor {
      font-size: 2.1rem; color: var(--lima-400);
      text-shadow: 0 0 30px rgba(201, 169, 255, 0.30);
    }
    .kpi.recebido      { --tom: var(--sucesso);   --tom-rgb: 79, 217, 140; }
    .kpi.atraso        { --tom: var(--alerta);    --tom-rgb: 245, 169, 74; }
    .kpi.inadimplentes { --tom: var(--perigo);    --tom-rgb: 255, 122, 133; }
    .bloco { padding: 18px; margin-bottom: var(--vao-secao); }
    .bloco h3 { margin: 0 0 16px; }
    .grafico { display: flex; align-items: flex-end; gap: 16px; height: 160px; padding-top: 20px; }
    .coluna { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; flex: 1; height: 100%; }
    .cifra { font-size: 0.7rem; color: var(--texto-suave); margin-bottom: 4px; }
    /* Barra com volume: mais clara no topo, como se a luz viesse de cima -
       a mesma direção que as sombras dos cartões pressupõem. */
    .barra {
      width: 70%; max-width: 48px; min-height: 2px;
      border-radius: 6px 6px 2px 2px;
      background-image: linear-gradient(180deg,
        var(--lima-500) 0%, var(--verde-500) 42%, var(--verde-800) 100%);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28),
                  0 2px 6px -2px rgba(39, 26, 56, 0.35);
      transform-origin: bottom;
      /* Sem transição em height: animar altura obriga o navegador a refazer o
         layout a cada quadro. Quem faz a revelação é o scaleY abaixo, que roda
         na placa de vídeo. */
      animation: subir 620ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    @keyframes subir { from { transform: scaleY(0.02); } to { transform: scaleY(1); } }
    @media (prefers-reduced-motion: reduce) { .barra { animation: none; } }
    .mes { font-size: 0.75rem; color: var(--texto-suave); margin-top: 6px; }
    .vazio { color: var(--texto-fraco); }
    .linha-atraso { display: flex; justify-content: space-between; align-items: center; padding: 10px 4px; border-bottom: 1px solid var(--borda); }
    .linha-atraso span { display: flex; align-items: center; gap: 6px; }
    .valor-atraso { color: var(--perigo); font-weight: 500; }
    .clicavel { cursor: pointer; }
  `],
})
export class DashboardComponent implements OnInit {
  private service = inject(DashboardService);
  private router = inject(Router);
  private snack = inject(MatSnackBar);

  readonly dados = signal<Dashboard | null>(null);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly exportando = signal<boolean>(false);

  readonly barras = computed<Barra[]>(() => {
    const d = this.dados();
    if (!d || d.recebimentos_mensais.length === 0) return [];
    const max = Math.max(...d.recebimentos_mensais.map((r) => r.total), 1);
    return d.recebimentos_mensais.map((r) => ({
      label: this.rotuloMes(r.mes),
      valor: r.total,
      altura: (r.total / max) * 100,
    }));
  });

  ngOnInit(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.service.carregar().subscribe({
      next: (d) => { this.dados.set(d); this.carregando.set(false); },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  /** Conta nova: não há venda, pagamento nem atraso. Zero em tudo não é um
   *  painel ruim, é um painel que ainda não tem o que mostrar. */
  readonly semMovimento = computed(() => {
    const d = this.dados();
    if (!d) return false;
    return d.total_a_receber === 0
      && d.recebido_no_mes === 0
      && d.em_atraso === 0
      && d.recebimentos_mensais.length === 0
      && d.clientes_em_atraso.length === 0;
  });

  irParaClientes(): void {
    this.router.navigate(['/clientes']);
  }

  exportarPdf(): void {
    this.exportando.set(true);
    this.service.exportarPdf().subscribe({
      next: (arquivo) => {
        this.exportando.set(false);
        this.baixar(arquivo);
      },
      error: () => {
        this.exportando.set(false);
        this.snack.open('Não deu para gerar o relatório.', 'OK', { duration: 4000 });
      },
    });
  }

  /** Entrega o arquivo ao navegador para download. */
  private baixar(arquivo: Blob): void {
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'taemdia-relatorio.pdf';
    link.click();
    URL.revokeObjectURL(url);
  }

  abrirPerfil(id: string): void { this.router.navigate(['/clientes', id]); }
  readonly dinheiro = formatarDinheiro;
  rotuloMes(m: string): string { const [a, mes] = m.split('-'); return `${MESES[+mes - 1]}/${a.slice(2)}`; }
}
