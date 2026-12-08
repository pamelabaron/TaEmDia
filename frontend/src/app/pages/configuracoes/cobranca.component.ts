import { Component, OnInit, inject, signal } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Configuracao, ConfiguracoesService } from '../../core/configuracoes.service';
import { Template, TemplatesService } from '../../core/templates.service';
import { bloqueadoPorAssinatura } from '../../core/erros';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';

/** A ordem em que os tipos aparecem: a mesma da vida da parcela. */
const ORDEM_DOS_TIPOS: Template['tipo'][] = ['lembrete', 'vencimento', 'atraso'];

const ROTULOS: Record<Template['tipo'], [string, string]> = {
  lembrete: ['Lembrete antes do vencimento', 'Avisa o cliente alguns dias antes da parcela vencer.'],
  vencimento: ['Aviso no dia do vencimento', 'Lembra o cliente no dia em que a parcela vence.'],
  atraso: ['Cobrança de atraso', 'Cobra quando a parcela passa do vencimento sem pagamento.'],
};

/** Como e quando o sistema cobra sozinho. */
@Component({
  selector: 'app-config-cobranca',
  standalone: true,
  imports: [
    FormsModule, MatCardModule, MatButtonModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatSlideToggleModule, MatProgressSpinnerModule,
    EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent,
  ],
  template: `
    <div class="pagina-config">
      <h2>Cobrança automática</h2>
      <p class="ajuda">O sistema manda as mensagens no dia certo.</p>

      @if (erro()) {
        <app-estado-erro
          titulo="Não deu para carregar as configurações"
          texto="Pode ter sido a conexão. O que estava configurado continua
                 valendo: o sistema segue cobrando como você deixou."
          (aoTentar)="carregar()" />
      } @else if (carregando()) {
        <app-esqueleto quantidade="3" rotulo="Carregando as configurações" />
      } @else {
        @if (config; as c) {
          <mat-card class="bloco">
            <div class="linha">
              <div class="texto">
                <span class="rotulo">Enviar cobranças automaticamente</span>
                <span class="descricao">
                  Quando ligado, o sistema envia as mensagens sozinho nas datas certas.
                  Desligue para cobrar apenas manualmente.
                </span>
              </div>
              <mat-slide-toggle [(ngModel)]="c.envio_auto_global" name="envioAuto">
              </mat-slide-toggle>
            </div>

            <h3 class="subtitulo">Quais mensagens enviar</h3>
            @for (m of mensagens; track m.id) {
              <div class="linha" [class.apagada]="!c.envio_auto_global">
                <div class="texto">
                  <span class="rotulo">{{ rotulo(m.tipo) }}</span>
                  <span class="descricao">{{ descricao(m.tipo) }}</span>
                </div>
                <mat-slide-toggle [(ngModel)]="m.ativo" [name]="'tipo-' + m.tipo"
                                  [disabled]="!c.envio_auto_global">
                </mat-slide-toggle>
              </div>
              @if (m.tipo === 'lembrete' && m.ativo) {
                <div class="linha recuada" [class.apagada]="!c.envio_auto_global">
                  <div class="texto">
                    <span class="descricao">Quantos dias antes o cliente recebe o lembrete.</span>
                  </div>
                  <mat-form-field appearance="outline" class="campo-curto">
                    <mat-label>Dias</mat-label>
                    <input matInput type="number" min="0" max="30" [disabled]="!c.envio_auto_global"
                           [(ngModel)]="c.dias_antecedencia_lembrete" name="dias" />
                  </mat-form-field>
                </div>
              }
            }

            <p class="nota">
              <mat-icon inline>info</mat-icon>
              As cobranças automáticas respeitam o horário comercial (08h às 20h) e o limite
              de 3 mensagens por dia para cada cliente.
            </p>
            <p class="nota">
              <mat-icon inline>person_off</mat-icon>
              Para não cobrar um cliente específico, desligue a cobrança automática no
              perfil dele. O botão "Cobrar" continua funcionando para ele.
            </p>
          </mat-card>

          <div class="acoes-form solta">
            <button mat-button [disabled]="salvando() || !mudou()" (click)="cancelar()">
              Cancelar
            </button>
            <button mat-raised-button color="primary" [disabled]="salvando() || !mudou()"
                    (click)="salvar()">
              <mat-icon>save</mat-icon> Salvar
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    h2 { margin: 0; }
    .subtitulo { margin: 20px 0 4px; font-size: 1rem; }
    .recuada { padding-left: 24px; }
    .apagada { opacity: 0.5; }
  `],
})
export class ConfigCobrancaComponent implements OnInit {
  private service = inject(ConfiguracoesService);
  private templates = inject(TemplatesService);
  private aviso = inject(MatSnackBar);

