import { Component, EventEmitter, Input, OnChanges, Output, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable, forkJoin } from 'rxjs';
import { motivoDoErro } from '../../core/erros';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';
import {
  Ator, IpBloqueado, MonitoramentoService, Periodo, Risco,
} from '../../core/monitoramento.service';
import { formatarDiaHora, formatarNumero, rotuloRisco } from '../../core/monitoramento-formatos';

type Filtro = 'todos' | Risco;

/** Uma confirmação pendente: o que vai ser bloqueado, em que linha. */
interface Confirmacao { chave: string; tipo: 'ip' | 'conta'; alvo: string; }

@Component({
  selector: 'app-aba-identidades',
  standalone: true,
  imports: [
    FormsModule, MatButtonModule, MatIconModule,
    EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent,
  ],
  template: `
    @if (carregando()) {
      <app-esqueleto quantidade="6" />
    } @else if (erro()) {
      <app-estado-erro (aoTentar)="carregar()" />
    } @else {
      <section class="numeros-linha">
        <div><strong>{{ ipsUnicos() }}</strong><span>IPs diferentes</span></div>
        <div><strong>{{ contas() }}</strong><span>contas que entraram</span></div>
        <div><strong [class.txt-perigo]="altoRiscoQtd() > 0">{{ altoRiscoQtd() }}</strong><span>risco alto ou crítico</span></div>
        <div><strong>{{ bloqueados().length }}</strong><span>IPs bloqueados</span></div>
      </section>

      <div class="filtros">
        <label class="busca-mon">
          <mat-icon>search</mat-icon>
          <input [(ngModel)]="termo" placeholder="Buscar por IP ou e-mail" aria-label="Buscar por IP ou e-mail" />
        </label>
        <div class="chips" role="radiogroup" aria-label="Filtrar por risco">
          @for (f of filtros; track f.valor) {
            <button type="button" role="radio" class="chip" [class.ativo]="filtro() === f.valor"
                    [attr.aria-checked]="filtro() === f.valor" (click)="filtro.set(f.valor)">{{ f.rotulo }}</button>
          }
        </div>
      </div>

      @if (visiveis().length === 0) {
        <app-estado-vazio titulo="Ninguém por aqui"
          texto="Nenhum acesso com esse filtro no período escolhido." />
      } @else {
        <div class="tabela-rolavel">
          <table class="tabela-mon">
            <thead>
              <tr>
                <th>Quem</th><th>IP</th><th class="num">Requisições</th><th class="num">Rotas</th>
                <th class="num">Erros</th><th>Risco</th><th>Último acesso</th><th><span class="sr">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              @for (a of visiveis(); track chave(a)) {
                <tr [class.inativa]="!a.ativa">
                  <td class="quem">
                    @if (a.email) {
                      <span class="avatar">{{ a.email[0].toUpperCase() }}</span>
                      <span class="email">{{ a.email }}</span>
                      @if (!a.ativa) { <span class="selo perigo">bloqueada</span> }
                    } @else {
                      <span class="avatar anonimo"><mat-icon>person_off</mat-icon></span>
                      <span class="anon">Sem login</span>
                    }
                  </td>
                  <td class="mono ip" [attr.title]="a.ips.join(', ')">
                    {{ a.ips.length === 1 ? a.ips[0] : a.ips.length + ' IPs' }}
                    @if (a.ips_bloqueados.length) { <span class="selo perigo">bloqueado</span> }
                  </td>
                  <td class="num">
                    <span class="barra"><i [style.width.%]="(a.total / maiorTotal()) * 100"></i></span>
                    {{ numero(a.total) }}
                  </td>
                  <td class="num">{{ a.rotas }}</td>
                  <td class="num" [class.txt-perigo]="a.erros > 0">{{ a.erros }}</td>
                  <td><span class="pilula risco-{{ a.risco }}">{{ risco(a.risco) }}</span></td>
                  <td class="quando">{{ diaHora(a.ultimo) }}</td>
                  <td class="acoes-linha">
                    @if (confirmando()?.chave === chave(a)) {
                      <span class="pergunta">Bloquear {{ confirmando()!.tipo === 'conta' ? 'a conta' : 'o IP' }}?</span>
                      <button mat-stroked-button (click)="confirmando.set(null)">Cancelar</button>
                      <button mat-flat-button color="warn" (click)="confirmar()">Bloquear</button>
                    } @else {
                      @if (a.vendedor_id) {
                        <button mat-button (click)="verJornada.emit(a.vendedor_id!)">
                          <mat-icon>route</mat-icon> Jornada
                        </button>
                        @if (a.ativa) {
                          <button mat-button class="perigo-txt" (click)="pedir(a, 'conta', a.vendedor_id!)">
                            <mat-icon>person_off</mat-icon> Bloquear conta
                          </button>
                        } @else {
                          <button mat-button (click)="desbloquearConta(a.vendedor_id!)">
                            <mat-icon>lock_open</mat-icon> Desbloquear
                          </button>
                        }
                      } @else if (!a.ips_bloqueados.length) {
                        <button mat-button class="perigo-txt" (click)="pedir(a, 'ip', a.ips[0])">
                          <mat-icon>block</mat-icon> Bloquear IP
                        </button>
                      }
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <section class="cartao-mon">
        <h3>IPs bloqueados</h3>
        @if (bloqueados().length === 0) {
          <p class="ajuda">Nenhum IP bloqueado. IP bloqueado recebe "acesso negado" em tudo, menos na entrada.</p>
        } @else {
          <ul class="lista-bloqueados">
            @for (b of bloqueados(); track b.ip) {
              <li>
                <span class="mono">{{ b.ip }}</span>
                <span class="ajuda">{{ b.motivo || 'sem motivo' }} · {{ diaHora(b.bloqueado_em) }}</span>
                <button mat-stroked-button (click)="desbloquearIp(b.ip)">
                  <mat-icon>lock_open</mat-icon> Desbloquear
                </button>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
})
export class AbaIdentidadesComponent implements OnChanges {
  @Input() periodo: Periodo = '24h';
  @Input() versao = 0;
  /** Quantas identidades estão com risco alto ou crítico (para o contador da aba). */
  @Output() altoRisco = new EventEmitter<number>();
  @Output() verJornada = new EventEmitter<string>();

  private service = inject(MonitoramentoService);
  private aviso = inject(MatSnackBar);

  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly atores = signal<Ator[]>([]);
  readonly bloqueados = signal<IpBloqueado[]>([]);
  readonly filtro = signal<Filtro>('todos');
  readonly confirmando = signal<Confirmacao | null>(null);
  private termoAtual = signal<string>('');

  readonly filtros: { valor: Filtro; rotulo: string }[] = [
    { valor: 'todos', rotulo: 'Todos' },
    { valor: 'critico', rotulo: 'Crítico' },
    { valor: 'alto', rotulo: 'Alto' },
    { valor: 'medio', rotulo: 'Médio' },
    { valor: 'baixo', rotulo: 'Baixo' },
  ];

  readonly numero = formatarNumero;
  readonly diaHora = formatarDiaHora;
  readonly risco = rotuloRisco;

  get termo(): string { return this.termoAtual(); }
  set termo(t: string) { this.termoAtual.set(t); }

  readonly visiveis = computed(() => {
    const t = this.termoAtual().trim().toLowerCase();
    return this.atores().filter((a) =>
      (this.filtro() === 'todos' || a.risco === this.filtro())
      && (!t || (a.email ?? '').toLowerCase().includes(t) || a.ips.some((ip) => ip.includes(t))));
  });
  readonly maiorTotal = computed(() => Math.max(1, ...this.atores().map((a) => a.total)));
  readonly ipsUnicos = computed(() => new Set(this.atores().flatMap((a) => a.ips)).size);
  readonly contas = computed(() => this.atores().filter((a) => a.vendedor_id).length);
  readonly altoRiscoQtd = computed(() => this.atores().filter((a) => a.risco === 'alto' || a.risco === 'critico').length);

  ngOnChanges(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    forkJoin({ atores: this.service.atores(this.periodo), bloqueados: this.service.ipsBloqueados() }).subscribe({
      next: ({ atores, bloqueados }) => {
        this.atores.set(atores);
        this.bloqueados.set(bloqueados);
        this.altoRisco.emit(this.altoRiscoQtd());
        this.carregando.set(false);
      },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  chave(a: Ator): string { return a.vendedor_id ?? `ip:${a.ips[0]}`; }

  pedir(a: Ator, tipo: 'ip' | 'conta', alvo: string): void {
    this.confirmando.set({ chave: this.chave(a), tipo, alvo });
  }

  confirmar(): void {
    const c = this.confirmando();
    if (!c) return;
    const pedido: Observable<unknown> = c.tipo === 'conta'
      ? this.service.bloquearConta(c.alvo)
      : this.service.bloquearIp(c.alvo, 'bloqueado pelo painel');
    pedido.subscribe({
      next: () => {
        this.confirmando.set(null);
        this.aviso.open(c.tipo === 'conta' ? 'Conta bloqueada. A sessão dela cai em até 1 minuto.' : 'IP bloqueado.',
                        'OK', { duration: 4000 });
        this.carregar();
      },
      error: (e) => {
        this.confirmando.set(null);
        this.aviso.open(motivoDoErro(e, 'Não deu para bloquear. Nada mudou.'), 'OK', { duration: 4000 });
      },
    });
  }

  desbloquearConta(id: string): void {
    this.service.desbloquearConta(id).subscribe({
      next: () => { this.aviso.open('Conta desbloqueada.', 'OK', { duration: 3000 }); this.carregar(); },
      error: () => this.aviso.open('Não deu para desbloquear. Nada mudou.', 'OK', { duration: 4000 }),
    });
  }

  desbloquearIp(ip: string): void {
    this.service.desbloquearIp(ip).subscribe({
      next: () => { this.aviso.open('IP desbloqueado.', 'OK', { duration: 3000 }); this.carregar(); },
      error: () => this.aviso.open('Não deu para desbloquear. Nada mudou.', 'OK', { duration: 4000 }),
    });
  }
}
