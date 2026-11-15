import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin } from 'rxjs';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import {
  LinhaDoTempo, MonitoramentoService, Periodo, PontoTempo, VisaoGeral,
} from '../../core/monitoramento.service';
import {
  formatarDiaHora, formatarHora, formatarMs, formatarNumero, formatarTempoNoAr,
} from '../../core/monitoramento-formatos';

/** Medidas do desenho do gráfico, em unidades do viewBox. */
const L = 1000;
const A = 250;
const M = { esq: 44, dir: 52, cima: 18, baixo: 30 };

interface Grafico {
  area: string;
  linha: string;
  latencia: string;
  erros: { x: number; y: number }[];
  lentas: { x: number; y: number }[];
  eixoX: { x: number; rotulo: string }[];
  eixoEsq: { y: number; rotulo: string }[];
  eixoDir: { y: number; rotulo: string }[];
}

@Component({
  selector: 'app-aba-visao-geral',
  standalone: true,
  imports: [MatIconModule, EsqueletoComponent, EstadoErroComponent],
  template: `
    @if (carregando()) {
      <app-esqueleto tipo="blocos" quantidade="4" />
    } @else if (erro()) {
      <app-estado-erro (aoTentar)="carregar()" />
    } @else {
      @if (v(); as v) {
      <section class="kpis">
        <div class="kpi destaque">
          <span class="kpi-rotulo">Requisições</span>
          <strong class="kpi-valor">{{ numero(v.total) }}</strong>
          <span class="kpi-nota">no período escolhido</span>
        </div>
        <div class="kpi" [class.ruim]="v.erros > 0">
          <span class="kpi-rotulo"><mat-icon>error_outline</mat-icon> Erros do servidor</span>
          <strong class="kpi-valor">{{ numero(v.erros) }}</strong>
          <span class="kpi-nota">{{ porcento(v.taxa_erro) }} do total</span>
        </div>
        <div class="kpi" [class.atento]="v.lentas > 0">
          <span class="kpi-rotulo"><mat-icon>hourglass_bottom</mat-icon> Requisições lentas</span>
          <strong class="kpi-valor">{{ numero(v.lentas) }}</strong>
          <span class="kpi-nota">acima de 2 segundos</span>
        </div>
        <div class="kpi">
          <span class="kpi-rotulo"><mat-icon>timer</mat-icon> Tempo médio</span>
          <strong class="kpi-valor">{{ ms(v.latencia_media_ms) }}</strong>
          <span class="kpi-nota">de resposta da API</span>
        </div>
      </section>

      <section class="faixa-servidor" aria-label="Servidor">
        <span><mat-icon>schedule</mat-icon> No ar há <b>{{ tempoNoAr(v.tempo_no_ar_s) }}</b></span>
        @if (v.memoria_mb !== null) {
          <span><mat-icon>memory</mat-icon> Memória deste processo <b>{{ v.memoria_mb }} MB</b></span>
        }
        <span><mat-icon>code</mat-icon> Python <b>{{ v.python }}</b></span>
        <span><mat-icon>history</mat-icon> Guardado por <b>{{ v.retencao_dias }} dias</b></span>
        @if (v.descartadas > 0) {
          <span class="aviso"><mat-icon>warning</mat-icon> <b>{{ v.descartadas }}</b> registros perdidos num pico</span>
        }
      </section>

      @if (lt(); as lt) {
        <section class="cartao-mon">
          <div class="topo-cartao">
            <h3>Requisições por {{ lt.passo }}</h3>
            <div class="fatos">
              @if (lt.pico) {
                <span>Pico de <b>{{ numero(lt.pico.total) }}</b> em {{ diaHora(lt.pico.inicio) }}</span>
              }
              @if (lt.tendencia_pct !== null) {
                <span>Segunda metade do período: <b>{{ tendencia(lt.tendencia_pct) }}</b></span>
              }
            </div>
          </div>

          <div class="legenda">
            <span><i class="cor req"></i> Requisições</span>
            <span><i class="cor lat"></i> Tempo médio</span>
            <span><i class="cor err"></i> Erros</span>
            <span><i class="cor len"></i> Lentas</span>
          </div>

          @if (g(); as g) {
            <svg class="grafico" [attr.viewBox]="'0 0 ' + largura + ' ' + altura" role="img"
                 [attr.aria-label]="'Requisições por ' + lt.passo + ' no período'">
              @for (t of g.eixoEsq; track t.y) {
                <line class="grade" [attr.x1]="margem.esq" [attr.x2]="largura - margem.dir" [attr.y1]="t.y" [attr.y2]="t.y" />
                <text class="eixo" [attr.x]="margem.esq - 8" [attr.y]="t.y + 4" text-anchor="end">{{ t.rotulo }}</text>
              }
              @for (t of g.eixoDir; track t.y) {
                <text class="eixo lat" [attr.x]="largura - margem.dir + 8" [attr.y]="t.y + 4">{{ t.rotulo }}</text>
              }
              @for (t of g.eixoX; track t.x) {
                <text class="eixo" [attr.x]="t.x" [attr.y]="altura - 8" text-anchor="middle">{{ t.rotulo }}</text>
              }
              <path class="area" [attr.d]="g.area" />
              <path class="linha" [attr.d]="g.linha" />
              <path class="latencia" [attr.d]="g.latencia" />
              @for (p of g.lentas; track p.x) { <circle class="ponto-lenta" [attr.cx]="p.x" [attr.cy]="p.y" r="4.5" /> }
              @for (p of g.erros; track p.x) { <circle class="ponto-erro" [attr.cx]="p.x" [attr.cy]="p.y" r="4.5" /> }
            </svg>
          }
        </section>
      }
      }
    }
  `,
})
export class AbaVisaoGeralComponent implements OnChanges {
  @Input() periodo: Periodo = '24h';
  @Input() versao = 0;

