import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { ConfigResumoComponent } from './resumo.component';

/**
 * O número que recebe o resumo aparece e é digitado no formato pedido pela
 * autora em 2026-11-11: "(47) 99999-0000". O servidor guarda com o 55.
 */
describe('ConfigResumoComponent: número do resumo', () => {
  let http: HttpTestingController;

  function abrir(whatsappResumo: string | null) {
    const fixture = TestBed.createComponent(ConfigResumoComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/configuracoes')).flush({
      id: 'cfg1', envio_auto_global: true, dias_antecedencia_lembrete: 3,
      horario_resumo: '20:00:00', resumo_ativo: true, canal_resumo: 'whatsapp',
      email_resumo: null, whatsapp_resumo: whatsappResumo,
    });
    // O resto da tela (dias e resumo do dia) não importa aqui.
    http.match(() => true);
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ConfigResumoComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('mostra o número guardado no formato da tela, sem o 55', () => {
    const c = abrir('5547999990000');
    expect(c.config?.whatsapp_resumo).toBe('(47) 99999-0000');
  });

  it('abrir a tela não conta como mudança', () => {
    expect(abrir('5547999990000').mudou()).toBeFalse();
  });

  it('apagar o número manda o campo vazio de verdade, para o servidor limpar', () => {
    const c = abrir('5547999990000');
    c.config!.whatsapp_resumo = '';
    c.salvar();
    const pedido = http.expectOne((r) => r.method === 'PATCH' && r.url.endsWith('/configuracoes'));
    // "undefined" some do pedido e o servidor entende "não mudou": o número
    // antigo continuava recebendo o resumo.
    expect(pedido.request.body.whatsapp_resumo).toBeNull();
    pedido.flush({
      id: 'cfg1', envio_auto_global: true, dias_antecedencia_lembrete: 3,
      horario_resumo: '20:00:00', resumo_ativo: true, canal_resumo: 'whatsapp',
      email_resumo: null, whatsapp_resumo: null,
    });
  });

  it('formata o número enquanto a pessoa digita', () => {
    const c = abrir(null);
    const campo = document.createElement('input');
    campo.value = '47988880000';
    c.aoDigitarWhatsapp({ target: campo } as unknown as Event);
    expect(c.config?.whatsapp_resumo).toBe('(47) 98888-0000');
    expect(c.mudou()).toBeTrue();
  });
});
