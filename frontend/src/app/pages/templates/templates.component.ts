import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Template, TemplatesService } from '../../core/templates.service';
import { bloqueadoPorAssinatura } from '../../core/erros';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';

const VARIAVEIS = ['nome_cliente', 'valor_parcela', 'data_vencimento', 'dias_atraso'];
const EXEMPLO: Record<string, string> = {
  nome_cliente: 'Rosangela Ferreira',
  valor_parcela: 'R$ 147,90',
  data_vencimento: '18/09/2026',
  dias_atraso: '3',
};
const TIPO_LABEL: Record<string, string> = {
  lembrete: 'Lembrete (antes do vencimento)',
  vencimento: 'No dia do vencimento',
  atraso: 'Parcela em atraso',
};

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [
    FormsModule, MatCardModule, MatFormFieldModule, MatInputModule, MatButtonModule,
    MatIconModule, MatSlideToggleModule, MatChipsModule, MatProgressSpinnerModule,
    EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent,
  ],
  template: `
    <div class="pagina">
      <h2>Mensagens de cobrança</h2>
      <p class="ajuda">
        Personalize as mensagens que o sistema enviará. Use as variáveis abaixo. Elas
        serão trocadas pelos dados reais de cada cliente na hora do envio.
      </p>

      @if (erro()) {
        <app-estado-erro
          titulo="Não deu para carregar as mensagens"
          texto="Pode ter sido a conexão. Os textos que você escreveu continuam
                 salvos."
          (aoTentar)="carregar()" />
      } @else if (carregando()) {
        <app-esqueleto quantidade="3" rotulo="Carregando os modelos" />
      } @else if (templates.length === 0) {
        <app-estado-vazio
          titulo="Nenhum modelo de mensagem"
          texto="Cada tipo de cobrança tem um texto que o sistema envia, com o
                 nome, o valor e a data preenchidos sozinhos. Os modelos padrão
                 deveriam estar aqui."
          acao="Recarregar"
          (aoAgir)="carregar()" />
      } @else {
        @for (t of templates; track t.id) {
          <mat-card class="tpl">
            <div class="tpl-topo">
              <span class="tipo">{{ rotuloTipo(t.tipo) }}</span>
              <mat-slide-toggle [(ngModel)]="t.ativo" [name]="'ativo-' + t.id">
                {{ t.ativo ? 'Ligada' : 'Desligada' }}
              </mat-slide-toggle>
            </div>
            @if (!t.ativo) {
              <p class="desligada">Desligada, esta mensagem não é enviada sozinha.</p>
            }

            <mat-form-field appearance="outline" class="campo">
              <mat-label>Título</mat-label>
              <input matInput [(ngModel)]="t.titulo" [name]="'titulo-' + t.id" maxlength="60" />
            </mat-form-field>

            <mat-form-field appearance="outline" class="campo">
              <mat-label>Mensagem</mat-label>
              <textarea matInput rows="3" [(ngModel)]="t.corpo" [name]="'corpo-' + t.id"
                        maxlength="1000"></textarea>
            </mat-form-field>

            <div class="variaveis">
              <span class="rot">Inserir variável:</span>
              @for (v of variaveis; track v) {
                <button mat-stroked-button class="chip-var" (click)="inserir(t, v)">+ {{ '{' + v + '}' }}</button>
              }
            </div>

            <div class="preview">
              <span class="rot">Prévia:</span>
              <p>{{ renderizar(t.corpo) }}</p>
            </div>

            <div class="acoes-form">
              <button mat-stroked-button [disabled]="salvando() || !mudou(t)" (click)="cancelar(t)">
                Cancelar
              </button>
              <button mat-raised-button color="primary" [disabled]="salvando() || !mudou(t)"
                      (click)="salvar(t)">
                <mat-icon>save</mat-icon> Salvar
              </button>
            </div>
          </mat-card>
        }
      }
    </div>
  `,
  styles: [`
    .pagina { max-width: 760px; margin: 0 auto; padding: 16px; }
    .ajuda { color: var(--texto-suave); margin-bottom: 16px; }
    .centro { display: flex; justify-content: center; padding: 32px; }
    .tpl { padding: 16px; margin-bottom: 20px; }
    .tpl-topo { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .tipo { font-weight: 600; color: var(--lilas-300); }
    .campo { width: 100%; }
    .desligada { color: var(--alerta); font-size: 0.85rem; margin: -4px 0 12px; }
    .variaveis { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .variaveis .rot { color: var(--texto-suave); font-size: 0.85rem; }
    .chip-var { font-size: 0.75rem; min-width: 0; padding: 0 12px; }
    .preview { background: rgba(201, 169, 255, 0.10); border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; }
    .preview .rot { font-size: 0.75rem; color: var(--lilas-300); font-weight: 500; }
    .preview p { margin: 4px 0 0; white-space: pre-wrap; }
  `],
})
export class TemplatesComponent implements OnInit {
  private service = inject(TemplatesService);
  private snack = inject(MatSnackBar);

  templates: Template[] = [];
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly salvando = signal<boolean>(false);
  readonly variaveis = VARIAVEIS;

  /** O último estado salvo de cada mensagem, para o Cancelar ter a que voltar. */
  private salvos = new Map<string, Pick<Template, 'titulo' | 'corpo' | 'ativo'>>();

  ngOnInit(): void { this.carregar(); }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.service.listar().subscribe({
      next: (lista) => {
        this.templates = lista;
        lista.forEach((t) => this.lembrar(t));
        this.carregando.set(false);
      },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  private lembrar(t: Template): void {
    this.salvos.set(t.id, { titulo: t.titulo, corpo: t.corpo, ativo: t.ativo });
  }

  /** A mensagem está diferente do que foi salvo? Sem mudança, os botões
   *  ficam apagados, como nas telas de configuração. */
  mudou(t: Template): boolean {
    const s = this.salvos.get(t.id);
    return !s || s.titulo !== t.titulo || s.corpo !== t.corpo || s.ativo !== t.ativo;
  }

  /** Volta a mensagem ao último texto salvo. */
  cancelar(t: Template): void {
    const s = this.salvos.get(t.id);
    if (s) Object.assign(t, s);
  }

  rotuloTipo(tipo: string): string { return TIPO_LABEL[tipo] ?? tipo; }

  inserir(t: Template, v: string): void {
    t.corpo = (t.corpo ?? '') + `{${v}}`;
  }

  renderizar(corpo: string): string {
    let r = corpo ?? '';
    for (const v of VARIAVEIS) r = r.replaceAll(`{${v}}`, EXEMPLO[v]);
    return r;
  }

  salvar(t: Template): void {
    this.salvando.set(true);
    this.service.editar(t.id, { titulo: t.titulo, corpo: t.corpo, ativo: t.ativo }).subscribe({
      next: () => {
        this.salvando.set(false);
        this.lembrar(t);
        this.snack.open('Mensagem salva', 'OK', { duration: 3000 });
      },
      error: (erro) => {
        this.salvando.set(false);
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open('Não deu para salvar. O que estava valendo continua valendo.', 'OK', { duration: 4000 });
      },
    });
  }
}
