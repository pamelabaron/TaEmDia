import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth.service';
import { AssinaturaService } from '../../core/assinatura.service';

/**
 * Lê o que o servidor mandou no fragmento da URL: "#token=XXX", e
 * "&reativada=1" quando o login desfez uma exclusão de conta (RN-E01).
 */
export function lerRetornoDoLogin(hash: string): { token: string | null; reativada: boolean } {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return { token: params.get('token'), reativada: params.get('reativada') === '1' };
}

@Component({
  selector: 'app-callback',
  standalone: true,
  imports: [MatProgressSpinnerModule],
  template: `
    <div class="callback">
      <mat-spinner diameter="40"></mat-spinner>
      <p>Entrando…</p>
    </div>
  `,
  styles: [`
    .callback {
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; min-height: 60vh; gap: 16px; color: var(--texto-suave);
    }
  `],
})
export class CallbackComponent implements OnInit {
  private auth = inject(AuthService);
  private assinatura = inject(AssinaturaService);
  private router = inject(Router);
  private aviso = inject(MatSnackBar);

  ngOnInit(): void {
    // O backend redireciona para cá com o token no fragmento: /auth/callback#token=XXX
    const { token, reativada } = lerRetornoDoLogin(window.location.hash);
    if (token) {
      this.auth.salvarToken(token);
      // Carrega papel e vigência antes de entrar: a barra e a faixa dependem disso.
      this.auth.me().subscribe({ error: () => undefined });
      this.assinatura.carregar().subscribe({ error: () => undefined });
      this.router.navigate(['/painel']);
      if (reativada) {
        this.aviso.open('Sua conta foi reativada. Está tudo como você deixou.', 'OK', { duration: 10000 });
      }
    } else {
      this.router.navigate(['/login']);
    }
  }
}
