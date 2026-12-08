import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { ConfigWhatsappComponent } from './whatsapp.component';

/**
 * A pessoa lê o QR Code com o celular e olha para a tela. Antes nada mudava
 * até ela recarregar a página, e o código vencia em menos de um minuto.
 */
describe('ConfigWhatsappComponent', () => {
  let http: HttpTestingController;

  const ESPERANDO = {
    conectado: false, numero: null, qrcode: 'data:image/png;base64,QR',
    detalhe: 'Leia o código com o WhatsApp do celular.', modo_simulador: false,
  };
  const CONECTADO = {
    conectado: true, numero: '(47) 99999-0001', qrcode: null,
    detalhe: 'As cobranças saem por este número.', modo_simulador: false,
  };

  const pedido = () => http.expectOne((r) => r.url.endsWith('/whatsapp/status'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ConfigWhatsappComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('enquanto espera o QR Code, confere sozinha se o celular já leu', fakeAsync(() => {
    const fixture = TestBed.createComponent(ConfigWhatsappComponent);
    fixture.detectChanges();
    pedido().flush(ESPERANDO);

    tick(5000);
    pedido().flush(CONECTADO);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()?.conectado).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('(47) 99999-0001');

    // Conectou: para de perguntar.
    tick(20000);
    http.expectNone((r) => r.url.endsWith('/whatsapp/status'));
  }));

  it('não mostra o esqueleto de carregamento a cada conferência', fakeAsync(() => {
    const fixture = TestBed.createComponent(ConfigWhatsappComponent);
    fixture.detectChanges();
    pedido().flush(ESPERANDO);
    tick(5000);
    expect(fixture.componentInstance.carregando()).toBeFalse();
    pedido().flush(ESPERANDO);
    fixture.destroy();
    discardPeriodicTasks();
  }));

  it('sair da tela para de perguntar', fakeAsync(() => {
    const fixture = TestBed.createComponent(ConfigWhatsappComponent);
    fixture.detectChanges();
    pedido().flush(ESPERANDO);
    fixture.destroy();
    tick(20000);
    http.expectNone((r) => r.url.endsWith('/whatsapp/status'));
  }));

  it('no simulador não fica perguntando', fakeAsync(() => {
    const fixture = TestBed.createComponent(ConfigWhatsappComponent);
    fixture.detectChanges();
    pedido().flush({ ...CONECTADO, numero: '(simulador)', modo_simulador: true });
    tick(20000);
    http.expectNone((r) => r.url.endsWith('/whatsapp/status'));
  }));
});
