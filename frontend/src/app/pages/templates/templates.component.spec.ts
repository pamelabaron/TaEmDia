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
    is_padrao: true, ativo: true, em_uso: true,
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

/** RF21: vários textos por tipo, um em uso. */
describe('TemplatesComponent: textos próprios', () => {
  let http: HttpTestingController;

  const PADRAO = {
    id: 'p1', tipo: 'lembrete', titulo: 'Padrão', corpo: 'Oi {nome_cliente}',
    is_padrao: true, ativo: true, em_uso: true,
  };
  const MEU = {
    id: 'm1', tipo: 'lembrete', titulo: 'Meu texto', corpo: 'Olá {nome_cliente}',
    is_padrao: false, ativo: true, em_uso: false,
  };

  function abrir(lista: unknown[] = [{ ...PADRAO }, { ...MEU }]) {
    const fixture = TestBed.createComponent(TemplatesComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/templates') && r.method === 'GET').flush(lista);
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

  it('abre cada tipo mostrando o texto em uso', () => {
    const c = abrir([{ ...MEU }, { ...PADRAO }]);
    expect(c.atual('lembrete')?.id).toBe('p1');
    expect(c.textosDe('lembrete').map((t) => t.id)).toEqual(['p1', 'm1']);
  });

  it('novo texto abre um rascunho e, ao salvar, cria e passa a usar', () => {
    const c = abrir();
    c.novo('lembrete');
    const r = c.atual('lembrete')!;
    r.titulo = 'Bem gentil';
    r.corpo = 'Oi, {nome_cliente}, tudo bem?';
    c.salvar(r);
    const req = http.expectOne((q) => q.url.endsWith('/templates') && q.method === 'POST');
    expect(req.request.body).toEqual({
      tipo: 'lembrete', titulo: 'Bem gentil', corpo: 'Oi, {nome_cliente}, tudo bem?', usar: true,
    });
    req.flush({ ...MEU, id: 'n1', em_uso: true });
    http.expectOne((q) => q.url.endsWith('/templates') && q.method === 'GET')
      .flush([{ ...PADRAO, em_uso: false }, { ...MEU }, { ...MEU, id: 'n1', em_uso: true }]);
    expect(c.atual('lembrete')?.id).toBe('n1');
  });

  it('cancelar o rascunho volta ao texto em uso', () => {
    const c = abrir();
    c.novo('lembrete');
    c.cancelar(c.atual('lembrete')!);
    expect(c.atual('lembrete')?.id).toBe('p1');
  });

  it('usar este texto troca o que sai nas cobranças', () => {
    const c = abrir();
    c.selecionar('lembrete', 'm1');
    c.usar(c.atual('lembrete')!);
    http.expectOne((q) => q.url.endsWith('/templates/m1/usar') && q.method === 'POST').flush({ ...MEU, em_uso: true });
    http.expectOne((q) => q.method === 'GET').flush([{ ...PADRAO, em_uso: false }, { ...MEU, em_uso: true }]);
    expect(c.atual('lembrete')?.em_uso).toBeTrue();
  });

  it('só oferece excluir texto próprio fora de uso', () => {
    const c = abrir();
    expect(c.podeExcluir(c.textosDe('lembrete')[0])).toBeFalse();
    expect(c.podeExcluir(c.textosDe('lembrete')[1])).toBeTrue();
  });

  it('excluir apaga e volta ao texto em uso', () => {
    const c = abrir();
    c.selecionar('lembrete', 'm1');
    c.excluir(c.atual('lembrete')!);
    http.expectOne((q) => q.url.endsWith('/templates/m1') && q.method === 'DELETE').flush(null);
    http.expectOne((q) => q.method === 'GET').flush([{ ...PADRAO }]);
    expect(c.atual('lembrete')?.id).toBe('p1');
  });

  it('a chave Ligada vale para o tipo e grava na hora', () => {
    const c = abrir();
    c.alternar('lembrete', false);
    const req = http.expectOne((q) => q.url.endsWith('/templates/p1') && q.method === 'PATCH');
    expect(req.request.body).toEqual({ ativo: false });
    req.flush({ ...PADRAO, ativo: false });
    expect(c.textosDe('lembrete').every((t) => !t.ativo)).toBeTrue();
  });
});
