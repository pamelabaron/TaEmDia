import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from './api.config';
import { Passo } from './jornada';
import { Medida } from './web-vitals';

/** Painel de monitoramento da administração. */
export type Periodo = '1h' | '24h' | '7d' | '14d';
export type Risco = 'baixo' | 'medio' | 'alto' | 'critico';
export type Saude = 'saudavel' | 'atencao' | 'critico';

export interface VisaoGeral {
  total: number;
  erros: number;
  lentas: number;
  latencia_media_ms: number;
  taxa_erro: number;
  tempo_no_ar_s: number;
  memoria_mb: number | null;
  python: string;
  descartadas: number;
  retencao_dias: number;
}

export interface PontoTempo {
  inicio: string;
  total: number;
  erros: number;
  lentas: number;
  media_ms: number;
}

export interface LinhaDoTempo {
  passo: 'hora' | 'dia';
  pontos: PontoTempo[];
  pico: PontoTempo | null;
  tendencia_pct: number | null;
}

export interface RotaMedida {
  metodo: string;
  rota: string;
  total: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  media_ms: number;
  erros: number;
  taxa_erro: number;
  saude: Saude;
}

export interface ErroAgrupado {
  metodo: string;
  rota: string;
  status: number;
  quantidade: number;
  ultima: string;
}

export interface RequisicaoLenta {
  instante: string;
  metodo: string;
  rota: string;
  status: number;
  duracao_ms: number;
  ip: string;
  email: string | null;
}

export interface Ator {
  vendedor_id: string | null;
  email: string | null;
  ativa: boolean;
  total: number;
  rotas: number;
  nao_encontrados: number;
  erros: number;
  ultimo: string;
  ips: string[];
  ips_bloqueados: string[];
  risco: Risco;
}

export interface DetalheAtor {
  passos: Passo[];
  cortado: boolean;
  limite: number;
}

export interface VitalAgrupado {
  nome: string;
  pagina: string;
  amostras: number;
  p75: number;
  boas: number;
  medias: number;
  ruins: number;
}

export interface IpBloqueado {
  ip: string;
  motivo: string | null;
  bloqueado_em: string;
  bloqueado_por: string | null;
}

@Injectable({ providedIn: 'root' })
export class MonitoramentoService {
  private http = inject(HttpClient);
  private base = `${API_URL}/admin/monitoramento`;

  visaoGeral(periodo: Periodo): Observable<VisaoGeral> {
    return this.http.get<VisaoGeral>(`${this.base}/visao-geral`, { params: { periodo } });
  }

  linhaDoTempo(periodo: Periodo): Observable<LinhaDoTempo> {
    return this.http.get<LinhaDoTempo>(`${this.base}/linha-do-tempo`, { params: { periodo } });
  }

  rotas(periodo: Periodo): Observable<RotaMedida[]> {
    return this.http.get<RotaMedida[]>(`${this.base}/rotas`, { params: { periodo } });
  }

  erros(periodo: Periodo): Observable<{ total: number; itens: ErroAgrupado[] }> {
    return this.http.get<{ total: number; itens: ErroAgrupado[] }>(`${this.base}/erros`, { params: { periodo } });
  }

  lentas(periodo: Periodo): Observable<RequisicaoLenta[]> {
    return this.http.get<RequisicaoLenta[]>(`${this.base}/lentas`, { params: { periodo } });
  }

  atores(periodo: Periodo): Observable<Ator[]> {
    return this.http.get<Ator[]>(`${this.base}/atores`, { params: { periodo } });
  }

  ator(periodo: Periodo, alvo: { vendedor_id?: string; ip?: string }): Observable<DetalheAtor> {
    const params: Record<string, string> = { periodo };
    if (alvo.vendedor_id) params['vendedor_id'] = alvo.vendedor_id;
    else if (alvo.ip) params['ip'] = alvo.ip;
    return this.http.get<DetalheAtor>(`${this.base}/ator`, { params });
  }

  webVitals(periodo: Periodo): Observable<VitalAgrupado[]> {
    return this.http.get<VitalAgrupado[]>(`${this.base}/web-vitals`, { params: { periodo } });
  }

  ipsBloqueados(): Observable<IpBloqueado[]> {
    return this.http.get<IpBloqueado[]>(`${this.base}/ips-bloqueados`);
  }

  bloquearIp(ip: string, motivo: string | null): Observable<IpBloqueado> {
    return this.http.post<IpBloqueado>(`${this.base}/ips-bloqueados`, { ip, motivo });
  }

  desbloquearIp(ip: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/ips-bloqueados/${encodeURIComponent(ip)}`);
  }

  bloquearConta(vendedorId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/contas/${vendedorId}/bloquear`, {});
  }

  desbloquearConta(vendedorId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/contas/${vendedorId}/desbloquear`, {});
  }

  /** Qualquer conta logada envia a velocidade das telas que abriu. */
  enviarWebVital(m: Medida): Observable<void> {
    return this.http.post<void>(`${API_URL}/web-vitals`, m);
  }
}
