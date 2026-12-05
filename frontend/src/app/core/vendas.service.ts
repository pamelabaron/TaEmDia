import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from './api.config';

export interface Parcela {
  id: string;
  numero_parcela: number;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  status: 'pendente' | 'atrasada' | 'aguardando_confirmacao' | 'paga';
}

export interface Venda {
  id: string;
  cliente_id: string;
  valor_total: number;
  num_parcelas: number;
  data_primeira_parcela: string;
  status: 'ativa' | 'cancelada';
  criado_em: string;
  parcelas: Parcela[];
}

export interface PerfilCliente {
  id: string;
  nome: string;
  whatsapp_numero: string;
  /** Pronto para a tela: "55 (47) 99999-0000". Calculado pela API. */
  whatsapp_formatado: string;
  cpf_formatado: string;
  cpf: string | null;
  endereco: string | null;
  /** Desligado, o robô não cobra este cliente. O "Cobrar agora" continua valendo. */
  envio_auto_ativo: boolean;
  saldo_devedor: number;
  vendas: Venda[];
}

export interface VendaCreate {
  cliente_id: string;
  valor_total: number;
  num_parcelas: number;
  data_primeira_parcela: string;
}

/** Novo parcelamento de uma venda que ainda não teve pagamento. */
export type VendaUpdate = Omit<VendaCreate, 'cliente_id'>;

@Injectable({ providedIn: 'root' })
export class VendasService {
  private http = inject(HttpClient);

  perfil(clienteId: string): Observable<PerfilCliente> {
    return this.http.get<PerfilCliente>(`${API_URL}/clientes/${clienteId}/perfil`);
  }

  registrarVenda(dados: VendaCreate): Observable<Venda> {
    return this.http.post<Venda>(`${API_URL}/vendas`, dados);
  }

  pagarParcela(parcelaId: string): Observable<Parcela> {
    return this.http.post<Parcela>(`${API_URL}/parcelas/${parcelaId}/pagar`, {});
  }

  /** PATCH: refaz o parcelamento. A API recusa (409) se já houver parcela paga. */
  editarVenda(vendaId: string, dados: VendaUpdate): Observable<Venda> {
    return this.http.patch<Venda>(`${API_URL}/vendas/${vendaId}`, dados);
  }

  cancelarVenda(vendaId: string): Observable<Venda> {
    return this.http.post<Venda>(`${API_URL}/vendas/${vendaId}/cancelar`, {});
  }
}