  private service = inject(MonitoramentoService);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly v = signal<VisaoGeral | null>(null);
  readonly lt = signal<LinhaDoTempo | null>(null);
  readonly g = signal<Grafico | null>(null);

  readonly largura = L;
  readonly altura = A;
  readonly margem = M;

  readonly numero = formatarNumero;
  readonly ms = formatarMs;
  readonly tempoNoAr = formatarTempoNoAr;
  readonly diaHora = formatarDiaHora;

  ngOnChanges(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    forkJoin({ v: this.service.visaoGeral(this.periodo), lt: this.service.linhaDoTempo(this.periodo) })
      .subscribe({
        next: ({ v, lt }) => {
          this.v.set(v);
          this.lt.set(lt);
          this.g.set(lt.pontos.length ? desenhar(lt) : null);
          this.carregando.set(false);
        },
        error: () => { this.carregando.set(false); this.erro.set(true); },
      });
  }

  porcento(taxa: number): string {
    return `${(taxa * 100).toFixed(2).replace('.', ',')}%`;
  }

  tendencia(pct: number): string {
    if (pct === 0) return 'igual à primeira';
    return `${Math.abs(pct).toFixed(0)}% ${pct > 0 ? 'a mais' : 'a menos'}`;
  }
}

/** Arredonda para cima até um número "redondo" (1, 2, 5 vezes 10^n). */
function teto(valor: number): number {
  if (valor <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(valor));
  for (const m of [1, 2, 5, 10]) if (valor <= m * base) return m * base;
  return 10 * base;
}

function desenhar(lt: LinhaDoTempo): Grafico {
  const pts = lt.pontos;
  const larguraUtil = L - M.esq - M.dir;
  const alturaUtil = A - M.cima - M.baixo;
  const maxReq = teto(Math.max(...pts.map((p) => p.total)));
  const maxLat = teto(Math.max(...pts.map((p) => p.media_ms)));
  const x = (i: number) => M.esq + (pts.length === 1 ? larguraUtil / 2 : (i / (pts.length - 1)) * larguraUtil);
  const yReq = (n: number) => M.cima + alturaUtil - (n / maxReq) * alturaUtil;
  const yLat = (n: number) => M.cima + alturaUtil - (n / maxLat) * alturaUtil;
  const base = M.cima + alturaUtil;

  const linha = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${yReq(p.total).toFixed(1)}`).join(' ');
  const area = `${linha} L${x(pts.length - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`;
  const latencia = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${yLat(p.media_ms).toFixed(1)}`).join(' ');

  const marcar = (filtro: (p: PontoTempo) => boolean, altura: number) =>
    pts.map((p, i) => ({ p, i })).filter(({ p }) => filtro(p)).map(({ i }) => ({ x: x(i), y: altura }));

  const passos = Math.max(1, Math.round(pts.length / 6));
  const eixoX = pts
    .map((p, i) => ({ i, p }))
    .filter(({ i }) => i % passos === 0)
    .map(({ i, p }) => ({
      x: x(i),
      rotulo: lt.passo === 'hora'
        ? formatarHora(p.inicio)
        : new Date(p.inicio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    }));
  const marcasY = [0, 0.25, 0.5, 0.75, 1];

  return {
    area, linha, latencia,
    erros: marcar((p) => p.erros > 0, M.cima + 2),
    lentas: marcar((p) => p.lentas > 0, M.cima + 14),
    eixoX,
    eixoEsq: marcasY.map((f) => ({ y: yReq(maxReq * f), rotulo: formatarNumero(Math.round(maxReq * f)) })),
    eixoDir: marcasY.map((f) => ({ y: yLat(maxLat * f), rotulo: formatarMs(maxLat * f) })),
  };
}
