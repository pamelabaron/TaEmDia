import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';
import { MonitoramentoService, Periodo, VitalAgrupado } from '../../core/monitoramento.service';
import { formatarMs, formatarNumero } from '../../core/monitoramento-formatos';
import { NomeMetrica, notaDaMetrica } from '../../core/web-vitals';

/** O que cada métrica mede, em português. */
const SIGNIFICADO: Record<string, string> = {
  LCP: 'Tempo até o maior conteúdo aparecer',
  INP: 'Demora para reagir a um clique (aproximado)',
  CLS: 'Quanto a tela "pula" enquanto carrega',
  FCP: 'Tempo até aparecer a primeira coisa',
  TTFB: 'Tempo até o servidor começar a responder',
};
const NOTA: Record<string, string> = { good: 'Bom', 'needs-improvement': 'Atenção', poor: 'Ruim' };
const CLASSE: Record<string, string> = { good: 'saudavel', 'needs-improvement': 'atencao', poor: 'critico' };

@Component({
  selector: 'app-aba-web-vitals',
  standalone: true,
  imports: [EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent],
  template: `
    @if (carregando()) {
      <app-esqueleto quantidade="6" />
    } @else if (erro()) {
      <app-estado-erro (aoTentar)="carregar()" />
    } @else {
      <section class="cartao-mon">
        <h3>Velocidade das telas no navegador</h3>
        <p class="ajuda">Medido no aparelho de quem usa. O valor é o p75: 3 de cada 4 visitas foram tão rápidas ou mais.</p>
        @if (itens().length === 0) {
          <app-estado-vazio titulo="Nenhuma medição ainda"
            texto="As telas mandam a medição quando a pessoa sai delas. Abra algumas telas e volte aqui." />
        } @else {
          <div class="tabela-rolavel">
            <table class="tabela-mon">
              <thead>
                <tr><th>Métrica</th><th>Tela</th><th class="num">p75</th><th class="num">Medições</th>
                    <th>Distribuição</th><th>Situação</th></tr>
              </thead>
              <tbody>
                @for (v of itens(); track v.nome + v.pagina) {
                  <tr>
                    <td><b>{{ v.nome }}</b><br /><span class="ajuda">{{ significado(v.nome) }}</span></td>
                    <td class="mono">{{ v.pagina || '/' }}</td>
                    <td class="num forte">{{ valor(v) }}</td>
                    <td class="num">{{ numero(v.amostras) }}</td>
                    <td>
                      <span class="distribuicao" [attr.aria-label]="v.boas + ' boas, ' + v.medias + ' em atenção, ' + v.ruins + ' ruins'">
                        <i class="d-boa" [style.flex-grow]="v.boas"></i>
                        <i class="d-media" [style.flex-grow]="v.medias"></i>
                        <i class="d-ruim" [style.flex-grow]="v.ruins"></i>
                      </span>
                    </td>
                    <td><span class="pilula saude-{{ classe(v) }}">{{ nota(v) }}</span></td>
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
export class AbaWebVitalsComponent implements OnChanges {
  @Input() periodo: Periodo = '24h';
  @Input() versao = 0;

  private service = inject(MonitoramentoService);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly itens = signal<VitalAgrupado[]>([]);
  readonly numero = formatarNumero;

  ngOnChanges(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.service.webVitals(this.periodo).subscribe({
      next: (i) => { this.itens.set(i); this.carregando.set(false); },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  significado(nome: string): string { return SIGNIFICADO[nome] ?? ''; }
  valor(v: VitalAgrupado): string {
    return v.nome === 'CLS' ? v.p75.toFixed(3).replace('.', ',') : formatarMs(v.p75);
  }
  private notaDe(v: VitalAgrupado): string { return notaDaMetrica(v.nome as NomeMetrica, v.p75); }
  nota(v: VitalAgrupado): string { return NOTA[this.notaDe(v)]; }
  classe(v: VitalAgrupado): string { return CLASSE[this.notaDe(v)]; }
}
