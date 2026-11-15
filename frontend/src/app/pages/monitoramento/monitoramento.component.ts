import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { AuthService } from '../../core/auth.service';
import { Periodo } from '../../core/monitoramento.service';
import { AbaVisaoGeralComponent } from './aba-visao-geral.component';
import { AbaIdentidadesComponent } from './aba-identidades.component';
import { AbaJornadaComponent } from './aba-jornada.component';
import { AbaPerformanceComponent } from './aba-performance.component';
import { AbaWebVitalsComponent } from './aba-web-vitals.component';
import { AbaErrosComponent } from './aba-erros.component';

const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: '1h', rotulo: '1 hora' },
  { valor: '24h', rotulo: '24 horas' },
  { valor: '7d', rotulo: '7 dias' },
  { valor: '14d', rotulo: '14 dias' },
];

/**
 * Painel de monitoramento da administração: quem acessou, o que pediu, em
 * quanto tempo o sistema respondeu e o que quebrou.
 *
 * Esconder a tela é conforto: quem não é administração recebe 403 do servidor.
 * Ver docs/especificacoes/painel-de-monitoramento.md.
 */
@Component({
  selector: 'app-monitoramento',
  standalone: true,
  imports: [
    MatButtonModule, MatIconModule, MatTabsModule,
    AbaVisaoGeralComponent, AbaIdentidadesComponent, AbaJornadaComponent,
    AbaPerformanceComponent, AbaWebVitalsComponent, AbaErrosComponent,
  ],
  template: `
    <div class="pagina-mon">
      <header class="topo">
        <div>
          <h2>Monitoramento</h2>
          <p class="ajuda">Quem acessou, o que pediu, em quanto tempo o sistema respondeu e o que quebrou.</p>
        </div>
        <div class="controles">
          <div class="periodos" role="radiogroup" aria-label="Período">
            @for (p of periodos; track p.valor) {
              <button type="button" role="radio" class="periodo"
                      [class.ativo]="periodo() === p.valor" [attr.aria-checked]="periodo() === p.valor"
                      (click)="periodo.set(p.valor)">{{ p.rotulo }}</button>
            }
          </div>
          <button mat-stroked-button (click)="atualizar()">
            <mat-icon>refresh</mat-icon> Atualizar
          </button>
        </div>
      </header>

      @if (!auth.administrador()) {
        <div class="restrito">
          <mat-icon>lock</mat-icon>
          <h3>Área restrita</h3>
          <p>Esta tela é da administração do sistema.</p>
        </div>
      } @else {
        <mat-tab-group class="abas-mon" [selectedIndex]="aba()" (selectedIndexChange)="aba.set($event)"
                       animationDuration="0ms" mat-align-tabs="start" mat-stretch-tabs="false">
          <mat-tab>
            <ng-template mat-tab-label><mat-icon>monitoring</mat-icon> Visão geral</ng-template>
            <ng-template matTabContent>
              <app-aba-visao-geral [periodo]="periodo()" [versao]="versao()" />
            </ng-template>
          </mat-tab>
          <mat-tab>
            <ng-template mat-tab-label>
              <mat-icon>shield_person</mat-icon> Identidades
              @if (altoRisco()) { <span class="contador perigo">{{ altoRisco() }}</span> }
            </ng-template>
            <ng-template matTabContent>
              <app-aba-identidades [periodo]="periodo()" [versao]="versao()"
                                   (altoRisco)="altoRisco.set($event)"
                                   (verJornada)="abrirJornada($event)" />
            </ng-template>
          </mat-tab>
          <mat-tab>
            <ng-template mat-tab-label><mat-icon>route</mat-icon> Jornada</ng-template>
            <ng-template matTabContent>
              <app-aba-jornada [periodo]="periodo()" [versao]="versao()" [escolhido]="contaDaJornada()" />
            </ng-template>
          </mat-tab>
          <mat-tab>
            <ng-template mat-tab-label><mat-icon>speed</mat-icon> Performance</ng-template>
            <ng-template matTabContent>
              <app-aba-performance [periodo]="periodo()" [versao]="versao()" />
            </ng-template>
          </mat-tab>
          <mat-tab>
            <ng-template mat-tab-label><mat-icon>language</mat-icon> Web Vitals</ng-template>
            <ng-template matTabContent>
              <app-aba-web-vitals [periodo]="periodo()" [versao]="versao()" />
            </ng-template>
          </mat-tab>
          <mat-tab>
            <ng-template mat-tab-label>
              <mat-icon>error_outline</mat-icon> Erros
              @if (totalErros()) { <span class="contador perigo">{{ totalErros() }}</span> }
            </ng-template>
            <ng-template matTabContent>
              <app-aba-erros [periodo]="periodo()" [versao]="versao()" (total)="totalErros.set($event)" />
            </ng-template>
          </mat-tab>
        </mat-tab-group>
      }
    </div>
  `,
})
export class MonitoramentoComponent {
  readonly auth = inject(AuthService);
  readonly periodos = PERIODOS;
  readonly periodo = signal<Periodo>('24h');
  /** Muda a cada "Atualizar": as abas recarregam quando ela muda. */
  readonly versao = signal<number>(0);
  readonly aba = signal<number>(0);
  readonly altoRisco = signal<number>(0);
  readonly totalErros = signal<number>(0);
  readonly contaDaJornada = signal<string | null>(null);

  atualizar(): void { this.versao.update((v) => v + 1); }

  /** "Ver jornada" na aba Identidades abre a Jornada já com a pessoa escolhida. */
  abrirJornada(vendedorId: string): void {
    this.contaDaJornada.set(vendedorId);
    this.aba.set(2);
  }
}
