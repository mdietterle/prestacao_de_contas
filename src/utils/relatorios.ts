import * as XLSX from 'xlsx';
import type { Analise } from '../types';
import { baixarBlob } from './zip';
import { CAT_LABEL } from './categorias';
import type { PrestacaoContexto } from './prestacao';
import { criancasValidas, formatarDataBR } from './prestacao';

export const CAT_LABEL_REL = CAT_LABEL;

export function linhasDocumentos(analises: Analise[]) {
  return analises.map(a => ({
    Documento: a.imagemNome,
    Data: a.dataCompra ?? '',
    Local: a.local ?? '',
    Destinatário: a.destinatario ?? '',
    'Total (R$)': Number(a.total.toFixed(2)),
    'Quantidade de itens': a.itens.length,
    'Gerado em': new Date(a.criadoEm).toLocaleString('pt-BR'),
  }));
}

export function linhasItens(analises: Analise[]) {
  return analises.flatMap(a =>
    a.itens.map(i => ({
      Documento: a.imagemNome,
      Data: a.dataCompra ?? '',
      Local: a.local ?? '',
      Destinatário: a.destinatario ?? '',
      Item: i.nome,
      Categoria: CAT_LABEL_REL[i.categoria] ?? i.categoria,
      'Valor (R$)': Number(i.valor.toFixed(2)),
      'Total do documento (R$)': Number(a.total.toFixed(2)),
    })),
  );
}

export function linhasCategorias(analises: Analise[]) {
  const grupos: Record<string, { total: number; itens: number }> = {};
  let total = 0;
  for (const a of analises) for (const i of a.itens) {
    const k = CAT_LABEL_REL[i.categoria] ?? i.categoria;
    grupos[k] ??= { total: 0, itens: 0 };
    grupos[k].total += i.valor; grupos[k].itens++; total += i.valor;
  }
  return Object.entries(grupos).map(([categoria, g]) => ({
    Categoria: categoria,
    'Total (R$)': Number(g.total.toFixed(2)),
    'Percentual (%)': total ? Number(((g.total / total) * 100).toFixed(2)) : 0,
    Itens: g.itens,
  })).sort((a, b) => b['Total (R$)'] - a['Total (R$)']);
}

export function baixarExcel(analises: Analise[], prestacao?: PrestacaoContexto) {
  const wb = XLSX.utils.book_new();
  if (prestacao) {
    const criancas = criancasValidas(prestacao);
    const ini = formatarDataBR(prestacao.dataInicio);
    const fim = formatarDataBR(prestacao.dataFim);
    const capa = XLSX.utils.aoa_to_sheet([
      ['Prestação de contas'],
      ['Responsável', prestacao.responsavel.trim()],
      ['Criança(s)', criancas.join(', ')],
      ['Período (de)', ini],
      ['Período (até)', fim],
      ['Gerado em', new Date().toLocaleString('pt-BR')],
      ['Total geral (R$)', Number(analises.reduce((s, a) => s + a.total, 0).toFixed(2))],
    ]);
    capa['!cols'] = [{ wch: 24 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, capa, 'Capa');
  }
  const docs = XLSX.utils.json_to_sheet(linhasDocumentos(analises));
  const itens = XLSX.utils.json_to_sheet(linhasItens(analises));
  const cats = XLSX.utils.json_to_sheet(linhasCategorias(analises));
  [docs, itens, cats].forEach(ws => { ws['!cols'] = Array(8).fill({ wch: 22 }); });
  XLSX.utils.book_append_sheet(wb, docs, 'Documentos');
  XLSX.utils.book_append_sheet(wb, itens, 'Itens');
  XLSX.utils.book_append_sheet(wb, cats, 'Categorias');
  XLSX.writeFile(wb, `relatorio-gastos-${Date.now()}.xlsx`);
}

function escaparCsv(v: unknown) {
  const s = String(v ?? '');
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function baixarCSV(analises: Analise[]) {
  const linhas = linhasItens(analises);
  const cab = linhas.length ? Object.keys(linhas[0]) : ['Documento', 'Data', 'Local', 'Destinatário', 'Item', 'Categoria', 'Valor (R$)', 'Total do documento (R$)'];
  const csv = [cab.join(';'), ...linhas.map(l => (Object.values(l) as unknown[]).map(v => escaparCsv(typeof v === 'number' ? v.toFixed(2).replace('.', ',') : v)).join(';'))].join('\n');
  baixarBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `relatorio-itens-${Date.now()}.csv`);
}
