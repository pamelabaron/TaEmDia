import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { RankingComponent } from './ranking.component';

/**
 * Era a única tela sem estado de erro: quando a carga falhava, a roda de
 * carregamento sumia e ficava uma página em branco, sem dizer o que houve
 * nem oferecer saída.
 */
describe('RankingComponent: quando a carga falha', () => {
  let http: HttpTestingController;

  const pedido = () => http.expectOne((r) => r.url.split('?')[0].endsWith('/relatorios/ranking'));
  const VAZIO = { bons: 0, regulares: 0, inadimplentes: 0, sem_historico: 0, clientes: [] };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RankingComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('mostra o aviso com o botão de tentar de novo', () => {
    const fixture = TestBed.createComponent(RankingComponent);
    fixture.detectChanges();
    pedido().flush('falhou', { status: 500, statusText: 'Erro' });
    fixture.detectChanges();

    expect(fixture.componentInstance.erro()).toBeTrue();
    expect(fixture.nativeElement.querySelector('app-estado-erro')).not.toBeNull();
  });

  it('tentar de novo carrega e tira o aviso', () => {
    const fixture = TestBed.createComponent(RankingComponent);
    fixture.detectChanges();
    pedido().flush('falhou', { status: 500, statusText: 'Erro' });

    fixture.componentInstance.carregar();
    pedido().flush(VAZIO);
    fixture.detectChanges();

    expect(fixture.componentInstance.erro()).toBeFalse();
    expect(fixture.nativeElement.querySelector('app-estado-erro')).toBeNull();
  });

  it('falha ao trocar o período não deixa na tela os números do período antigo', () => {
    const fixture = TestBed.createComponent(RankingComponent);
    fixture.detectChanges();
    pedido().flush({ ...VAZIO, bons: 7 });

    fixture.componentInstance.meses = 3;
    fixture.componentInstance.carregar();
    pedido().flush('falhou', { status: 500, statusText: 'Erro' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Bons pagadores');
    expect(fixture.nativeElement.querySelector('app-estado-erro')).not.toBeNull();
  });
});
