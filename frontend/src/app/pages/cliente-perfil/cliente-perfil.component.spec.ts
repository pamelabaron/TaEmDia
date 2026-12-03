import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { MatSnackBar } from '@angular/material/snack-bar';

import { ClientePerfilComponent } from './cliente-perfil.component';
import { Parcela, PerfilCliente, Venda } from '../../core/vendas.service';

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
    c.nova = { valor: '300,00', num_parcelas: 3, data_primeira_parcela: '2026-12-01' };
    c.cancelarVenda();
    expect(c.mostrarForm()).toBeFalse();
    expect(c.nova).toEqual({ valor: '', num_parcelas: 1, data_primeira_parcela: '' });
  });
});

/** Editar e excluir o cliente, pelo perfil dele. */
describe('ClientePerfilComponent: editar e excluir o cliente', () => {
  let http: HttpTestingController;
  let router: Router;

  const perfil: PerfilCliente = {
    id: 'c1', nome: 'Ana Souza', whatsapp_numero: '5547999990000',
    whatsapp_formatado: '55 (47) 99999-0000', cpf_formatado: '529.982.247-25',
    cpf: '52998224725', endereco: 'Rua das Flores, 10', envio_auto_ativo: true,
    saldo_devedor: 0, vendas: [],
  };

  /** Abre a tela já com o perfil carregado. */
  function abrir() {
    const fixture = TestBed.createComponent(ClientePerfilComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/clientes/c1/perfil')).flush(perfil);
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
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  it('abre o formulário preenchido com os dados de hoje', () => {
    const c = abrir();
    c.abrirEdicao();
    expect(c.editando()).toBeTrue();
    expect(c.edicao).toEqual({ nome: 'Ana Souza', cpf: '529.982.247-25', endereco: 'Rua das Flores, 10' });
  });

  it('manda um PATCH só com nome, CPF sem pontuação e endereço', () => {
    const c = abrir();
    c.abrirEdicao();
    c.edicao = { nome: '  Ana Lima  ', cpf: '529.982.247-25', endereco: '' };
    c.salvarEdicao();

    const req = http.expectOne((r) => r.url.endsWith('/clientes/c1') && r.method === 'PATCH');
    // Endereço apagado vai como null: é assim que a API sabe que deve apagar.
    expect(req.request.body).toEqual({ nome: 'Ana Lima', cpf: '52998224725', endereco: null });
    req.flush({});
    expect(c.editando()).toBeFalse();
    // Depois de salvar, recarrega o perfil para mostrar o que ficou gravado.
    http.expectOne((r) => r.url.endsWith('/clientes/c1/perfil')).flush(perfil);
  });

  it('não chama a API com CPF inválido nem com nome curto demais', () => {
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const c = abrir();
    c.abrirEdicao();

    c.edicao.cpf = '111.111.111-11';
    c.salvarEdicao();
    expect(aviso.calls.mostRecent().args[0]).toContain('CPF inválido');

    c.edicao = { nome: 'A', cpf: '', endereco: '' };
    c.salvarEdicao();
    expect(aviso.calls.mostRecent().args[0]).toContain('pelo menos 2 letras');
    // O afterEach confere que nenhuma chamada saiu.
  });

  it('quando a API recusa a edição, fica no formulário e diz o motivo', () => {
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const c = abrir();
    c.abrirEdicao();
    c.salvarEdicao();
    http.expectOne((r) => r.method === 'PATCH')
      .flush({ detail: 'Cliente não encontrado.' }, { status: 404, statusText: 'Not Found' });
    expect(c.editando()).toBeTrue();
    expect(c.salvando()).toBeFalse();
    expect(aviso.calls.mostRecent().args[0]).toBe('Cliente não encontrado.');
  });

  it('o primeiro clique em excluir só pergunta, sem chamar a API', () => {
    const c = abrir();
    c.pedirExclusao();
    expect(c.confirmandoExclusao()).toBeTrue();
    c.cancelarExclusao();
    expect(c.confirmandoExclusao()).toBeFalse();
  });

  it('confirmando, manda o DELETE e volta para a lista de clientes', () => {
    const navegar = spyOn(router, 'navigate');
    const c = abrir();
    c.pedirExclusao();
    c.excluir();
    http.expectOne((r) => r.url.endsWith('/clientes/c1') && r.method === 'DELETE').flush(null, { status: 204, statusText: 'No Content' });
    expect(navegar).toHaveBeenCalledWith(['/clientes']);
  });

  it('se a exclusão falhar, o cliente continua na tela', () => {
    const navegar = spyOn(router, 'navigate');
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const c = abrir();
    c.pedirExclusao();
    c.excluir();
    http.expectOne((r) => r.method === 'DELETE').flush({}, { status: 500, statusText: 'Erro' });
    expect(navegar).not.toHaveBeenCalled();
    expect(c.salvando()).toBeFalse();
    expect(aviso.calls.mostRecent().args[0]).toContain('não foi excluído');
  });
});


/** Editar a venda, o valor com duas casas e a cobrança automática do cliente. */
describe('ClientePerfilComponent: venda e cobrança do cliente', () => {
  let http: HttpTestingController;

  const dia = new Date();
  const hoje = dia.toISOString().slice(0, 10);
  const parcela = (id: string, status: Parcela['status']): Parcela => ({
    id, numero_parcela: 1, valor: 150, data_vencimento: hoje, data_pagamento: null, status,
  });
  const venda = (parcelas: Parcela[]): Venda => ({
    id: 'v1', cliente_id: 'c1', valor_total: 1234.5, num_parcelas: 2, data_primeira_parcela: hoje,
    status: 'ativa', criado_em: hoje, parcelas,
  });
  const perfil = (vendas: Venda[]): PerfilCliente => ({
    id: 'c1', nome: 'Ana', whatsapp_numero: '5547999990000', whatsapp_formatado: '',
    cpf_formatado: '', cpf: null, endereco: null, envio_auto_ativo: true, saldo_devedor: 0, vendas,
  });

  function abrir(vendas: Venda[] = []) {
    const fixture = TestBed.createComponent(ClientePerfilComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/clientes/c1/perfil')).flush(perfil(vendas));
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

  it('a nova venda manda o valor como número, a partir do texto com centavos', () => {
    const c = abrir();
    c.nova = { valor: '1.234,56', num_parcelas: 2, data_primeira_parcela: hoje };
    c.salvarVenda();
    const req = http.expectOne((r) => r.url.endsWith('/vendas') && r.method === 'POST');
    expect(req.request.body.valor_total).toBe(1234.56);
    req.flush({});
    http.expectOne((r) => r.url.endsWith('/clientes/c1/perfil')).flush(perfil([]));
  });

  it('valor abaixo de R$ 1,00 não chega na API', () => {
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const c = abrir();
    c.nova = { valor: '0,50', num_parcelas: 1, data_primeira_parcela: hoje };
    c.salvarVenda();
    expect(aviso.calls.mostRecent().args[0]).toContain('pelo menos R$ 1,00');
  });

  it('só oferece editar a venda que não tem parcela paga nem aguardando', () => {
    const c = abrir();
    expect(c.podeEditar(venda([parcela('p1', 'pendente'), parcela('p2', 'atrasada')]))).toBeTrue();
    expect(c.podeEditar(venda([parcela('p1', 'paga')]))).toBeFalse();
    expect(c.podeEditar(venda([parcela('p1', 'aguardando_confirmacao')]))).toBeFalse();
    expect(c.podeEditar({ ...venda([parcela('p1', 'pendente')]), status: 'cancelada' })).toBeFalse();
  });

  it('a edição abre preenchida, com o valor em reais e centavos', () => {
    const c = abrir();
    c.abrirEdicaoVenda(venda([parcela('p1', 'pendente')]));
    expect(c.vendaEmEdicao()).toBe('v1');
    expect(c.edicaoVenda).toEqual({ valor: '1.234,50', num_parcelas: 2, data_primeira_parcela: hoje });
  });

  it('salvar a edição manda um PATCH com o novo parcelamento', () => {
    const c = abrir();
    c.abrirEdicaoVenda(venda([parcela('p1', 'pendente')]));
    c.edicaoVenda.num_parcelas = 4;
    c.salvarEdicaoVenda('v1');
    const req = http.expectOne((r) => r.url.endsWith('/vendas/v1') && r.method === 'PATCH');
    expect(req.request.body).toEqual({ valor_total: 1234.5, num_parcelas: 4, data_primeira_parcela: hoje });
    req.flush({});
    expect(c.vendaEmEdicao()).toBeNull();
    http.expectOne((r) => r.url.endsWith('/clientes/c1/perfil')).flush(perfil([]));
  });

  it('quando a API recusa a edição, mostra o motivo dela', () => {
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const c = abrir();
    c.abrirEdicaoVenda(venda([parcela('p1', 'pendente')]));
    c.salvarEdicaoVenda('v1');
    http.expectOne((r) => r.method === 'PATCH').flush(
      { detail: 'Esta venda já tem parcela paga ou aguardando conferência. Para mudar, cancele e lance de novo.' },
      { status: 409, statusText: 'Conflict' });
    expect(aviso.calls.mostRecent().args[0]).toContain('cancele e lance de novo');
    expect(c.vendaEmEdicao()).toBe('v1');
  });

  it('desligar a cobrança automática do cliente manda só essa mudança', () => {
    const c = abrir();
    c.alterarCobrancaAutomatica(false);
    const req = http.expectOne((r) => r.url.endsWith('/clientes/c1') && r.method === 'PATCH');
    expect(req.request.body).toEqual({ envio_auto_ativo: false });
    req.flush({});
    http.expectOne((r) => r.url.endsWith('/clientes/c1/perfil')).flush(perfil([]));
  });

  it('no simulador, o "Cobrar" não diz que a mensagem foi enviada', () => {
    const aviso = spyOn(TestBed.inject(MatSnackBar), 'open');
    const c = abrir();
    c.cobrar('p1');
    http.expectOne((r) => r.url.endsWith('/cobrancas/p1/disparar')).flush({ simulada: true });
    expect(aviso.calls.mostRecent().args[0]).toContain('Modo simulador');
  });
});
