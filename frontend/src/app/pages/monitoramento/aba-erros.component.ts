import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';
import { ErroAgrupado, MonitoramentoService, Periodo } from '../../core/monitoramento.service';
import { formatarDiaHora, formatarNumero } from '../../core/monitoramento-formatos';

/** O que cada código de resposta quer dizer, para quem não decorou HTTP. */
const SIGNIFICADO: Record<number, string> = {
  400: 'Pedido com dado inválido',
  401: 'Sem login ou sessão vencida',
  402: 'Assinatura vencida',
  403: 'Sem permissão ou bloqueado',
  404: 'Não encontrado',
  405: 'Ação que a rota não aceita',
  409: 'Conflito (já existe)',
  422: 'Campo fora do formato',
  429: 'Pedidos demais',
  500: 'Erro interno do sistema',
  502: 'Servidor fora do ar',
  503: 'Serviço indisponível',
  504: 'Demorou demais',
};

@Component({
  selector: 'app-aba-erros',
  standalone: true,
  imports: [EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent],
  template: `
    @if (carregando()) {
      <app-esqueleto quantidade="6" />
    } @else if (erro()) {
      <app-estado-erro (aoTentar)="carregar()" />
    } @else {
      <section class="cartao-mon">
        <h3>Respostas com erro <span class="selo">{{ numero(totalAtual()) }}</span></h3>
        <p class="ajuda">Vermelho é falha do sistema (5xx). Laranja é pedido recusado (4xx): às vezes é o normal, como sessão vencida.</p>
        @if (itens().length === 0) {
          <app-estado-vazio titulo="Nenhum erro no período" texto="Tudo o que foi pedido foi atendido." />
        } @else {
          <div class="tabela-rolavel">
            <table class="tabela-mon">
              <thead><tr><th>Rota</th><th>Código</th><th>O que quer dizer</th><th class="num">Vezes</th><th>Última vez</th></tr></thead>
              <tbody>
                @for (e of itens(); track e.metodo + e.rota + e.status) {
                  <tr>
                    <td class="mono"><span class="metodo">{{ e.metodo }}</span> {{ e.rota }}</td>
                    <td><span class="pilula {{ e.status >= 500 ? 'saude-critico' : 'saude-atencao' }}">{{ e.status }}</span></td>
                    <td>{{ significado(e.status) }}</td>
                    <td class="num forte">{{ numero(e.quantidade) }}</td>
                    <td class="quando">{{ diaHora(e.ultima) }}</td>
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
export class AbaErrosComponent implements OnChanges {
  @Input() periodo: Periodo = '24h';
  @Input() versao = 0;
  @Output() total = new EventEmitter<number>();

  private service = inject(MonitoramentoService);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly itens = signal<ErroAgrupado[]>([]);
  readonly totalAtual = signal<number>(0);
  readonly numero = formatarNumero;
  readonly diaHora = formatarDiaHora;

  ngOnChanges(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.service.erros(this.periodo).subscribe({
      next: (r) => {
        this.itens.set(r.itens);
        this.totalAtual.set(r.total);
        this.total.emit(r.total);
        this.carregando.set(false);
      },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  significado(status: number): string {
    return SIGNIFICADO[status] ?? (status >= 500 ? 'Erro do servidor' : 'Pedido recusado');
  }
}
