import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CobrancasService } from './cobrancas.service';

/**
 * Faixa do painel quando o WhatsApp está desconectado (RF28).
 *
 * Só aparece com certeza de desconexão. Serviço fora do ar ou consulta que
 * falhou não acendem nada: acusar desconexão sem ter certeza mandaria a
 * pessoa reconectar um número que está funcionando.
 */
@Component({
  selector: 'app-aviso-whatsapp',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    @if (desconectado()) {
      <div class="aviso" role="alert">
        <mat-icon aria-hidden="true">portable_wifi_off</mat-icon>
        <p>
          <strong>Seu WhatsApp está desconectado.</strong>
          As cobranças automáticas não estão saindo até você conectar o número de novo.
        </p>
        <a mat-flat-button class="botao" routerLink="/whatsapp">Conectar</a>
      </div>
    }
  `,
  styles: [`
    .aviso {
      display: flex; align-items: center; gap: var(--vao-dentro);
      background: var(--alerta-bg); border: 1px solid var(--alerta);
      border-radius: var(--raio); padding: 12px 16px; margin-bottom: var(--vao-grupo);
    }
    .aviso mat-icon { color: var(--alerta); flex-shrink: 0; }
    p { margin: 0; flex: 1; color: var(--texto); }
    strong { display: block; }
    /* Cor de estado no escuro é clara: leva texto escuro, nunca branco. */
    .botao { background: var(--alerta); color: var(--fundo-900); flex-shrink: 0; }
    @media (max-width: 600px) {
      .aviso { flex-wrap: wrap; }
      .botao { width: 100%; }
    }
  `],
})
export class AvisoWhatsappComponent implements OnInit {
  private cobrancas = inject(CobrancasService);
  readonly desconectado = signal(false);

  ngOnInit(): void {
    this.cobrancas.situacaoWhatsApp().subscribe({
      next: (r) => this.desconectado.set(r.situacao === 'desconectado'),
      error: () => this.desconectado.set(false),
    });
  }
}
