import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { MatSnackBar } from '@angular/material/snack-bar';

import { ClientePerfilComponent } from './cliente-perfil.component';

/** O formulário de nova venda tem Cancelar ao lado de "Registrar venda". */
describe('ClientePerfilComponent: cancelar a nova venda', () => {
  let http: HttpTestingController;

  function abrir() {
    const fixture = TestBed.createComponent(ClientePerfilComponent);
    fixture.detectChanges();
    // O perfil em si não importa aqui.
    http.match(() => true);
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ClientePerfilComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'c1' }) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('quando o servidor recusa a cobrança, mostra o motivo que ele deu', () => {
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const c = abrir();
    c.cobrar('p1');
    http.expectOne((r) => r.url.endsWith('/cobrancas/p1/disparar'))
      .flush({ detail: 'Esta parcela já está paga.' }, { status: 409, statusText: 'Conflict' });
    expect(aviso.calls.mostRecent().args[0]).toBe('Esta parcela já está paga.');
  });

  it('limpa o que foi digitado e fecha o formulário', () => {
    const c = abrir();
    c.mostrarForm.set(true);
    c.nova = { valor_total: 300, num_parcelas: 3, data_primeira_parcela: '2026-12-01' };
    c.cancelarVenda();
    expect(c.mostrarForm()).toBeFalse();
    expect(c.nova).toEqual({ valor_total: null, num_parcelas: 1, data_primeira_parcela: '' });
  });
});
