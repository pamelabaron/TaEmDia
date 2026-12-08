import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth.service';
import { motivoDoErro } from '../../core/erros';

/** "2027-01-01" vira "01/01/2027". */
function dataNaTela(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/**
 * Confirmação da exclusão (RN-E01).
 *
 * Pede o e-mail digitado, e não só um clique: é a única ação do sistema que
 * some com a carteira inteira. O botão só acende quando o e-mail confere.
 */
@Component({
  selector: 'app-excluir-conta-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  template: `
    <div class="cabecalho">
      <mat-icon>warning</mat-icon>
      <h2 mat-dialog-title>Excluir sua conta?</h2>
    </div>

    <mat-dialog-content>
      <p>
        As cobranças automáticas e o resumo diário param na hora, e você sai do sistema.
        Seus clientes, vendas e a assinatura ficam guardados por 30 dias, ou até o fim da
        assinatura paga, se ela durar mais.
      </p>
      <p class="detalhe">
        Mudou de ideia? É só entrar de novo com o Google nesse prazo e tudo volta como estava.
        Depois disso, os dados são apagados de vez e não dá para recuperar.
      </p>

      <p class="pedido">Para confirmar, digite <strong>{{ email() }}</strong></p>
      <mat-form-field appearance="outline" class="campo">
        <mat-label>Seu e-mail</mat-label>
        <input matInput type="email" autocomplete="off" maxlength="320"
               [ngModel]="confirmacao()" (ngModelChange)="confirmacao.set($event); erro.set('')"
               (keydown.enter)="excluir()" />
      </mat-form-field>
      @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="enviando()">Cancelar</button>
      <button mat-flat-button class="botao-excluir" [disabled]="!confere() || enviando()"
              (click)="excluir()">
        {{ enviando() ? 'Excluindo…' : 'Excluir conta' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .cabecalho { display: flex; align-items: center; gap: 10px; padding: 20px 24px 0; }
    .cabecalho mat-icon { color: var(--perigo); }
    .cabecalho h2 { margin: 0; padding: 0; }
    p { margin: 0 0 10px; max-width: 60ch; }
    .detalhe { color: var(--texto-suave); font-size: 0.9rem; }
    .pedido { margin: 16px 0 8px; overflow-wrap: anywhere; }
    .pedido strong { color: var(--texto); }
    .campo { width: 100%; }
    .erro { color: var(--perigo); font-size: 0.9rem; margin: -8px 0 0; }
    /* Cor de estado no escuro é clara: leva texto escuro, nunca branco. */
    .botao-excluir:not(:disabled) { background: var(--perigo); color: var(--fundo-900); }
  `],
})
export class ExcluirContaDialog {
  private auth = inject(AuthService);
  private ref = inject(MatDialogRef<ExcluirContaDialog>);

  readonly email = computed(() => this.auth.vendedor()?.google_email ?? '');
  readonly confirmacao = signal('');
  readonly enviando = signal(false);
  readonly erro = signal('');

  /** Mesma comparação do servidor: sem espaços nas pontas, sem diferenciar maiúsculas. */
  readonly confere = computed(() => {
    const email = this.email().toLowerCase();
    return !!email && this.confirmacao().trim().toLowerCase() === email;
  });

  excluir(): void {
    if (!this.confere() || this.enviando()) return;
    this.enviando.set(true);
    this.auth.excluirConta(this.confirmacao()).subscribe({
      next: (r) => this.ref.close(r.guardada_ate),
      error: (e) => {
        this.enviando.set(false);
        this.erro.set(motivoDoErro(e, 'Não deu para excluir a conta. Tente de novo em instantes.'));
      },
    });
  }
}

/** Fim da tela "Minha assinatura": a saída, discreta mas fácil de achar. */
@Component({
  selector: 'app-excluir-conta',
  standalone: true,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <section class="excluir-conta" aria-labelledby="titulo-excluir-conta">
      <h3 id="titulo-excluir-conta">Excluir minha conta</h3>
      <p>
        Você pode voltar atrás em até 30 dias (ou até o fim da assinatura paga) entrando de
        novo com o Google.
      </p>
      <button mat-stroked-button class="botao-perigo" (click)="abrir()">
        <mat-icon>delete_forever</mat-icon> Excluir minha conta
      </button>
    </section>
  `,
  styles: [`
    .excluir-conta {
      border-top: 1px solid var(--borda);
      padding-top: var(--vao-grupo);
      margin-top: var(--vao-secao);
    }
    h3 { margin: 0; }
    p { color: var(--texto-suave); margin: var(--vao-apertado) 0 var(--vao-dentro); max-width: 60ch; }
    /* O Material pinta texto e borda por variáveis próprias: "color" sozinho não pega. */
    .botao-perigo {
      --mdc-outlined-button-label-text-color: var(--perigo);
      --mdc-outlined-button-outline-color: var(--perigo);
    }
  `],
})
export class ExcluirContaComponent {
  private dialog = inject(MatDialog);
  private auth = inject(AuthService);
  private aviso = inject(MatSnackBar);

  abrir(): void {
    this.dialog
      .open(ExcluirContaDialog, { width: '480px', maxWidth: '92vw', autoFocus: 'input' })
      .afterClosed()
      .subscribe((guardadaAte?: string) => {
        if (!guardadaAte) return;
        this.auth.sair();
        this.aviso.open(
          `Conta excluída. Para voltar, é só entrar com o Google até ${dataNaTela(guardadaAte)}.`,
          'OK',
          { duration: 12000 },
        );
      });
  }
}
