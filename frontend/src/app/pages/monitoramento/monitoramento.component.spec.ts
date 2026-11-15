import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { AuthService } from '../../core/auth.service';
import { RESPOSTAS_MONITORAMENTO } from '../../monitoramento.fixtures';
import { AbaIdentidadesComponent } from './aba-identidades.component';
import { MonitoramentoComponent } from './monitoramento.component';

/** Painel de monitoramento. Ver docs/especificacoes/painel-de-monitoramento.md. */
describe('MonitoramentoComponent', () => {
  let http: HttpTestingController;

  function responder() {
    for (const [caminho, corpo] of RESPOSTAS_MONITORAMENTO) {
      http.match((r) => r.url.split('?')[0].endsWith(caminho)).forEach((p) => p.flush(corpo as object));
    }
  }

  function abrir(admin: boolean, aba = 0, escolhido: string | null = null) {
    const fixture = TestBed.createComponent(MonitoramentoComponent);
    TestBed.inject(AuthService).administrador.set(admin);
    fixture.componentInstance.aba.set(aba);
    if (escolhido) fixture.componentInstance.contaDaJornada.set(escolhido);
    fixture.detectChanges();
    responder();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [MonitoramentoComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('quem não é da administração vê só o aviso, sem pedir nada ao servidor', () => {
    const f = abrir(false);
    expect(f.nativeElement.textContent).toContain('Área restrita');
    http.expectNone(() => true);
  });

  it('a visão geral mostra os números e desenha o gráfico', () => {
    const el: HTMLElement = abrir(true).nativeElement;
    expect(el.textContent).toContain('10.373');
    expect(el.textContent).toContain('1,84 s');
    expect(el.querySelector('svg.grafico path.linha')?.getAttribute('d')).toMatch(/^M/);
  });

  it('trocar o período pede os dados de novo, com o período novo', () => {
    const f = abrir(true);
    f.componentInstance.periodo.set('7d');
    f.detectChanges();
    const pedido = http.expectOne((r) => r.url.endsWith('/visao-geral'));
    expect(pedido.request.params.get('periodo')).toBe('7d');
    responder();
  });

  it('a Jornada traduz as rotas em frases', () => {
    const el: HTMLElement = abrir(true, 2, 'v1').nativeElement;
    expect(el.textContent).toContain('Abriu a lista de clientes');
    expect(el.textContent).toContain('Cancelou uma venda');
    expect(el.textContent).toContain('2×');
  });
});

describe('AbaIdentidadesComponent: bloquear pede confirmação', () => {
  let http: HttpTestingController;

  function abrir() {
    const fixture = TestBed.createComponent(AbaIdentidadesComponent);
    fixture.componentInstance.ngOnChanges();
    for (const [caminho, corpo] of RESPOSTAS_MONITORAMENTO) {
      http.match((r) => r.url.split('?')[0].endsWith(caminho)).forEach((p) => p.flush(corpo as object));
    }
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AbaIdentidadesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('conta o risco alto e crítico para o número da aba', () => {
    const c = abrir();
    expect(c.altoRiscoQtd()).toBe(2);
  });

  it('cancelar a confirmação não bloqueia nada', () => {
    const c = abrir();
    const conta = c.atores().find((a) => a.vendedor_id === 'v1')!;
    c.pedir(conta, 'conta', 'v1');
    expect(c.confirmando()?.tipo).toBe('conta');
    c.confirmando.set(null);
    http.expectNone((r) => r.method === 'POST');
  });

  it('confirmar bloqueia a conta escolhida', () => {
    const c = abrir();
    const conta = c.atores().find((a) => a.vendedor_id === 'v1')!;
    c.pedir(conta, 'conta', 'v1');
    c.confirmar();
    const pedido = http.expectOne((r) => r.url.endsWith('/contas/v1/bloquear'));
    expect(pedido.request.method).toBe('POST');
    pedido.flush(null);
    // Depois de bloquear, a lista é recarregada.
    http.match(() => true).forEach((p) => p.flush([]));
  });

  it('a busca filtra por e-mail ou IP', () => {
    const c = abrir();
    c.termo = '66.6';
    expect(c.visiveis().length).toBe(1);
    c.termo = 'comercial';
    expect(c.visiveis()[0].email).toBe('comercial@exemplo.com');
  });
});
