import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Template, TemplatesService, TipoMensagem } from '../../core/templates.service';
import { bloqueadoPorAssinatura, motivoDoErro } from '../../core/erros';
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
const TIPOS: TipoMensagem[] = ['lembrete', 'vencimento', 'atraso'];
const TIPO_LABEL: Record<string, string> = {
  lembrete: 'Lembrete (antes do vencimento)',
  vencimento: 'No dia do vencimento',
  atraso: 'Parcela em atraso',
};
/** Id do texto que ainda não foi salvo. */
const RASCUNHO = 'novo';

/** Um texto na tela: o que veio do servidor, ou o rascunho de um texto novo. */
type TextoNaTela = Template & { usarAoCriar?: boolean };

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [
    FormsModule, MatCardModule, MatFormFieldModule, MatInputModule, MatButtonModule,
    MatIconModule, MatSlideToggleModule, MatCheckboxModule, MatProgressSpinnerModule,
    EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent,
  ],
  template: `
    <div class="pagina">
      <h2>Mensagens de cobrança</h2>
      <p class="ajuda">
        Cada tipo de cobrança pode ter vários textos, e um deles é o que sai para os
        clientes. Use as variáveis abaixo: elas viram os dados reais de cada cliente na
        hora do envio.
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
        @for (tipo of tipos; track tipo) {
          @if (atual(tipo); as t) {
          <mat-card class="tpl">
            <div class="tpl-topo">
              <h3 class="tipo">{{ rotuloTipo(tipo) }}</h3>
              <mat-slide-toggle [checked]="ligado(tipo)" (change)="alternar(tipo, $event.checked)">
                {{ ligado(tipo) ? 'Ligada' : 'Desligada' }}
              </mat-slide-toggle>
            </div>
            @if (!ligado(tipo)) {
              <p class="desligada">Desligada, esta mensagem não é enviada sozinha.</p>
            }

            <div class="textos" role="group" [attr.aria-label]="'Textos de ' + rotuloTipo(tipo)">
              @for (x of textosDe(tipo); track x.id) {
                <button type="button" class="texto" [class.selecionado]="x.id === t.id"
                        [attr.aria-pressed]="x.id === t.id" (click)="selecionar(tipo, x.id)">
                  {{ x.titulo || 'Texto novo' }}
                  @if (x.em_uso) { <span class="em-uso">em uso</span> }
                </button>
              }
              @if (!temRascunho(tipo)) {
                <button mat-button type="button" class="novo" (click)="novo(tipo)">
                  <mat-icon>add</mat-icon> Novo texto
                </button>
              }
            </div>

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

            @if (t.id === rascunho) {
              <mat-checkbox [(ngModel)]="t.usarAoCriar" [name]="'usar-' + tipo">
                Usar este texto nas cobranças
              </mat-checkbox>
            } @else if (t.em_uso) {
              <p class="situacao"><mat-icon inline>check_circle</mat-icon> Este é o texto que sai nas cobranças.</p>
            } @else {
              <div class="situacao-acoes">
                <button mat-stroked-button type="button" [disabled]="salvando()" (click)="usar(t)">
                  <mat-icon>check</mat-icon> Usar este texto
                </button>
                @if (podeExcluir(t)) {
                  <button mat-button type="button" class="excluir" [disabled]="salvando()" (click)="excluir(t)">
                    <mat-icon>delete</mat-icon> Excluir
                  </button>
                }
              </div>
            }

            <div class="acoes-form">
              <button mat-stroked-button [disabled]="salvando() || !mudou(t)" (click)="cancelar(t)">
                Cancelar
              </button>
              <button mat-raised-button color="primary" [disabled]="salvando() || !mudou(t) || !valido(t)"
                      (click)="salvar(t)">
                <mat-icon>save</mat-icon> Salvar
              </button>
            </div>
          </mat-card>
          }
        }
      }
    </div>
  `,
  styles: [`
    .pagina { max-width: 760px; margin: 0 auto; padding: 16px; }
    .ajuda { color: var(--texto-suave); margin-bottom: 16px; }
    .tpl { padding: 16px; margin-bottom: 20px; }
    .tpl-topo { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
    .tipo { font-weight: 600; color: var(--lilas-300); margin: 0; font-size: 1rem; }
    .campo { width: 100%; }
    .desligada { color: var(--alerta); font-size: 0.85rem; margin: -4px 0 12px; }
    .textos { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; }
    .texto {
      font: inherit; font-size: 0.85rem; color: var(--texto-suave); cursor: pointer;
      background: transparent; border: 1px solid var(--borda); border-radius: 999px;
      padding: 6px 14px; min-height: 36px; display: inline-flex; align-items: center; gap: 8px;
    }
    .texto:hover { background: var(--superficie-2); color: var(--texto); }
    .texto:focus-visible { outline: 2px solid var(--lilas-300); outline-offset: 2px; }
    .texto.selecionado { border-color: var(--lilas-300); color: var(--texto); background: var(--superficie-2); }
    .em-uso {
      font-size: 0.7rem; font-weight: 600; border-radius: 999px; padding: 1px 8px;
      background: var(--sucesso); color: var(--fundo-900);
    }
    .variaveis { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .variaveis .rot { color: var(--texto-suave); font-size: 0.85rem; }
    .chip-var { font-size: 0.75rem; min-width: 0; padding: 0 12px; }
    .preview { background: rgba(201, 169, 255, 0.10); border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; }
    .preview .rot { font-size: 0.75rem; color: var(--lilas-300); font-weight: 500; }
    .preview p { margin: 4px 0 0; white-space: pre-wrap; }
    .situacao { color: var(--sucesso); font-size: 0.9rem; margin: 0 0 4px; display: flex; align-items: center; gap: 6px; }
    .situacao-acoes { display: flex; flex-wrap: wrap; gap: 8px; }
    /* O Material pinta o texto do botão por variável própria: "color" sozinho não pega. */
    .excluir { --mdc-text-button-label-text-color: var(--perigo); }
    @media (pointer: coarse) { .texto { min-height: 44px; } }
  `],
})
export class TemplatesComponent implements OnInit {
  private service = inject(TemplatesService);
  private snack = inject(MatSnackBar);

