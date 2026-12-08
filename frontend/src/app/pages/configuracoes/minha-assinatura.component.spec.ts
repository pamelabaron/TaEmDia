import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { MatSnackBar } from '@angular/material/snack-bar';

import { MinhaAssinaturaComponent } from './minha-assinatura.component';

/** O envio do comprovante tem Cancelar ao lado de Enviar. */
describe('MinhaAssinaturaComponent: cancelar o envio', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MinhaAssinaturaComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('arquivo acima de 5 MB é recusado na hora, com o motivo', () => {
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const fixture = TestBed.createComponent(MinhaAssinaturaComponent);
    fixture.detectChanges();
    http.match(() => true);
    const c = fixture.componentInstance;
    const grande = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'foto.png');
    const campo = { files: [grande], value: 'foto.png' };

    c.escolher({ target: campo } as unknown as Event);

    expect(c.arquivo()).toBeNull();
    expect(aviso.calls.mostRecent().args[0]).toContain('5 MB');
    // O campo é esvaziado: escolher o mesmo arquivo de novo tem de avisar de novo.
    expect(campo.value).toBe('');
  });

  it('arquivo dentro do limite é aceito', () => {
    const fixture = TestBed.createComponent(MinhaAssinaturaComponent);
    fixture.detectChanges();
    http.match(() => true);
    const c = fixture.componentInstance;
    c.escolher({ target: { files: [new File(['x'], 'comprovante.png')], value: 'x' } } as unknown as Event);
    expect(c.arquivo()?.name).toBe('comprovante.png');
  });

  it('volta o valor ao da mensalidade e esquece o arquivo escolhido', () => {
    const fixture = TestBed.createComponent(MinhaAssinaturaComponent);
    fixture.detectChanges();
    http.match(() => true);
    const c = fixture.componentInstance;
    c.dados.set({ valor_mensal: 39.9 } as never);
    c.valor = 10;
    c.arquivo.set(new File(['x'], 'comprovante.png'));

    c.cancelarEnvio();

    expect(c.valor).toBe(39.9);
    expect(c.arquivo()).toBeNull();
  });
});
