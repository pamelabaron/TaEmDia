import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CobrancasService } from '../../core/cobrancas.service';
import { ClientesService } from '../../core/clientes.service';
import { PerfilCliente, Venda, VendasService } from '../../core/vendas.service';
import { conferirCpf, formatarCpf } from '../../core/regras-cliente';
import {
  aplicarMascara, mascararCpf, mascararDinheiro, textoParaValor, valorParaTexto,
} from '../../core/mascaras';
import { bloqueadoPorAssinatura, motivoDoErro } from '../../core/erros';
import { EsqueletoComponent } from '../../core/esqueleto.component';
import { EstadoErroComponent } from '../../core/estado-erro.component';
import { EstadoVazioComponent } from '../../core/estado-vazio.component';
import { formatarDinheiro } from '../../core/dinheiro';

@Component({
  selector: 'app-cliente-perfil',
  standalone: true,
  imports: [
    FormsModule, MatCardModule, MatFormFieldModule, MatInputModule,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatSlideToggleModule,
    EsqueletoComponent, EstadoErroComponent, EstadoVazioComponent,
  ],
  template: `
    <div class="pagina">
      <button mat-button (click)="voltar()"><mat-icon>arrow_back</mat-icon> Voltar</button>

      @if (erro()) {
        <app-estado-erro
          titulo="Não deu para carregar este cliente"
          texto="Pode ter sido a conexão. As vendas e os pagamentos dele
                 continuam registrados."
          (aoTentar)="carregar()" />
      } @else if (carregando()) {
        <app-esqueleto quantidade="4" rotulo="Carregando o cliente" />
      } @else {
        @if (perfil(); as p) {
        <div class="topo">
          <div>
            <h2>{{ p.nome }}</h2>
            <p class="whats"><mat-icon>chat</mat-icon> {{ p.whatsapp_formatado }}</p>
            @if (p.cpf) { <p class="dado">CPF {{ cpf(p.cpf) }}</p> }
            @if (p.endereco) { <p class="dado">{{ p.endereco }}</p> }
            <mat-slide-toggle class="chave-cobranca" [checked]="p.envio_auto_ativo"
                              [disabled]="salvando()" (change)="alterarCobrancaAutomatica($event.checked)">
              Cobrança automática para este cliente
            </mat-slide-toggle>
          </div>
          <mat-card class="saldo" [class.zerado]="p.saldo_devedor === 0">
            <span class="rotulo">Saldo devedor</span>
            <span class="valor">{{ dinheiro(p.saldo_devedor) }}</span>
          </mat-card>
        </div>

        <div class="acoes">
          @if (mostrarForm()) {
            <button mat-stroked-button (click)="alternarForm()">
              <mat-icon>close</mat-icon> Cancelar
            </button>
          } @else {
            <button mat-raised-button color="primary" (click)="alternarForm()">
              <mat-icon>add_shopping_cart</mat-icon> Nova venda
            </button>
          }
          <button mat-stroked-button (click)="abrirEdicao()" [disabled]="editando()">
            <mat-icon>edit</mat-icon> Editar dados
          </button>
          <button mat-button color="warn" (click)="pedirExclusao()" [disabled]="confirmandoExclusao()">
            <mat-icon>person_remove</mat-icon> Excluir cliente
          </button>
        </div>

        @if (confirmandoExclusao()) {
          <mat-card class="form-card confirmar-exclusao">
            <mat-card-content>
              <p><strong>Excluir {{ p.nome }}?</strong></p>
              <p>Ele sai da sua lista e para de receber cobranças. As vendas e os
                 pagamentos continuam guardados no histórico.</p>
              <div class="acoes-form">
                <button mat-stroked-button [disabled]="salvando()" (click)="cancelarExclusao()">
                  Não, manter
                </button>
                <button mat-raised-button color="warn" [disabled]="salvando()" (click)="excluir()">
                  <mat-icon>person_remove</mat-icon> Sim, excluir
                </button>
              </div>
            </mat-card-content>
          </mat-card>
        }

        @if (editando()) {
          <mat-card class="form-card">
            <mat-card-content>
              <mat-form-field appearance="outline" class="campo">
                <mat-label>Nome</mat-label>
                <input matInput [(ngModel)]="edicao.nome" name="edicaoNome" maxlength="120" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="campo">
                <mat-label>CPF (opcional)</mat-label>
                <input matInput [(ngModel)]="edicao.cpf" name="edicaoCpf"
                       (input)="aoDigitarCpf($event)"
                       inputmode="numeric" maxlength="14" placeholder="000.000.000-00" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="campo">
                <mat-label>Endereço (opcional)</mat-label>
                <input matInput [(ngModel)]="edicao.endereco" name="edicaoEndereco" maxlength="200" />
              </mat-form-field>
              <p class="dica">O WhatsApp não muda por aqui: ele identifica o cliente.
                 Para trocar de número, cadastre o cliente de novo.</p>
              <div class="acoes-form">
                <button mat-stroked-button [disabled]="salvando()" (click)="cancelarEdicao()">
                  Cancelar
                </button>
                <button mat-raised-button color="primary" [disabled]="salvando()" (click)="salvarEdicao()">
                  <mat-icon>save</mat-icon> Salvar alterações
                </button>
              </div>
            </mat-card-content>
          </mat-card>
        }

        @if (mostrarForm()) {
          <mat-card class="form-card">
            <mat-card-content>
              <mat-form-field appearance="outline" class="campo">
                <mat-label>Valor total</mat-label>
                <span matTextPrefix>R$&nbsp;</span>
                <input matInput [(ngModel)]="nova.valor" name="valor"
                       (input)="nova.valor = mascararValor($event)"
                       inputmode="numeric" maxlength="12" placeholder="0,00" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="campo">
                <mat-label>Número de parcelas (1 a 60)</mat-label>
                <input matInput type="number" min="1" max="60" [(ngModel)]="nova.num_parcelas" name="num" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="campo">
                <mat-label>Data da 1ª parcela</mat-label>
                <input matInput type="date" [min]="dataMinima" [max]="dataMaxima"
                       [(ngModel)]="nova.data_primeira_parcela" name="data" />
              </mat-form-field>
              <div class="acoes-form">
                <button mat-stroked-button [disabled]="salvando()" (click)="cancelarVenda()">
                  Cancelar
                </button>
                <button mat-raised-button color="primary" [disabled]="salvando()" (click)="salvarVenda()">
                  <mat-icon>save</mat-icon> Registrar venda
                </button>
              </div>
            </mat-card-content>
          </mat-card>
        }

        <h3>Vendas</h3>
        @if (p.vendas.length === 0) {
          <app-estado-vazio
            titulo="Nenhuma venda para este cliente"
            texto="Registre a primeira venda e o sistema calcula os vencimentos,
                   acompanha cada parcela e cobra sozinho na data certa."
            acao="Registrar venda"
            (aoAgir)="mostrarForm.set(true)" />
        } @else {
          @for (v of p.vendas; track v.id) {
            <mat-card class="venda-card" [class.cancelada]="v.status === 'cancelada'">
              <div class="venda-topo">
                <div>
                  <strong>{{ dinheiro(v.valor_total) }}</strong> em {{ v.num_parcelas }}x
                  @if (v.status === 'cancelada') { <span class="tag-cancelada">CANCELADA</span> }
                </div>
                @if (v.status === 'ativa') {
                  <div class="acoes-venda">
                    @if (podeEditar(v)) {
                      <button mat-button (click)="abrirEdicaoVenda(v)" [disabled]="vendaEmEdicao() === v.id">
                        <mat-icon>edit</mat-icon> Editar venda
                      </button>
                    }
                    <button mat-button color="warn" (click)="cancelar(v.id)">
                      <mat-icon>delete_outline</mat-icon> Cancelar venda
                    </button>
                  </div>
                }
              </div>
              @if (vendaEmEdicao() === v.id) {
                <div class="form-edicao-venda">
                  <mat-form-field appearance="outline" class="campo">
                    <mat-label>Valor total</mat-label>
                    <span matTextPrefix>R$&nbsp;</span>
                    <input matInput [(ngModel)]="edicaoVenda.valor" name="edicaoValor"
                           (input)="edicaoVenda.valor = mascararValor($event)"
                           inputmode="numeric" maxlength="12" placeholder="0,00" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" class="campo">
                    <mat-label>Número de parcelas (1 a 60)</mat-label>
                    <input matInput type="number" min="1" max="60"
                           [(ngModel)]="edicaoVenda.num_parcelas" name="edicaoNum" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" class="campo">
                    <mat-label>Data da 1ª parcela</mat-label>
                    <input matInput type="date" [min]="dataMinima" [max]="dataMaxima"
                           [(ngModel)]="edicaoVenda.data_primeira_parcela" name="edicaoData" />
                  </mat-form-field>
                  <p class="dica">As parcelas são calculadas de novo. Dá para editar enquanto
                     nenhuma parcela foi paga.</p>
                  <div class="acoes-form">
                    <button mat-stroked-button [disabled]="salvando()" (click)="cancelarEdicaoVenda()">
                      Cancelar
                    </button>
                    <button mat-raised-button color="primary" [disabled]="salvando()" (click)="salvarEdicaoVenda(v.id)">
                      <mat-icon>save</mat-icon> Salvar venda
                    </button>
                  </div>
                </div>
              }
              <div class="tabela-rolavel">
              <table class="parcelas">
                <tr>
                  <th>#</th><th>Valor</th><th>Vencimento</th><th>Situação</th><th></th>
                </tr>
                @for (parc of v.parcelas; track parc.id) {
                  <tr>
                    <td>{{ parc.numero_parcela }}</td>
                    <td>{{ dinheiro(parc.valor) }}</td>
                    <td>{{ data(parc.data_vencimento) }}</td>
                    <td><span class="chip {{ parc.status }}">{{ rotuloStatus(parc.status) }}</span></td>
                    <td>
                      @if (parc.status !== 'paga' && v.status === 'ativa') {
                        <button mat-button class="dar-baixa" (click)="pagar(parc.id)">
                          Marcar como pago
                        </button>
                        <button mat-button (click)="cobrar(parc.id)" [disabled]="cobrando()"><mat-icon inline>send</mat-icon> Cobrar</button>
                      }
                    </td>
                  </tr>
                }
              </table>
              </div>
            </mat-card>
          }
        }
        }
      }
    </div>
  `,
  styles: [`
    /* Dar baixa é ação de uma linha, não da tela. Em verde porque verde já
       significa "pago" em todo o sistema, e sem o peso de botão principal:
       com ele, cada parcela da lista virava um chamado concorrendo com o
       "Nova venda" lá em cima. */
    .dar-baixa { color: var(--sucesso); }
    .pagina { max-width: 760px; margin: 0 auto; padding: 16px; }
    .topo { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
    .topo h2 { margin: 8px 0 4px; }
    .whats { display: flex; align-items: center; gap: 6px; color: var(--texto-suave); margin: 0; }
    .whats mat-icon { font-size: 18px; height: 18px; width: 18px; }
    .saldo { display: flex; flex-direction: column; padding: 12px 20px; text-align: right; background: var(--alerta-bg); }
    .saldo.zerado { background: var(--sucesso-bg); }
    .saldo .rotulo { font-size: 0.75rem; color: var(--texto-suave); }
    .saldo .valor { font-size: 1.6rem; font-weight: 600; color: var(--alerta); }
    .saldo.zerado .valor { color: var(--sucesso); }
    .acoes { margin: 16px 0; display: flex; gap: 8px; flex-wrap: wrap; }
    .dado { color: var(--texto-suave); margin: 4px 0 0; font-size: 0.9rem; }
    .dica { color: var(--texto-suave); font-size: 0.85rem; margin: 0 0 12px; }
    .acoes-form { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
    .form-card, .venda-card { margin-bottom: var(--vao-secao); }
    /* Sem isto o valor da venda e a tabela encostavam na borda do cartão. */
    .venda-card { padding: 16px; }
    .acoes-venda { display: flex; gap: 4px; flex-wrap: wrap; }
    .form-edicao-venda { margin: 8px 0 16px; }
    .chave-cobranca { margin-top: 12px; display: block; }
    .campo { width: 100%; }
    .venda-topo { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; }
    .venda-card.cancelada { opacity: 0.6; }
    .tag-cancelada { color: var(--perigo); font-size: 0.75rem; margin-left: 8px; }
    .tabela-rolavel { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    table.parcelas { width: 100%; border-collapse: collapse; }
    table.parcelas th, table.parcelas td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--borda); font-size: 0.9rem; }
    .chip { padding: 2px 10px; border-radius: 12px; font-size: 0.75rem; font-weight: 500; }
    .chip.paga { background: var(--sucesso-bg); color: var(--sucesso); }
    .chip.atrasada { background: var(--perigo-bg); color: var(--perigo); }
    .chip.pendente { background: var(--neutro-bg); color: var(--neutro); }
    .chip.aguardando_confirmacao { background: var(--alerta-bg); color: var(--alerta); }
    .centro { display: flex; justify-content: center; padding: 32px; }
    .vazio { color: var(--texto-fraco); }
  `],
})
export class ClientePerfilComponent implements OnInit {
  private service = inject(VendasService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private snack = inject(MatSnackBar);
  private cobrancas = inject(CobrancasService);
  private clientes = inject(ClientesService);
  readonly cobrando = signal<boolean>(false);
  readonly editando = signal<boolean>(false);
  readonly confirmandoExclusao = signal<boolean>(false);
  edicao = { nome: '', cpf: '', endereco: '' };

  readonly perfil = signal<PerfilCliente | null>(null);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<boolean>(false);
  readonly mostrarForm = signal<boolean>(false);
  readonly salvando = signal<boolean>(false);
  private clienteId = '';
  /** O valor fica como texto mascarado ("1.234,56") e só vira número ao salvar. */
  nova = this.parcelamentoVazio();
  readonly vendaEmEdicao = signal<string | null>(null);
  edicaoVenda = this.parcelamentoVazio();

  /** Teto do valor de uma venda, igual ao da API (RN-L01). */
  readonly VALOR_MAXIMO = 1_000_000;
  /** Faixa da data da primeira parcela: um ano para trás, cinco para a frente. */
  readonly dataMinima = this.anosDeHoje(-1);
  readonly dataMaxima = this.anosDeHoje(5);

  /** A data no formato que o campo do navegador entende ("2026-10-06"). */
  private anosDeHoje(anos: number): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() + anos);
    // A data do relógio da pessoa. O toISOString() dava a data UTC, que das
    // 21h à meia-noite já é o dia seguinte, e a tela recusava um dia que a
    // API aceita.
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
  }

  ngOnInit(): void {
    this.clienteId = this.route.snapshot.paramMap.get('id') ?? '';
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.service.perfil(this.clienteId).subscribe({
      next: (p) => { this.perfil.set(p); this.carregando.set(false); },
      error: () => { this.carregando.set(false); this.erro.set(true); },
    });
  }

  voltar(): void { this.router.navigate(['/clientes']); }
  alternarForm(): void { this.mostrarForm.update((v) => !v); }

  private parcelamentoVazio() {
    return { valor: '', num_parcelas: 1, data_primeira_parcela: '' };
  }

  /** Máscara do valor: sempre com as duas casas depois da vírgula. */
  mascararValor(evento: Event): string {
    return aplicarMascara(evento, mascararDinheiro);
  }

  /**
   * Confere o parcelamento antes de mandar, no cadastro e na edição. Devolve
   * o aviso para a pessoa, ou null quando está tudo certo.
   *
   * A API confere de novo. Aqui é só para a pessoa não esperar a viagem até
   * o servidor para descobrir que errou um campo.
   */
  conferirParcelamento(dados: { valor: string; num_parcelas: number; data_primeira_parcela: string }):
      string | null {
    const valor = textoParaValor(dados.valor);
    if (!valor || valor < 1) return 'Informe um valor de pelo menos R$ 1,00.';
    if (valor > this.VALOR_MAXIMO) return 'O valor passa do máximo de R$ 1.000.000,00.';
    if (!dados.num_parcelas || dados.num_parcelas < 1 || dados.num_parcelas > 60) {
      return 'O número de parcelas vai de 1 a 60.';
    }
    if (!dados.data_primeira_parcela) return 'Informe a data da 1ª parcela.';
    if (dados.data_primeira_parcela < this.dataMinima || dados.data_primeira_parcela > this.dataMaxima) {
      return 'A data precisa ficar entre um ano atrás e cinco anos à frente.';
    }
    return null;
  }

  /** Desiste da venda: limpa o que foi digitado e fecha o formulário. */
  cancelarVenda(): void {
    this.nova = this.parcelamentoVazio();
    this.mostrarForm.set(false);
  }

  salvarVenda(): void {
    const aviso = this.conferirParcelamento(this.nova);
    if (aviso) {
      this.snack.open(aviso, 'OK', { duration: 4000 });
      return;
    }
    this.salvando.set(true);
    this.service.registrarVenda({
      cliente_id: this.clienteId,
      valor_total: textoParaValor(this.nova.valor) ?? 0,
      num_parcelas: this.nova.num_parcelas,
      data_primeira_parcela: this.nova.data_primeira_parcela,
    }).subscribe({
      next: () => {
        this.snack.open('Venda registrada', 'OK', { duration: 3000 });
        this.nova = this.parcelamentoVazio();
        this.mostrarForm.set(false); this.salvando.set(false);
        this.carregar();
      },
      error: (erro) => {
        this.salvando.set(false);
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open('A venda não foi registrada. Confira os valores e tente de novo.', 'OK', { duration: 4000 });
      },
    });
  }

  /** Editar só enquanto nenhuma parcela foi paga. A API recusa do mesmo jeito. */
  podeEditar(venda: Venda): boolean {
    return venda.status === 'ativa'
      && venda.parcelas.every((p) => p.status !== 'paga' && p.status !== 'aguardando_confirmacao');
  }

  abrirEdicaoVenda(venda: Venda): void {
    this.edicaoVenda = {
      valor: valorParaTexto(venda.valor_total),
      num_parcelas: venda.num_parcelas,
      data_primeira_parcela: venda.data_primeira_parcela,
    };
    this.vendaEmEdicao.set(venda.id);
  }

  cancelarEdicaoVenda(): void { this.vendaEmEdicao.set(null); }

  salvarEdicaoVenda(vendaId: string): void {
    const aviso = this.conferirParcelamento(this.edicaoVenda);
    if (aviso) {
      this.snack.open(aviso, 'OK', { duration: 4000 });
      return;
    }
    this.salvando.set(true);
    this.service.editarVenda(vendaId, {
      valor_total: textoParaValor(this.edicaoVenda.valor) ?? 0,
      num_parcelas: this.edicaoVenda.num_parcelas,
      data_primeira_parcela: this.edicaoVenda.data_primeira_parcela,
    }).subscribe({
      next: () => {
        this.snack.open('Venda atualizada. As parcelas foram calculadas de novo.', 'OK', { duration: 4000 });
        this.vendaEmEdicao.set(null);
        this.salvando.set(false);
        this.carregar();
      },
      error: (erro) => {
        this.salvando.set(false);
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open(motivoDoErro(erro, 'A venda não foi alterada. Confira os valores e tente de novo.'),
                        'OK', { duration: 5000 });
      },
    });
  }

  /** Liga ou desliga a cobrança automática só deste cliente. */
  alterarCobrancaAutomatica(ligada: boolean): void {
    this.salvando.set(true);
    this.clientes.editar(this.clienteId, { envio_auto_ativo: ligada }).subscribe({
      next: () => {
        this.salvando.set(false);
        this.snack.open(ligada
          ? 'Cobrança automática ligada para este cliente.'
          : 'Cobrança automática desligada para este cliente. O botão "Cobrar" continua funcionando.',
          'OK', { duration: 4000 });
        this.carregar();
      },
      error: (erro) => {
        this.salvando.set(false);
        // Recarrega para a chave voltar a mostrar o que está gravado.
        this.carregar();
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open('A mudança não foi salva. Tente de novo.', 'OK', { duration: 4000 });
      },
    });
  }

  pagar(parcelaId: string): void {
    this.service.pagarParcela(parcelaId).subscribe({
      next: () => { this.snack.open('Pagamento confirmado', 'OK', { duration: 3000 }); this.carregar(); },
      error: (erro) => {
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open('A baixa não foi dada. A parcela continua como estava.', 'OK', { duration: 4000 });
      },
    });
  }

  cobrar(parcelaId: string): void {
    this.cobrando.set(true);
    this.cobrancas.dispararManual(parcelaId).subscribe({
      next: (log) => {
        this.cobrando.set(false);
        // No simulador nada sai de verdade: dizer "enviada" enganava.
        const texto = log.simulada
          ? 'Modo simulador: a cobrança foi registrada, mas não foi enviada pelo WhatsApp.'
          : 'Cobrança enviada pelo WhatsApp';
        this.snack.open(texto, 'OK', { duration: 4000 });
      },
      error: (erro) => {
        this.cobrando.set(false);
        if (bloqueadoPorAssinatura(erro)) return;
        const msg = erro.status === 502
          ? "O WhatsApp está fora do ar. A mensagem ficou na fila e sai sozinha quando ele voltar."
          // 409: o servidor diz por que não cobra (parcela paga, venda cancelada).
          : motivoDoErro(erro, "Não deu para enviar a cobrança.");
        this.snack.open(msg, "OK", { duration: 5000 });
      },
    });
  }

  cancelar(vendaId: string): void {
    this.service.cancelarVenda(vendaId).subscribe({
      next: () => { this.snack.open('Venda cancelada.', 'OK', { duration: 3000 }); this.carregar(); },
      error: (erro) => {
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open('A venda não foi cancelada. Ela continua valendo.', 'OK', { duration: 4000 });
      },
    });
  }

  /** Abre o formulário já preenchido com o que está cadastrado hoje. */
  abrirEdicao(): void {
    const p = this.perfil();
    if (!p) return;
    this.edicao = { nome: p.nome, cpf: formatarCpf(p.cpf), endereco: p.endereco ?? '' };
    this.confirmandoExclusao.set(false);
    this.editando.set(true);
  }

  cancelarEdicao(): void { this.editando.set(false); }

  aoDigitarCpf(evento: Event): void {
    this.edicao.cpf = aplicarMascara(evento, mascararCpf);
  }

  salvarEdicao(): void {
    const nome = this.edicao.nome.trim();
    if (nome.length < 2) {
      this.snack.open('O nome precisa ter pelo menos 2 letras.', 'OK', { duration: 3000 });
      return;
    }
    // A API confere de novo. Aqui é só para a pessoa não esperar a viagem
    // até o servidor para descobrir que faltou um dígito.
    const cpf = conferirCpf(this.edicao.cpf);
    if (!cpf.ok) {
      this.snack.open(cpf.erro, 'OK', { duration: 4000 });
      return;
    }
    this.salvando.set(true);
    this.clientes.editar(this.clienteId, {
      nome,
      // Campo apagado vai como null, e a API apaga o valor guardado.
      cpf: cpf.valor || null,
      endereco: this.edicao.endereco.trim() || null,
    }).subscribe({
      next: () => {
        this.snack.open('Dados do cliente atualizados', 'OK', { duration: 3000 });
        this.editando.set(false);
        this.salvando.set(false);
        this.carregar();
      },
      error: (erro) => {
        this.salvando.set(false);
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open(motivoDoErro(erro, 'Os dados não foram alterados. Tente de novo.'),
                        'OK', { duration: 4000 });
      },
    });
  }

  /** Primeiro clique só pergunta. Excluir é o segundo clique, no "Sim, excluir". */
  pedirExclusao(): void {
    this.editando.set(false);
    this.confirmandoExclusao.set(true);
  }

  cancelarExclusao(): void { this.confirmandoExclusao.set(false); }

  excluir(): void {
    this.salvando.set(true);
    this.clientes.remover(this.clienteId).subscribe({
      next: () => {
        this.salvando.set(false);
        this.snack.open('Cliente excluído. O histórico dele continua guardado.', 'OK', { duration: 4000 });
        this.router.navigate(['/clientes']);
      },
      error: (erro) => {
        this.salvando.set(false);
        if (bloqueadoPorAssinatura(erro)) return;
        this.snack.open('O cliente não foi excluído. Ele continua na sua lista.', 'OK', { duration: 4000 });
      },
    });
  }

  readonly cpf = formatarCpf;
  readonly dinheiro = formatarDinheiro;
  data(iso: string): string { const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; }
  rotuloStatus(s: string): string {
    return { pendente: 'Pendente', atrasada: 'Atrasada', aguardando_confirmacao: 'Aguardando', paga: 'Paga' }[s] ?? s;
  }
}
