import { Component, Input, OnChanges, SimpleChanges, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';
import { LinhaJornada, Sessao, montarJornada } from '../../core/jornada';
import { Ator, DetalheAtor, MonitoramentoService, Periodo } from '../../core/monitoramento.service';
import {
  formatarDiaHora, formatarHora, formatarMs, formatarNumero, formatarTempoNoAr,
} from '../../core/monitoramento-formatos';

/** Passo mais lento que isto ganha o tempo ao lado, para chamar atenção. */
const DESTACAR_ACIMA_MS = 1000;

@Component({
  selector: 'app-aba-jornada',
  standalone: true,
  imports: [FormsModule, MatButtonModule, MatIconModule, EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent],
  template: `
    <div class="jornada">
      <aside class="trilho" aria-label="Contas">
        <div class="trilho-topo"><span>Contas</span><span class="ajuda">{{ contas().length }}</span></div>
        <label class="busca-mon">
          <mat-icon>search</mat-icon>
          <input [(ngModel)]="termo" placeholder="Buscar por e-mail" aria-label="Buscar conta por e-mail" />
        </label>
        @if (carregandoContas()) {
          <app-esqueleto quantidade="5" />
        } @else {
          <ul>
            @for (c of contasVisiveis(); track c.vendedor_id) {
              <li>
                <button type="button" class="conta" [class.ativa]="c.vendedor_id === escolhidoAtual()"
                        (click)="escolher(c.vendedor_id!)">
                  <span class="avatar">{{ (c.email ?? '?')[0].toUpperCase() }}</span>
                  <span class="dados">
                    <span class="email">{{ c.email }}</span>
                    <span class="ajuda">{{ numero(c.total) }} req · {{ diaHora(c.ultimo) }}</span>
                  </span>
                </button>
              </li>
            } @empty {
              <li class="ajuda vazio-trilho">Nenhuma conta entrou no período.</li>
            }
          </ul>
        }
      </aside>

      <section class="painel-jornada">
        @if (!escolhidoAtual()) {
          <app-estado-vazio titulo="Escolha uma pessoa"
            texto="O passo a passo dela aparece aqui: telas abertas, o que criou, editou ou apagou, com o horário." />
        } @else if (carregando()) {
          <app-esqueleto quantidade="8" />
        } @else if (erro()) {
          <app-estado-erro (aoTentar)="carregarDetalhe()" />
        } @else {
          <header class="quem-jornada">
            <span class="avatar grande">{{ (contaAtual()?.email ?? '?')[0].toUpperCase() }}</span>
            <div>
              <h3>{{ contaAtual()?.email }}</h3>
              @if (sessoes().length) {
                <span class="ajuda">{{ diaHora(sessoes()[0].inicio) }} até {{ diaHora(sessoes()[sessoes().length - 1].fim) }}</span>
              }
            </div>
          </header>

          <div class="numeros-linha">
            <div><strong>{{ totalAcoes() }}</strong><span>ações</span></div>
            <div><strong>{{ sessoes().length }}</strong><span>sessões</span></div>
            <div><strong [class.txt-perigo]="totalErros() > 0">{{ totalErros() }}</strong><span>com erro</span></div>
            <div><strong>{{ totalSensiveis() }}</strong><span>ações sensíveis</span></div>
          </div>

          @if (detalhe()?.cortado) {
            <p class="nota-mon"><mat-icon inline>info</mat-icon>
              Mostrando as {{ detalhe()!.limite }} ações mais recentes do período: o começo pode ter ficado de fora.</p>
          }

          @if (sessoes().length === 0) {
            <app-estado-vazio titulo="Nenhuma ação no período"
              texto="Esta conta não fez nada neste período. Tente um período maior." />
          }

          @for (s of sessoesInvertidas(); track s.numero) {
            <details class="sessao" [open]="s.numero === sessoes().length">
              <summary>
                <mat-icon class="seta">expand_more</mat-icon>
                <b>Sessão {{ s.numero }}</b>
                <span>{{ diaHora(s.inicio) }} às {{ hora(s.fim) }}</span>
                <span class="selo">{{ duracao(s.duracaoMin) }}</span>
                <span class="ajuda direita">{{ s.acoes }} ações</span>
              </summary>
              <ol class="linha-tempo">
                @for (l of s.linhas; track $index) {
                  <li class="passo sev-{{ l.severidade }}">
                    <span class="hora">{{ hora(l.inicio) }}</span>
                    <span class="marca" aria-hidden="true"></span>
                    <span class="frase">
                      {{ l.frase }}
                      @if (l.vezes > 1) { <span class="selo">{{ l.vezes }}×</span> }
                      <span class="area">{{ l.area }}</span>
                      @if (!l.mapeada) { <span class="selo">rota sem tradução</span> }
                      @if (l.severidade === 'erro' || l.severidade === 'aviso') {
                        <span class="selo sev">{{ l.passos[l.passos.length - 1].status }}</span>
                      }
                      @if (l.vezes > 1) {
                        <button type="button" class="detalhar" (click)="alternar(l)">
                          {{ abertas().has(l) ? 'ocultar' : 'ver cada uma' }}
                        </button>
                      }
                    </span>
                    @if (l.duracao_ms > destacarAcima) {
                      <span class="lento"><mat-icon inline>hourglass_bottom</mat-icon> {{ ms(l.duracao_ms) }}</span>
                    }
                    @if (abertas().has(l)) {
                      <ul class="batidas">
                        @for (p of l.passos; track $index) {
                          <li>{{ hora(p.instante) }} · {{ p.metodo }} {{ p.rota }} · {{ p.status }} · {{ ms(p.duracao_ms) }}</li>
                        }
                      </ul>
                    }
                  </li>
                }
              </ol>
            </details>
          }
        }
      </section>
    </div>
  `,
})
export class AbaJornadaComponent implements OnChanges {
  @Input() periodo: Periodo = '24h';
  @Input() versao = 0;
  /** Conta já escolhida (vinda do botão "Jornada" da aba Identidades). */
  @Input() escolhido: string | null = null;

  private service = inject(MonitoramentoService);
  readonly carregandoContas = signal<boolean>(true);
  readonly carregando = signal<boolean>(false);
  readonly erro = signal<boolean>(false);
  readonly contas = signal<Ator[]>([]);
  readonly escolhidoAtual = signal<string | null>(null);
  readonly detalhe = signal<DetalheAtor | null>(null);
  readonly sessoes = signal<Sessao[]>([]);
  readonly abertas = signal<Set<LinhaJornada>>(new Set());
  private termoAtual = signal<string>('');

  readonly destacarAcima = DESTACAR_ACIMA_MS;
  readonly numero = formatarNumero;
  readonly hora = formatarHora;
  readonly diaHora = formatarDiaHora;
  readonly ms = formatarMs;

  get termo(): string { return this.termoAtual(); }
  set termo(t: string) { this.termoAtual.set(t); }

  readonly contasVisiveis = computed(() => {
    const t = this.termoAtual().trim().toLowerCase();
    return this.contas().filter((c) => !t || (c.email ?? '').toLowerCase().includes(t));
  });
  readonly contaAtual = computed(() => this.contas().find((c) => c.vendedor_id === this.escolhidoAtual()) ?? null);
  /** A sessão mais recente primeiro: é a que mais se procura. */
  readonly sessoesInvertidas = computed(() => [...this.sessoes()].reverse());
  readonly totalAcoes = computed(() => this.sessoes().reduce((n, s) => n + s.acoes, 0));
  readonly totalErros = computed(() => this.linhas().filter((l) => l.severidade === 'erro' || l.severidade === 'aviso')
    .reduce((n, l) => n + l.vezes, 0));
  readonly totalSensiveis = computed(() => this.linhas().filter((l) => l.severidade === 'sensivel').length);
  private linhas = computed(() => this.sessoes().flatMap((s) => s.linhas));

  ngOnChanges(mudancas: SimpleChanges): void {
    if (mudancas['escolhido'] && this.escolhido) this.escolhidoAtual.set(this.escolhido);
    this.carregarContas();
    if (this.escolhidoAtual()) this.carregarDetalhe();
  }

  carregarContas(): void {
    this.carregandoContas.set(true);
    this.service.atores(this.periodo).subscribe({
      next: (atores) => {
        this.contas.set(atores.filter((a) => a.vendedor_id));
        this.carregandoContas.set(false);
      },
      error: () => { this.contas.set([]); this.carregandoContas.set(false); },
    });
  }

  escolher(vendedorId: string): void {
    this.escolhidoAtual.set(vendedorId);
    this.carregarDetalhe();
  }

  carregarDetalhe(): void {
    const id = this.escolhidoAtual();
    if (!id) return;
    this.carregando.set(true);
    this.erro.set(false);
    this.abertas.set(new Set());
    this.service.ator(this.periodo, { vendedor_id: id }).subscribe({
      next: (d) => {
        this.detalhe.set(d);
        this.sessoes.set(montarJornada(d.passos));
        this.carregando.set(false);
      },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  /** "menos de 1 min", "25 min", "14h 50min". */
  duracao(min: number): string {
    return formatarTempoNoAr(min * 60);
  }

  alternar(l: LinhaJornada): void {
    this.abertas.update((s) => {
      const nova = new Set(s);
      if (nova.has(l)) nova.delete(l);
      else nova.add(l);
      return nova;
    });
  }
}
