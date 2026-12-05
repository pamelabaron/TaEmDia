import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { AvisoWhatsappComponent } from './aviso-whatsapp.component';

/** RF28: o painel avisa quando o WhatsApp cai, e só nesse caso. */
describe('AvisoWhatsappComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AvisoWhatsappComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function montar(situacao: string | null) {
    const fixture = TestBed.createComponent(AvisoWhatsappComponent);
    fixture.detectChanges();
    const req = http.expectOne((r) => r.url.endsWith('/whatsapp/conectado'));
    if (situacao === null) {
      req.flush({}, { status: 500, statusText: 'Erro' });
    } else {
      req.flush({ situacao });
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('desconectado: mostra a faixa com o caminho para conectar', () => {
    const el = montar('desconectado');
    expect(el.textContent).toContain('desconectado');
    expect(el.querySelector('a[href="/whatsapp"]')).not.toBeNull();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
  });

  for (const situacao of ['conectado', 'simulador', 'indisponivel']) {
    it(`${situacao}: não mostra nada`, () => {
      expect(montar(situacao).textContent?.trim()).toBe('');
    });
  }

  it('se a consulta falhar, não acusa desconexão', () => {
    expect(montar(null).textContent?.trim()).toBe('');
  });
});
