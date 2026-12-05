import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatSnackBar } from '@angular/material/snack-bar';

import { ACESSO_BLOQUEADO, authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

/**
 * Conta ou IP bloqueados pela administração recebem 403 em tudo. Sem tratar,
 * cada tela mostrava "Não deu para carregar", como se fosse a conexão, e a
 * pessoa ficava tentando de novo sem saber o motivo.
 */
describe('authInterceptor: acesso bloqueado', () => {
  let http: HttpClient;
  let servidor: HttpTestingController;
  let aviso: jasmine.SpyObj<MatSnackBar>;

  beforeEach(() => {
    localStorage.setItem('taemdia_token', 'token-de-teste');
    aviso = jasmine.createSpyObj('MatSnackBar', ['open']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        { provide: MatSnackBar, useValue: aviso },
      ],
    });
    http = TestBed.inject(HttpClient);
    servidor = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    servidor.verify();
    localStorage.clear();
  });

  it('encerra a sessão e diz o motivo', () => {
    http.get('/clientes').subscribe({ error: () => undefined });
    servidor.expectOne('/clientes').flush({ detail: ACESSO_BLOQUEADO }, { status: 403, statusText: 'Forbidden' });

    expect(TestBed.inject(AuthService).logado()).toBeFalse();
    expect(aviso.open).toHaveBeenCalledTimes(1);
    expect(aviso.open.calls.mostRecent().args[0]).toContain('bloqueado');
  });

  it('outro 403 (tela só da administração) não derruba a sessão', () => {
    http.get('/admin/comprovantes').subscribe({ error: () => undefined });
    servidor.expectOne('/admin/comprovantes')
      .flush({ detail: 'Acesso restrito à administração.' }, { status: 403, statusText: 'Forbidden' });

    expect(TestBed.inject(AuthService).logado()).toBeTrue();
    expect(aviso.open).not.toHaveBeenCalled();
  });
});
