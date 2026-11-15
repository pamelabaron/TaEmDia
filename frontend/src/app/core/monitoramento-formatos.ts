/** Formatos de número, tempo e rótulo do painel de monitoramento. */
import type { Risco, Saude } from './monitoramento.service';

const NUMERO = new Intl.NumberFormat('pt-BR');

export function formatarNumero(n: number): string {
  return NUMERO.format(n);
}

/** "136 ms" abaixo de um segundo; "1,68 s" e "44,5 s" acima. */
export function formatarMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  const casas = s >= 10 ? 1 : 2;
  return `${s.toFixed(casas).replace('.', ',')} s`;
}

/** "1d 2h", "5h 2min", "3 min". */
export function formatarTempoNoAr(segundos: number): string {
  const min = Math.floor(segundos / 60);
  if (min < 1) return 'menos de 1 min';
  const horas = Math.floor(min / 60);
  const dias = Math.floor(horas / 24);
  if (dias > 0) return `${dias}d ${horas % 24}h`;
  if (horas > 0) return `${horas}h ${min % 60}min`;
  return `${min} min`;
}

/** "13:05" no horário de quem está vendo. */
export function formatarHora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** "11/11, 13:05". */
export function formatarDiaHora(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${formatarHora(iso)}`;
}

const RISCO: Record<Risco, string> = { baixo: 'Baixo', medio: 'Médio', alto: 'Alto', critico: 'Crítico' };
const SAUDE: Record<Saude, string> = { saudavel: 'Saudável', atencao: 'Atenção', critico: 'Crítico' };

export function rotuloRisco(r: Risco): string {
  return RISCO[r];
}

export function rotuloSaude(s: Saude): string {
  return SAUDE[s];
}
