export interface Periodo {
  dataInicio: string; // YYYY-MM-DD ou ''
  dataFim: string; // YYYY-MM-DD ou ''
}

export interface PrestacaoContexto extends Periodo {
  responsavel: string;
  criancas: string[];
}

export const PRESTACAO_VAZIA: PrestacaoContexto = {
  responsavel: '',
  criancas: [''],
  dataInicio: '',
  dataFim: '',
};

export function periodoValido(p: Periodo): boolean {
  return !!p.dataInicio && !!p.dataFim && p.dataInicio <= p.dataFim;
}

export function prestacaoValida(p: PrestacaoContexto): boolean {
  return p.responsavel.trim().length > 0
    && p.criancas.some(c => c.trim().length > 0)
    && periodoValido(p);
}

export function criancasValidas(p: PrestacaoContexto): string[] {
  return p.criancas.map(c => c.trim()).filter(Boolean);
}

export function formatarDataBR(iso: string): string {
  const [ano, mes, dia] = (iso || '').split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : iso || '';
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * true somente quando ha data valida e ela esta dentro de [dataInicio, dataFim] (inclusivo).
 * Sem periodo definido -> true (sem regra para aplicar).
 */
export function dentroDoPeriodo(dataCompra: string | null | undefined, p: Periodo): boolean {
  if (!periodoValido(p)) return true;
  if (!dataCompra || !ISO_RE.test(dataCompra)) return false;
  return dataCompra >= p.dataInicio && dataCompra <= p.dataFim;
}

/** Fora do periodo = data valida presente e fora de [inicio, fim]. Sem data nao e "fora". */
export function estaForaDoPeriodo(dataCompra: string | null | undefined, p: Periodo): boolean {
  if (!periodoValido(p)) return false;
  if (!dataCompra || !ISO_RE.test(dataCompra)) return false;
  return dataCompra < p.dataInicio || dataCompra > p.dataFim;
}

export function descricaoPeriodo(p: Periodo): string {
  return `${formatarDataBR(p.dataInicio)} a ${formatarDataBR(p.dataFim)}`;
}
