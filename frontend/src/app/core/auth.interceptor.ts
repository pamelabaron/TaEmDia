import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { motivoDoErro } from './erros';
import { AssinaturaNecessariaDialog } from './assinatura-necessaria.dialog';

/**
 * O texto que o servidor manda quando a conta ou o IP foram bloqueados pela
 * administração (backend/app/modules/monitoramento/porteiro.py).
 */
export const ACESSO_BLOQUEADO = 'Acesso bloqueado pela administração.';

/** Evita empilhar diálogos quando a tela dispara várias chamadas de uma vez. */
let dialogoAberto = false;

/**
 * Anexa o token JWT em toda requisição e trata três respostas de forma única:
 *
 * - **401**: a sessão caiu. Encerra e volta para a apresentação.
 * - **402**: a assinatura venceu. Quem decide isso é o servidor; aqui só
 *   traduzimos a recusa em uma mensagem com o caminho para resolver.
 * - **403 de bloqueio**: a administração bloqueou a conta. Encerra a sessão e
 *   diz o motivo. Sem isso cada tela mostrava "Não deu para carregar", como
 *   se fosse a conexão.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const dialog = inject(MatDialog);
  const aviso = inject(MatSnackBar);
  const token = auth.getToken();

  const reqAutenticada = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(reqAutenticada).pipe(
    catchError((erro) => {
      if (erro.status === 401) {
        auth.sair();
        router.navigate(['/login']);
      }
      // Só na primeira recusa: a tela dispara várias chamadas juntas, e uma
      // pilha de avisos iguais não ajuda ninguém.
      if (erro.status === 403 && erro.error?.detail === ACESSO_BLOQUEADO && auth.logado()) {
        auth.sair();
        aviso.open('Seu acesso foi bloqueado pela administração do sistema.', 'OK', { duration: 10000 });
      }

      // O diálogo responde a uma AÇÃO da pessoa. Uma leitura que falha ao
      // abrir a tela (o cartão do WhatsApp, por exemplo) não deve abrir nada:
      // a própria tela mostra que aquilo depende de assinatura.
      const foiAcao = req.method !== 'GET';

      if (erro.status === 402 && foiAcao && !dialogoAberto) {
        dialogoAberto = true;
        dialog
          .open(AssinaturaNecessariaDialog, {
            width: '440px',
            maxWidth: 'calc(100vw - 32px)',
            data: {
              mensagem:
                motivoDoErro(erro, 'Sua assinatura venceu. Renove para continuar.'),
            },
          })
          .afterClosed()
          .subscribe(() => (dialogoAberto = false));
      }

      return throwError(() => erro);
    }),
  );
};
