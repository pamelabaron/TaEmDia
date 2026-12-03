import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from './api.config';

export interface Cliente {
  id: string;
  nome: string;
  whatsapp_numero: string;
  /** Pronto para a tela: "55 (47) 99999-0000". Vem calculado da API, para
   *  que o site não repita a regra de formatação e as duas não discordem. */
  whatsapp_formatado: string;
  cpf: string | null;
  endereco: string | null;
  envio_auto_ativo: boolean;
  interacao_habilitada: boolean;
  ativo: boolean;
  criado_em: string;
}

export interface ClienteCreate {
  nome: string;
  whatsapp_numero: string;
  /** Editável no formulário, mas sempre preenchido com 55 de início. */
  codigo_pais?: string;
  cpf?: string | null;
  endereco?: string | null;
}

/**
 * O que dá para mudar num cliente já cadastrado. O WhatsApp não entra: ele
 * identifica o cliente dentro da carteira, e trocar de número é cadastrar de
 * novo (mesma regra do ClienteUpdate da API).
 */
export interface ClienteUpdate {
  nome?: string;
  /** null apaga o CPF. */
  cpf?: string | null;
  /** null apaga o endereço. */
  endereco?: string | null;
  /** Desligado, o robô deixa de cobrar este cliente sozinho. */
  envio_auto_ativo?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ClientesService {
  private http = inject(HttpClient);

  listar(): Observable<Cliente[]> {
    return this.http.get<Cliente[]>(`${API_URL}/clientes`);
  }

  criar(dados: ClienteCreate): Observable<Cliente> {
    return this.http.post<Cliente>(`${API_URL}/clientes`, dados);
  }

  /** PATCH: manda só os campos que mudam, e a API mantém o resto. */
  editar(clienteId: string, dados: ClienteUpdate): Observable<Cliente> {
    return this.http.patch<Cliente>(`${API_URL}/clientes/${clienteId}`, dados);
  }

  /**
   * Exclusão suave: a API marca o cliente como inativo. Ele some da lista e
   * para de ser cobrado, mas as vendas e os pagamentos continuam guardados.
   */
  remover(clienteId: string): Observable<void> {
    return this.http.delete<void>(`${API_URL}/clientes/${clienteId}`);
  }
}