  config: Configuracao | null = null;
  /** Cópia do que veio do servidor, para o Cancelar ter a que voltar. */
  private original: Configuracao | null = null;
  /**
   * Os três tipos de mensagem. Ligar e desligar mexe no "ativo" do texto de
   * cada tipo, o mesmo da tela Mensagens: o robô não envia tipo desligado.
   */
  mensagens: Template[] = [];
  private ativosOriginais = new Map<string, boolean>();
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly salvando = signal<boolean>(false);

  ngOnInit(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    // Uma busca depois da outra: se a primeira falha, a segunda nem sai.
    this.service.obter().pipe(
      switchMap((config) => this.templates.listar().pipe(map((mensagens) => ({ config, mensagens })))),
    ).subscribe({
      next: ({ config, mensagens }) => {
        this.guardar(config);
        this.guardarMensagens(mensagens);
        this.carregando.set(false);
      },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  rotulo(tipo: Template['tipo']): string { return ROTULOS[tipo]?.[0] ?? tipo; }
  descricao(tipo: Template['tipo']): string { return ROTULOS[tipo]?.[1] ?? ''; }

  private configMudou(): boolean {
    if (!this.config || !this.original) return false;
    return this.config.envio_auto_global !== this.original.envio_auto_global
      || Number(this.config.dias_antecedencia_lembrete)
         !== Number(this.original.dias_antecedencia_lembrete);
  }

  private mensagensQueMudaram(): Template[] {
    return this.mensagens.filter((m) => m.ativo !== this.ativosOriginais.get(m.id));
  }

  /** Há algo diferente do que veio do servidor? Sem isso, os botões ficariam
   *  ativos o tempo todo e "Cancelar" não teria sentido visível. */
  mudou(): boolean {
    return this.configMudou() || this.mensagensQueMudaram().length > 0;
  }

  cancelar(): void {
    if (this.original) this.guardar(this.original);
    for (const m of this.mensagens) m.ativo = this.ativosOriginais.get(m.id) ?? m.ativo;
  }

  private guardar(c: Configuracao): void {
    this.original = { ...c };
    this.config = { ...c };
  }

  private guardarMensagens(lista: Template[]): void {
    this.mensagens = ORDEM_DOS_TIPOS
      .map((tipo) => lista.find((m) => m.tipo === tipo))
      .filter((m): m is Template => !!m)
      .map((m) => ({ ...m }));
    this.ativosOriginais = new Map(this.mensagens.map((m) => [m.id, m.ativo]));
  }

  salvar(): void {
    if (!this.config) return;
    this.salvando.set(true);
    // Envia só o que mudou. Na configuração, só os campos desta tela: mandar o
    // resto sobrescreveria, com valores velhos, o que a pessoa acabou de mudar
    // na outra tela. Nas mensagens, só a chave de cada tipo alterado.
    const configuracao: Observable<Configuracao> = this.configMudou()
      ? this.service.salvar({
          envio_auto_global: this.config.envio_auto_global,
          dias_antecedencia_lembrete: Number(this.config.dias_antecedencia_lembrete),
        })
      : of(this.original ?? this.config);
    const tipos = this.mensagensQueMudaram().map((m) => this.templates.editar(m.id, { ativo: m.ativo }));

    forkJoin([configuracao, ...tipos]).subscribe({
      next: ([salvo]) => {
        this.salvando.set(false);
        this.guardar(salvo as Configuracao);
        this.ativosOriginais = new Map(this.mensagens.map((m) => [m.id, m.ativo]));
        this.aviso.open('Configurações salvas', 'OK', { duration: 3000 });
      },
      error: (erro) => {
        this.salvando.set(false);
        if (bloqueadoPorAssinatura(erro)) return;
        this.aviso.open('Não deu para salvar. Confira os valores e tente de novo.', 'OK',
                        { duration: 4000 });
      },
    });
  }
}
