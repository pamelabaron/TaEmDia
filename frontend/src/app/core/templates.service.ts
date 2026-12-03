import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from './api.config';

export type TipoMensagem = 'lembrete' | 'vencimento' | 'atraso';

export interface Template {
  id: string;
  tipo: TipoMensagem;
  titulo: string;
  corpo: string;
  is_padrao: boolean;
  ativo: boolean;
  /** É o texto que a cobrança manda para este tipo (RF21). */
  em_uso: boolean;
}

export interface TemplateUpdate {
  titulo?: string;
  corpo?: string;
  ativo?: boolean;
}

export interface TemplateNovo {
  tipo: TipoMensagem;
  titulo: string;
  corpo: string;
  usar: boolean;
}

@Injectable({ providedIn: 'root' })
export class TemplatesService {
  private http = inject(HttpClient);

  listar(): Observable<Template[]> {
    return this.http.get<Template[]>(`${API_URL}/templates`);
  }

  editar(id: string, dados: TemplateUpdate): Observable<Template> {
    return this.http.patch<Template>(`${API_URL}/templates/${id}`, dados);
  }

  criar(dados: TemplateNovo): Observable<Template> {
    return this.http.post<Template>(`${API_URL}/templates`, dados);
  }

  usar(id: string): Observable<Template> {
    return this.http.post<Template>(`${API_URL}/templates/${id}/usar`, {});
  }

  excluir(id: string): Observable<void> {
    return this.http.delete<void>(`${API_URL}/templates/${id}`);
  }
}
