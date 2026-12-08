import { ComponentFixture, TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { CarrosselComponent, INTERVALO_MS, SLIDES } from './carrossel.component';

/** Carrossel de recursos da página de entrada. */
describe('CarrosselComponent', () => {
  let fixture: ComponentFixture<CarrosselComponent>;
  let c: CarrosselComponent;
  let reduzirMovimento = false;

  beforeEach(() => {
    reduzirMovimento = false;
    // O Angular Material também consulta matchMedia e assina mudanças: o falso
    // precisa ter os métodos de escuta, mesmo sem uso.
    const nada = () => undefined;
    spyOn(window, 'matchMedia').and.callFake((q: string) => ({
      matches: q.includes('reduce') ? reduzirMovimento : false, media: q, onchange: null,
      addListener: nada, removeListener: nada, addEventListener: nada,
      removeEventListener: nada, dispatchEvent: () => false,
    }) as unknown as MediaQueryList);
    TestBed.configureTestingModule({ imports: [CarrosselComponent], providers: [provideNoopAnimations()] });
  });

  function montar() {
    fixture = TestBed.createComponent(CarrosselComponent);
    c = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('tem os quatro recursos combinados, sem dois-pontos nem travessão', () => {
    expect(SLIDES.map((s) => s.titulo)).toEqual([
      'Gestão da carteira de clientes', 'Cobrança automática pelo WhatsApp',
      'Resumo diário', 'Indicadores e ranking',
    ]);
    for (const s of SLIDES) {
      expect(s.texto).not.toMatch(/[:—]/);
    }
  });

  it('mostra só o slide atual para leitor de tela e olho', () => {
    const el = montar();
    const slides = el.querySelectorAll<HTMLElement>('[aria-roledescription="slide"]');
    expect(slides.length).toBe(4);
    expect(slides[0].getAttribute('aria-hidden')).toBe('false');
    expect(slides[1].getAttribute('aria-hidden')).toBe('true');
  });

  it('avança e volta dando a volta nas pontas', () => {
    montar();
    c.anterior();
    expect(c.atual()).toBe(3);
    c.proximo();
    expect(c.atual()).toBe(0);
    c.irPara(2);
    expect(c.atual()).toBe(2);
  });

  it('as bolinhas levam ao slide e marcam o atual', () => {
    const el = montar();
    const bolinhas = el.querySelectorAll<HTMLButtonElement>('.bolinha');
    bolinhas[2].click();
    fixture.detectChanges();
    expect(c.atual()).toBe(2);
    expect(bolinhas[2].getAttribute('aria-current')).toBe('true');
  });

  it('passa sozinho no intervalo', fakeAsync(() => {
    montar();
    tick(INTERVALO_MS);
    expect(c.atual()).toBe(1);
    discardPeriodicTasks();
  }));

  it('para de passar com o foco do teclado dentro e volta ao sair', fakeAsync(() => {
    montar();
    c.pausar(true);
    tick(INTERVALO_MS * 2);
    expect(c.atual()).toBe(0);
    c.pausar(false);
    tick(INTERVALO_MS);
    expect(c.atual()).toBe(1);
    discardPeriodicTasks();
  }));

  it('não passa sozinho para quem pediu menos movimento', fakeAsync(() => {
    reduzirMovimento = true;
    montar();
    tick(INTERVALO_MS * 3);
    expect(c.atual()).toBe(0);
    discardPeriodicTasks();
  }));

  it('cada slide traz a sua mini tela do sistema, escondida do leitor de tela', () => {
    const el = montar();
    const visuais = el.querySelectorAll<HTMLElement>('.slide .visual');
    expect(visuais.length).toBe(4);
    visuais.forEach((v) => expect(v.getAttribute('aria-hidden')).toBe('true'));
    expect(new Set(SLIDES.map((s) => s.visual)).size).toBe(4);
  });

  it('a barra de progresso só aparece quando o carrossel está andando', () => {
    const el = montar();
    const progresso = () => el.querySelectorAll('.bolinha .progresso');
    expect(progresso().length).toBe(1);
    expect(el.querySelector('.bolinha.ativa .progresso')).not.toBeNull();

    c.pausar(true);
    fixture.detectChanges();
    expect(progresso().length).toBe(0);
    expect(el.querySelector('.carrossel')!.classList).toContain('parado');

    c.pausar(false);
    fixture.detectChanges();
    expect(progresso().length).toBe(1);
  });

  it('sem barra de progresso para quem pediu menos movimento', () => {
    reduzirMovimento = true;
    const el = montar();
    expect(el.querySelector('.progresso')).toBeNull();
  });

  it('troca rápido, mas com tempo de ler o título', () => {
    expect(INTERVALO_MS).toBeLessThanOrEqual(3500);
    expect(INTERVALO_MS).toBeGreaterThanOrEqual(3000);
  });

  it('o mouse em cima não trava o carrossel', () => {
    const el = montar();
    el.querySelector('.carrossel')!.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(c.pausado()).toBeFalse();
    expect(el.querySelector('.progresso')).not.toBeNull();
  });

  it('deslizar o dedo troca de slide', () => {
    montar();
    c.inicioToque({ clientX: 300 } as PointerEvent);
    c.fimToque({ clientX: 200 } as PointerEvent);
    expect(c.atual()).toBe(1);
    c.inicioToque({ clientX: 200 } as PointerEvent);
    c.fimToque({ clientX: 300 } as PointerEvent);
    expect(c.atual()).toBe(0);
  });

  it('um toque curto não troca de slide', () => {
    montar();
    c.inicioToque({ clientX: 300 } as PointerEvent);
    c.fimToque({ clientX: 290 } as PointerEvent);
    expect(c.atual()).toBe(0);
  });
});
