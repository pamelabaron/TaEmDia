import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { ExcluirContaComponent } from './excluir-conta.component';
import { MinhaAssinaturaComponent } from './minha-assinatura.component';

/** Tela própria da assinatura. O cartão já existia; aqui ele ganha título e
 *  endereço, para o menu da pessoa levar direto ao assunto. No fim fica a
 *  exclusão da conta, que a administração não tem (o servidor também recusa). */
@Component({
  selector: 'app-pagina-assinatura',
  standalone: true,
  imports: [MinhaAssinaturaComponent, ExcluirContaComponent],
  template: `
    <div class="pagina-config">
      <h2>Minha assinatura</h2>
      <p class="ajuda">Como está a sua assinatura e os comprovantes que você já mandou.</p>
      <app-minha-assinatura />
      @if (!auth.administrador()) {
        <app-excluir-conta />
      }
    </div>
  `,
  styles: [`h2 { margin: 0; }`],
})
export class PaginaAssinaturaComponent {
  readonly auth = inject(AuthService);
}