  templates: TextoNaTela[] = [];
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly salvando = signal<boolean>(false);
  readonly variaveis = VARIAVEIS;
  readonly tipos = TIPOS;
  readonly rascunho = RASCUNHO;

  /** O texto aberto em cada tipo. Sem escolha, abre o que está em uso. */
  private escolhido: Partial<Record<TipoMensagem, string>> = {};

  /** O último estado salvo de cada mensagem, para o Cancelar ter a que voltar. */
  private salvos = new Map<string, Pick<Template, 'titulo' | 'corpo' | 'ativo'>>();

  ngOnInit(): void { this.carregar(); }

  carregar(selecionar?: { tipo: TipoMensagem; id: string }): void {
    this.carregando.set(this.templates.length === 0);
    this.erro.set(false);
    this.service.listar().subscribe({
      next: (lista) => {
        this.templates = lista;
        this.salvos.clear();
        lista.forEach((t) => this.lembrar(t));
        this.escolhido = selecionar ? { [selecionar.tipo]: selecionar.id } : {};
        this.carregando.set(false);
      },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  private lembrar(t: Template): void {
    this.salvos.set(t.id, { titulo: t.titulo, corpo: t.corpo, ativo: t.ativo });
  }

  /** Os textos do tipo: o que está em uso primeiro, o rascunho por último. */
  textosDe(tipo: TipoMensagem): TextoNaTela[] {
    const doTipo = this.templates.filter((t) => t.tipo === tipo);
    const peso = (t: TextoNaTela) => (t.id === RASCUNHO ? 2 : t.em_uso ? 0 : 1);
    return [...doTipo].sort((a, b) => peso(a) - peso(b));
  }

  /** O texto aberto no editor deste tipo. */
  atual(tipo: TipoMensagem): TextoNaTela | undefined {
    const textos = this.textosDe(tipo);
    const id = this.escolhido[tipo];
    return textos.find((t) => t.id === id) ?? textos.find((t) => t.em_uso) ?? textos[0];
  }

  selecionar(tipo: TipoMensagem, id: string): void { this.escolhido[tipo] = id; }

  temRascunho(tipo: TipoMensagem): boolean {
    return this.templates.some((t) => t.tipo === tipo && t.id === RASCUNHO);
  }

  /** A chave é do tipo: todos os textos dele têm o mesmo valor. */
  ligado(tipo: TipoMensagem): boolean {
    return this.textosDe(tipo).find((t) => t.em_uso)?.ativo ?? true;
  }

  podeExcluir(t: Template): boolean { return !t.is_padrao && !t.em_uso && t.id !== RASCUNHO; }

  /** Abre um texto em branco no tipo. Só vai ao servidor no Salvar. */
  novo(tipo: TipoMensagem): void {
    this.templates.push({
      id: RASCUNHO, tipo, titulo: '', corpo: '', is_padrao: false,
      ativo: this.ligado(tipo), em_uso: false, usarAoCriar: true,
    });
    this.escolhido[tipo] = RASCUNHO;
  }

  /** A mensagem está diferente do que foi salvo? Sem mudança, os botões
   *  ficam apagados, como nas telas de configuração. Rascunho sempre conta. */
  mudou(t: Template): boolean {
    const s = this.salvos.get(t.id);
    return !s || s.titulo !== t.titulo || s.corpo !== t.corpo || s.ativo !== t.ativo;
  }

  /** Mesmos limites do servidor, para o botão não prometer o que vai ser recusado. */
  valido(t: Template): boolean {
    return (t.titulo ?? '').trim().length >= 2 && (t.corpo ?? '').trim().length >= 5;
  }

  /** Volta a mensagem ao último texto salvo. No rascunho, desiste dele. */
  cancelar(t: TextoNaTela): void {
    if (t.id === RASCUNHO) {
      this.templates = this.templates.filter((x) => x !== t);
      delete this.escolhido[t.tipo];
      return;
    }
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

  salvar(t: TextoNaTela): void {
    this.salvando.set(true);
    if (t.id === RASCUNHO) {
      this.service.criar({ tipo: t.tipo, titulo: t.titulo, corpo: t.corpo, usar: !!t.usarAoCriar }).subscribe({
        next: (criado) => {
          this.salvando.set(false);
          this.snack.open(criado.em_uso ? 'Texto criado e já em uso' : 'Texto criado', 'OK', { duration: 3000 });
          this.carregar({ tipo: t.tipo, id: criado.id });
        },
        error: (erro) => this.falhou(erro, 'Não deu para criar o texto. Confira os campos e tente de novo.'),
      });
      return;
    }
    this.service.editar(t.id, { titulo: t.titulo, corpo: t.corpo }).subscribe({
      next: () => {
        this.salvando.set(false);
        this.lembrar(t);
        this.snack.open('Mensagem salva', 'OK', { duration: 3000 });
      },
      error: (erro) => this.falhou(erro, 'Não deu para salvar. O que estava valendo continua valendo.'),
    });
  }

  /** Passa a mandar este texto nas cobranças do tipo. */
  usar(t: Template): void {
    this.salvando.set(true);
    this.service.usar(t.id).subscribe({
      next: () => {
        this.salvando.set(false);
        this.snack.open('Pronto, este texto passa a sair nas cobranças', 'OK', { duration: 3000 });
        this.carregar({ tipo: t.tipo, id: t.id });
      },
      error: (erro) => this.falhou(erro, 'Não deu para trocar o texto. Tente de novo.'),
    });
  }

  excluir(t: Template): void {
    this.salvando.set(true);
    this.service.excluir(t.id).subscribe({
      next: () => {
        this.salvando.set(false);
        this.snack.open('Texto excluído', 'OK', { duration: 3000 });
        this.carregar();
      },
      error: (erro) => this.falhou(erro, 'Não deu para excluir o texto. Tente de novo.'),
    });
  }

  /** Liga ou desliga o tipo inteiro, na hora. */
  alternar(tipo: TipoMensagem, ligado: boolean): void {
    const emUso = this.textosDe(tipo).find((t) => t.em_uso);
    if (!emUso) return;
    this.service.editar(emUso.id, { ativo: ligado }).subscribe({
      next: () => {
        for (const t of this.textosDe(tipo)) {
          t.ativo = ligado;
          const s = this.salvos.get(t.id);
          if (s) s.ativo = ligado;
        }
        this.snack.open(ligado ? 'Mensagem ligada' : 'Mensagem desligada', 'OK', { duration: 3000 });
      },
      error: (erro) => this.falhou(erro, 'Não deu para mudar. A mensagem continua como estava.'),
    });
  }

  private falhou(erro: unknown, texto: string): void {
    this.salvando.set(false);
    if (bloqueadoPorAssinatura(erro)) return;
    this.snack.open(motivoDoErro(erro, texto), 'OK', { duration: 5000 });
  }
}
