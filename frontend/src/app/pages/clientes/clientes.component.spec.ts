import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { ClientesComponent } from './clientes.component';

/**
 * O cadastro de cliente é a porta de entrada do sistema: número errado aqui
 * vira cobrança que não chega. Estes testes cobrem a conferência que acontece
 * antes de a tela chamar a API (RN-C01 e RN-C02).
 *
 * A API confere de novo, e isso tem teste próprio em
 * backend/tests/test_api_clientes.py. Aqui o que importa é a tela não deixar
 * a pessoa esperar a viagem até o servidor para descobrir um dígito faltando.
 */
describe('ClientesComponent', () => {
  let http: HttpTestingController;

  function criar() {
    const fixture = TestBed.createComponent(ClientesComponent);
    // O ngOnInit só roda no primeiro ciclo de detecção, não na criação. Sem
    // esta linha a tela nem chega a pedir a lista.
    fixture.detectChanges();
    // A tela pede a lista assim que abre. Responder mantém o teste limpo.
    http.expectOne((r) => r.url.endsWith('/clientes')).flush([]);
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ClientesComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('busca', () => {
    const DOIS = [
      { id: '1', nome: 'Rosangela Ferreira', whatsapp_numero: '5547999990000',
        whatsapp_formatado: '(47) 99999-0000', cpf: null, endereco: null,
        envio_auto_ativo: true, interacao_habilitada: true, ativo: true, criado_em: '2026-09-01T10:00:00' },
      { id: '2', nome: 'Marcos Lima', whatsapp_numero: '5511988887777',
        whatsapp_formatado: '(11) 98888-7777', cpf: null, endereco: null,
        envio_auto_ativo: true, interacao_habilitada: true, ativo: true, criado_em: '2026-09-01T10:00:00' },
    ];

    function comDoisClientes() {
      const c = criar();
      c.clientes.set(DOIS as never);
      // Lê uma vez antes de digitar, como a tela faz ao desenhar a lista.
      expect(c.filtrados().length).toBe(2);
      return c;
    }

    it('filtra pelo nome enquanto a pessoa digita', () => {
      const c = comDoisClientes();
      c.termo = 'rosa';
      expect(c.filtrados().map((x) => x.nome)).toEqual(['Rosangela Ferreira']);
    });

    it('acha pelo telefone do jeito que a pessoa digitar', () => {
      const c = comDoisClientes();
      for (const digitado of ['(11) 98888', '11 98888-7777', '1198888']) {
        c.termo = digitado;
        expect(c.filtrados().map((x) => x.nome)).withContext(digitado).toEqual(['Marcos Lima']);
      }
    });

    it('limpar a busca traz todo mundo de volta', () => {
      const c = comDoisClientes();
      c.termo = 'rosa';
      c.limparBusca();
      expect(c.filtrados().length).toBe(2);
    });
  });

  it('cancelar limpa o cadastro e fecha o formulário', () => {
    const c = criar();
    c.mostrarForm.set(true);
    c.novo = { nome: 'Rosa', codigo_pais: '351', whatsapp_numero: '(47) 9', cpf: '529', endereco: 'Rua' };
    c.cancelarCadastro();
    expect(c.mostrarForm()).toBeFalse();
    expect(c.novo).toEqual({ nome: '', codigo_pais: '55', whatsapp_numero: '', cpf: '', endereco: '' });
  });

  it('já abre com o 55 preenchido no código do país', () => {
    expect(criar().novo.codigo_pais).toBe('55');
  });

  it('não reclama enquanto o campo está vazio', () => {
    const c = criar();
    expect(c.erroTelefone()).toBe('');
    expect(c.erroCpf()).toBe('');
  });

  it('avisa que falta o DDD antes de chamar a API', () => {
    const c = criar();
    c.novo.whatsapp_numero = '999990000';
    expect(c.erroTelefone()).toContain('DDD');
  });

  it('mostra como o número vai ficar salvo', () => {
    const c = criar();
    c.novo.whatsapp_numero = '47999990000';
    expect(c.erroTelefone()).toBe('');
    expect(c.previaDoTelefone()).toBe('Será salvo como (47) 99999-0000');
  });

  it('formata o telefone enquanto a pessoa digita', () => {
    const c = criar();
    const campo = document.createElement('input');
    campo.value = '47999990000';
    c.aoDigitarTelefone({ target: campo } as unknown as Event);
    expect(c.novo.whatsapp_numero).toBe('(47) 99999-0000');
    expect(campo.value).toBe('(47) 99999-0000');
  });

  it('não força o formato brasileiro em número de outro país', () => {
    const c = criar();
    c.novo.codigo_pais = '351';
    const campo = document.createElement('input');
    campo.value = '912345678';
    c.aoDigitarTelefone({ target: campo } as unknown as Event);
    expect(c.novo.whatsapp_numero).toBe('912345678');
  });

  it('formata o CPF enquanto a pessoa digita', () => {
    const c = criar();
    const campo = document.createElement('input');
    campo.value = '52998224725';
    c.aoDigitarCpf({ target: campo } as unknown as Event);
    expect(c.novo.cpf).toBe('529.982.247-25');
  });

  it('avisa CPF inválido', () => {
    const c = criar();
    c.novo.cpf = '11111111111';
    expect(c.erroCpf()).toContain('CPF');
  });

  it('aceita CPF válido com pontuação', () => {
    const c = criar();
    c.novo.cpf = '529.982.247-25';
    expect(c.erroCpf()).toBe('');
  });

  it('não chama a API quando o telefone está errado', () => {
    const c = criar();
    c.novo.nome = 'Rosangela Ferreira';
    c.novo.whatsapp_numero = '999990000';

    c.salvar();

    // Se a tela tivesse chamado a API, o verify() do afterEach acusaria.
    expect(c.salvando()).toBeFalse();
  });

  it('não chama a API quando falta o nome', () => {
    const c = criar();
    c.novo.whatsapp_numero = '47999990000';

    c.salvar();

    expect(c.salvando()).toBeFalse();
  });

  it('manda o número já com o código do país', () => {
    const c = criar();
    c.novo.nome = 'Rosangela Ferreira';
    c.novo.whatsapp_numero = '(47) 99999-0000';
    c.novo.cpf = '529.982.247-25';

    c.salvar();

    const chamada = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/clientes'));
    expect(chamada.request.body.whatsapp_numero).toBe('5547999990000');
    expect(chamada.request.body.cpf).toBe('52998224725');
    expect(chamada.request.body.codigo_pais).toBe('55');

    chamada.flush({ id: '1' });
    http.expectOne((r) => r.url.endsWith('/clientes')).flush([]);
  });

  it('manda CPF nulo quando o campo fica em branco', () => {
    const c = criar();
    c.novo.nome = 'Rosangela Ferreira';
    c.novo.whatsapp_numero = '47999990000';

    c.salvar();

    const chamada = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/clientes'));
    expect(chamada.request.body.cpf).toBeNull();

    chamada.flush({ id: '1' });
    http.expectOne((r) => r.url.endsWith('/clientes')).flush([]);
  });
});
