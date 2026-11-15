import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { TemplatesComponent } from './templates.component';

/**
 * Cada mensagem tem Salvar e Cancelar juntos (pedido da autora em
 * 2026-11-11). Cancelar volta ao último texto salvo, e os dois só acendem
 * quando algo mudou, como nas telas de configuração.
 */
describe('TemplatesComponent: Salvar e Cancelar', () => {
  let http: HttpTestingController;

  const MODELO = {
    id: 't1', tipo: 'atraso', titulo: 'Atraso', corpo: 'Olá {nome}',
    is_padrao: true, ativo: true,
  };

  function abrir() {
    const fixture = TestBed.createComponent(TemplatesComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/templates')).flush([{ ...MODELO }]);
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TemplatesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('nasce sem mudança', () => {
    const c = abrir();
    expect(c.mudou(c.templates[0])).toBeFalse();
  });

  it('acende quando o texto muda', () => {
    const c = abrir();
    c.templates[0].corpo = 'Outro texto';
    expect(c.mudou(c.templates[0])).toBeTrue();
  });

  it('cancelar volta ao texto salvo', () => {
    const c = abrir();
    const t = c.templates[0];
    t.corpo = 'Outro texto';
    t.ativo = false;
    c.cancelar(t);
    expect(t.corpo).toBe('Olá {nome}');
    expect(t.ativo).toBeTrue();
    expect(c.mudou(t)).toBeFalse();
  });

  it('depois de salvar, o salvo vira a nova referência', () => {
    const c = abrir();
    const t = c.templates[0];
    t.corpo = 'Texto novo';
    c.salvar(t);
    http.expectOne((r) => r.url.endsWith('/templates/t1')).flush({ ...MODELO, corpo: 'Texto novo' });
    expect(c.mudou(t)).toBeFalse();
    c.cancelar(t);
    expect(t.corpo).toBe('Texto novo');
  });
});
