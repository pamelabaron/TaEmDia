import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { AuthService } from '../../core/auth.service';
import { ExcluirContaComponent, ExcluirContaDialog } from './excluir-conta.component';

/** Exclusão da própria conta (RN-E01): confirmação pelo e-mail, prazo para voltar. */
describe('ExcluirContaDialog', () => {
  let http: HttpTestingController;
  let fechar: jasmine.Spy;

  beforeEach(() => {
    fechar = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      imports: [ExcluirContaDialog],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations(),
        { provide: MatDialogRef, useValue: { close: fechar } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).vendedor.set({
      id: '1', google_email: 'ana@exemplo.com', nome: 'Ana', whatsapp_numero: null,
      foto_url: null, administrador: false,
    });
  });

  afterEach(() => http.verify());

  it('só libera o botão quando o e-mail digitado é o da conta', () => {
    const c = TestBed.createComponent(ExcluirContaDialog).componentInstance;
    c.confirmacao.set('outra@exemplo.com');
    expect(c.confere()).toBeFalse();
    c.confirmacao.set('  ANA@exemplo.com ');
    expect(c.confere()).toBeTrue();
  });

  it('manda o e-mail ao servidor e fecha com a data até quando dá para voltar', () => {
    const c = TestBed.createComponent(ExcluirContaDialog).componentInstance;
    c.confirmacao.set('ana@exemplo.com');
    c.excluir();
    const req = http.expectOne((r) => r.url.endsWith('/auth/me') && r.method === 'DELETE');
    expect(req.request.body).toEqual({ confirmacao: 'ana@exemplo.com' });
    req.flush({ guardada_ate: '2027-01-01' });
    expect(fechar).toHaveBeenCalledWith('2027-01-01');
  });

  it('não chama o servidor enquanto o e-mail não confere', () => {
    const c = TestBed.createComponent(ExcluirContaDialog).componentInstance;
    c.confirmacao.set('errado@exemplo.com');
    c.excluir();
    http.expectNone(() => true);
  });

  it('se o servidor recusa, mostra o motivo e não fecha', () => {
    const c = TestBed.createComponent(ExcluirContaDialog).componentInstance;
    c.confirmacao.set('ana@exemplo.com');
    c.excluir();
    http.expectOne(() => true).flush(
      { detail: 'O e-mail digitado não é o desta conta. Confira e tente de novo.' },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(c.erro()).toContain('Confira e tente de novo');
    expect(c.enviando()).toBeFalse();
    expect(fechar).not.toHaveBeenCalled();
  });
});

describe('ExcluirContaComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ExcluirContaComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations(), provideRouter([])],
    });
  });

  it('depois de excluir, encerra a sessão e diz até quando dá para voltar', () => {
    const sair = spyOn(TestBed.inject(AuthService), 'sair');
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    spyOn(TestBed.inject(MatDialog), 'open').and.returnValue(
      { afterClosed: () => of('2027-01-01') } as never,
    );
    TestBed.createComponent(ExcluirContaComponent).componentInstance.abrir();
    expect(sair).toHaveBeenCalled();
    expect(aviso.calls.mostRecent().args[0]).toContain('01/01/2027');
  });

  it('cancelar o diálogo não mexe em nada', () => {
    const sair = spyOn(TestBed.inject(AuthService), 'sair');
    spyOn(TestBed.inject(MatDialog), 'open').and.returnValue(
      { afterClosed: () => of(undefined) } as never,
    );
    TestBed.createComponent(ExcluirContaComponent).componentInstance.abrir();
    expect(sair).not.toHaveBeenCalled();
  });
});
