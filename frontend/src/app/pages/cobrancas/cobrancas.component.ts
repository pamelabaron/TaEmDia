import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CobrancaLog, CobrancasService } from '../../core/cobrancas.service';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';

type Periodo = 'hoje' | 'semana' | 'mes';

const ROTULO_TIPO: Record<string, string> = {
  lembrete: 'Lembrete',
  vencimento: 'Vence hoje',
  atraso: 'Atraso',
  manual: 'Manual',
  resumo: 'Resumo no WhatsApp',
  resumo_email: 'Resumo por e-mail',
};

const ICONE_TIPO: Record<string, string> = { resumo: 'summarize', resumo_email: 'mail' };

/** Situação da mensagem. "descartada" é a que esperava na fila e deixou de
 *  fazer sentido (a parcela foi paga, a venda cancelada, o dia virou). Antes
 *  ela caía no "Na fila" e prometia um envio que nunca ia acontecer. */
const ROTULO_STATUS: Record<string, string> = {
  enviado: 'Enviada',
  pendente: 'Na fila',
  descartada: 'Não enviada',
};

@Component({
  selector: 'app-cobrancas',
  standalone: true,
  imports: [
    EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent,
    MatCardModule, MatButtonModule, MatIconModule, MatTabsModule, MatProgressSpinnerModule,
  ],
  template: `
    <div class="pagina">
      <h2>Cobranças</h2>
      <p class="ajuda">Tudo o que o sistema já mandou para os seus clientes.</p>

      <mat-tab-group (selectedTabChange)="trocarPeriodo($event.index)">
        <mat-tab label="Hoje"></mat-tab>
        <mat-tab label="Semana"></mat-tab>
        <mat-tab label="Mês"></mat-tab>
      </mat-tab-group>

      @if (erro()) {
        <app-estado-erro
          titulo="Não deu para carregar o histórico"
          texto="Pode ter sido a conexão. As cobranças que o sistema enviou
                 continuam registradas."
          (aoTentar)="carregar()" />
      } @else if (carregando()) {
        <app-esqueleto quantidade="4" rotulo="Carregando as cobranças" />
      } @else if (logs().length === 0) {
        <app-estado-vazio
          titulo="Nenhuma cobrança neste período"
          texto="Aqui fica o registro de cada mensagem que o sistema enviou, com
                 o que foi dito e se chegou. Troque o período acima para ver
                 outro intervalo."
          acao="Ver o mês inteiro"
          (aoAgir)="verOMes()" />
      } @else {
        @for (l of logs(); track l.id) {
          <mat-card class="item">
            <div class="topo">
              <span class="cliente" (click)="abrirPerfil(l)">
                <mat-icon inline>{{ icone(l.tipo) }}</mat-icon>
                {{ l.cliente_nome }}
              </span>
              <span class="direita">
                <span class="etiqueta" [class]="'tipo-' + l.tipo">{{ rotulo(l.tipo) }}</span>
                @if (l.simulada && l.status === 'enviado') {
                  <span class="status status-simulada"
                        title="Modo simulador: a mensagem foi registrada, mas não foi enviada pelo WhatsApp.">Simulada</span>
                } @else {
                  <span class="status" [class]="'status-' + l.status">{{ rotuloStatus(l.status) }}</span>
                }
              </span>
            </div>
            <p class="mensagem">{{ l.conteudo }}</p>
            <span class="data">{{ formatarData(l.criado_em) }}</span>
          </mat-card>
        }
      }
    </div>
  `,
  styles: [`
    .pagina { max-width: 760px; margin: 0 auto; padding: 16px; }
    .ajuda { color: var(--texto-suave); margin-bottom: 8px; }
    .centro { display: flex; justify-content: center; padding: 32px; }
    .vazio { text-align: center; color: var(--texto-fraco); padding: 32px; }
    .item { padding: 14px 16px; margin: 12px 0; }
    .topo { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .cliente { font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 6px; }

    .direita { display: flex; align-items: center; gap: 8px; }
    .etiqueta { font-size: 0.7rem; padding: 2px 8px; border-radius: 10px; background: var(--borda); color: var(--texto); }
    .tipo-atraso { background: var(--perigo-bg); color: var(--perigo); }
    .tipo-lembrete { background: var(--info-bg); color: var(--lilas-300); }
    .tipo-vencimento { background: var(--alerta-bg); color: var(--alerta); }
    .tipo-manual { background: rgba(201, 169, 255, 0.10); color: var(--lilas-300); }
    .tipo-resumo, .tipo-resumo_email { background: var(--sucesso-bg); color: var(--sucesso); }
    .status { font-size: 0.75rem; color: var(--alerta); }
    .status-enviado { color: var(--sucesso); }
    .status-simulada { color: var(--neutro); }
    /* Cinza neutro: não é erro a corrigir nem envio a esperar. */
    .status-descartada { color: var(--neutro); }
    .mensagem { white-space: pre-wrap; color: var(--texto); font-size: 0.88rem; margin: 8px 0 4px; }
    .data { font-size: 0.72rem; color: var(--texto-fraco); }
  `],
})
export class CobrancasComponent implements OnInit {
  private service = inject(CobrancasService);
  private router = inject(Router);
  private snack = inject(MatSnackBar);

  readonly logs = signal<CobrancaLog[]>([]);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  private periodo: Periodo = 'hoje';

  ngOnInit(): void { this.carregar(); }

  trocarPeriodo(indice: number): void {
    this.periodo = (['hoje', 'semana', 'mes'] as Periodo[])[indice] ?? 'hoje';
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.service.listar(this.periodo).subscribe({
      next: (lista) => { this.logs.set(lista); this.carregando.set(false); },
      // Sem tarja: a falha fica na tela, no lugar da lista, com saída.
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  /** Atalho da tela vazia: o período mais largo é o que tem mais chance de
   *  ter alguma coisa para mostrar. */
  verOMes(): void {
    this.periodo = 'mes';
    this.carregar();
  }

  abrirPerfil(l: CobrancaLog): void {
    if (l.cliente_id) this.router.navigate(['/clientes', l.cliente_id]);
  }

  rotulo(tipo: string): string { return ROTULO_TIPO[tipo] ?? tipo; }
  /** Resumo vai para a vendedora; o resto, para um cliente. */
  icone(tipo: string): string { return ICONE_TIPO[tipo] ?? 'person'; }

  rotuloStatus(status: string): string { return ROTULO_STATUS[status] ?? 'Na fila'; }

  formatarData(iso: string): string {
    const d = new Date(iso + (iso.endsWith('Z') ? '' : 'Z'));
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
}
