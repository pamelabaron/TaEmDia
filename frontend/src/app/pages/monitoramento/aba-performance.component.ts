import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin } from 'rxjs';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';
import {
  MonitoramentoService, Periodo, RequisicaoLenta, RotaMedida,
} from '../../core/monitoramento.service';
import {
  formatarDiaHora, formatarMs, formatarNumero, rotuloSaude,
} from '../../core/monitoramento-formatos';

@Component({
  selector: 'app-aba-performance',
  standalone: true,
  imports: [MatIconModule, EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent],
  template: `
    @if (carregando()) {
      <app-esqueleto quantidade="8" />
    } @else if (erro()) {
      <app-estado-erro (aoTentar)="carregar()" />
    } @else {
      <section class="cartao-mon">
        <h3>Tempo de resposta por rota <span class="selo">{{ rotas().length }}</span></h3>
        <p class="ajuda">p50: metade das respostas sai mais rápido que isto. p95 e p99: só 5% e 1% demoram mais.</p>
        @if (rotas().length === 0) {
          <app-estado-vazio titulo="Nenhuma requisição no período"
            texto="Quando alguém usar o sistema, o tempo de cada rota aparece aqui." />
        } @else {
          <div class="tabela-rolavel">
            <table class="tabela-mon">
              <thead>
                <tr><th>Rota</th><th class="num">Requisições</th><th class="num">p50</th><th class="num">p95</th>
                    <th class="num">p99</th><th class="num">Média</th><th class="num">Erros</th><th>Situação</th></tr>
              </thead>
              <tbody>
                @for (r of rotas(); track r.metodo + r.rota) {
                  <tr>
                    <td class="mono"><span class="metodo">{{ r.metodo }}</span> {{ r.rota }}</td>
                    <td class="num">{{ numero(r.total) }}</td>
                    <td class="num">{{ ms(r.p50_ms) }}</td>
                    <td class="num forte">{{ ms(r.p95_ms) }}</td>
                    <td class="num">{{ ms(r.p99_ms) }}</td>
                    <td class="num">{{ ms(r.media_ms) }}</td>
                    <td class="num" [class.txt-perigo]="r.erros > 0">
                      {{ r.erros }}@if (r.erros > 0) { <span class="ajuda"> ({{ porcento(r.taxa_erro) }})</span> }
                    </td>
                    <td><span class="pilula saude-{{ r.saude }}">{{ saude(r.saude) }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="cartao-mon">
        <h3>Requisições mais lentas <span class="selo">acima de 2 s</span></h3>
        @if (lentas().length === 0) {
          <p class="ajuda">Nenhuma requisição passou de 2 segundos no período.</p>
        } @else {
          <div class="tabela-rolavel">
            <table class="tabela-mon">
              <thead><tr><th>Quando</th><th>Rota</th><th class="num">Tempo</th><th>Quem</th><th class="num">Status</th></tr></thead>
              <tbody>
                @for (l of lentas(); track $index) {
                  <tr>
                    <td class="quando">{{ diaHora(l.instante) }}</td>
                    <td class="mono"><span class="metodo">{{ l.metodo }}</span> {{ l.rota }}</td>
                    <td class="num forte txt-alerta">{{ ms(l.duracao_ms) }}</td>
                    <td>{{ l.email ?? 'sem login · ' + l.ip }}</td>
                    <td class="num">{{ l.status }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    }
  `,
})
export class AbaPerformanceComponent implements OnChanges {
  @Input() periodo: Periodo = '24h';
  @Input() versao = 0;

  private service = inject(MonitoramentoService);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly rotas = signal<RotaMedida[]>([]);
  readonly lentas = signal<RequisicaoLenta[]>([]);

  readonly numero = formatarNumero;
  readonly ms = formatarMs;
  readonly diaHora = formatarDiaHora;
  readonly saude = rotuloSaude;

  ngOnChanges(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    forkJoin({ rotas: this.service.rotas(this.periodo), lentas: this.service.lentas(this.periodo) }).subscribe({
      next: ({ rotas, lentas }) => {
        this.rotas.set(rotas);
        this.lentas.set(lentas);
        this.carregando.set(false);
      },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  porcento(t: number): string { return `${(t * 100).toFixed(1).replace('.', ',')}%`; }
}
