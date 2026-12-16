import jsPDF from 'jspdf';
import type { Analise } from '../types';
import { formatMoney } from './helpers';
import { CAT_LABEL, CAT_COLOR } from './categorias';

const W = 210;
const M = 16; // margem

function limpar(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();
}

function fmtData(v: string | null) {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Nao informada';
  const [a, m, d] = v.split('-');
  return `${d}/${m}/${a}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function novoDocumento(pdf: jsPDF) {
  pdf.addPage();
  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.3);
  pdf.line(M, 12, W - M, 12);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(156, 163, 175);
  pdf.text('Relatorio detalhado de gastos', M, 9);
  pdf.text(new Date().toLocaleDateString('pt-BR'), W - M, 9, { align: 'right' });
  return 20;
}

function garantirEspaco(pdf: jsPDF, y: number, linhas = 1) {
  if (y + linhas * 6.5 > 282) return novoDocumento(pdf);
  return y;
}

import type { PrestacaoContexto } from './prestacao';
import { criancasValidas, formatarDataBR } from './prestacao';

export function gerarPDFDetalhado(analises: Analise[], prestacao?: PrestacaoContexto) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const totalGeral = analises.reduce((s, a) => s + a.total, 0);
  const totalItens = analises.reduce((s, a) => s + a.itens.length, 0);

  // ---------- Agregações para a análise ----------
  const porCategoria = new Map<string, number>();
  const porLocal = new Map<string, number>();
  const porMes = new Map<string, number>();
  const itensFlat = analises.flatMap(a => a.itens.map(i => ({ ...i, doc: a })));
  let semData = 0;
  for (const a of analises) {
    porLocal.set(a.local || a.destinatario || 'Nao identificado', (porLocal.get(a.local || a.destinatario || 'Nao identificado') ?? 0) + a.total);
    const mes = a.dataCompra?.slice(0, 7);
    if (mes && /^\d{4}-\d{2}$/.test(mes)) porMes.set(mes, (porMes.get(mes) ?? 0) + a.total);
    else semData += a.total;
  }
  for (const i of itensFlat) {
    porCategoria.set(i.categoria, (porCategoria.get(i.categoria) ?? 0) + i.valor);
  }
  const catOrdenadas = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);
  const locaisOrdenados = [...porLocal.entries()].sort((a, b) => b[1] - a[1]);
  const mesesOrdenados = [...porMes.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const ticketMedio = analises.length ? totalGeral / analises.length : 0;
  const mediaItem = totalItens ? totalGeral / totalItens : 0;
  const maiorDoc = [...analises].sort((a, b) => b.total - a.total)[0];
  const maiorItem = [...itensFlat].sort((a, b) => b.valor - a.valor)[0];
  const datasValidas = analises.map(a => a.dataCompra).filter((v): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)).sort();
  const primeiraData = datasValidas[0];
  const ultimaData = datasValidas[datasValidas.length - 1];
  let diasPeriodo = 0;
  let mediaDiaria = 0;
  if (primeiraData && ultimaData) {
    diasPeriodo = Math.max(1, Math.round((new Date(`${ultimaData}T00:00:00`).getTime() - new Date(`${primeiraData}T00:00:00`).getTime()) / 86400000) + 1);
    const totalDatado = analises.filter(a => a.dataCompra).reduce((s, a) => s + a.total, 0);
    mediaDiaria = totalDatado / diasPeriodo;
  }

  // ---------- Página de rosto ----------
  pdf.setFillColor(17, 24, 39);
  pdf.rect(0, 0, W, 78, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(148, 163, 184);
  pdf.text('PRESTACAO DE CONTAS', M, 24);
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(30);
  pdf.splitTextToSize('Relatorio detalhado de gastos', W - 2 * M).forEach((l: string, i: number) => pdf.text(l, M, 36 + i * 11));
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.setTextColor(203, 213, 225);
  let coverY = 66;
  pdf.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, M, coverY);
  if (prestacao) {
    const criancas = criancasValidas(prestacao);
    const linhasCtx: string[] = [];
    if (prestacao.responsavel.trim()) linhasCtx.push(`Responsavel: ${limpar(prestacao.responsavel)}`);
    if (criancas.length) linhasCtx.push(`Crianca(s): ${limpar(criancas.join(', '))}`);
    if (prestacao.dataInicio || prestacao.dataFim) {
      linhasCtx.push(`Periodo: ${limpar(formatarDataBR(prestacao.dataInicio))} a ${limpar(formatarDataBR(prestacao.dataFim))}`);
    }
    linhasCtx.forEach(l => { coverY += 5; pdf.text(l.slice(0, 110), M, coverY); });
  }

  // KPIs em cards
  const kpis: [string, string][] = [
    ['Total geral', formatMoney(totalGeral)],
    ['Documentos', String(analises.length)],
    ['Itens', String(totalItens)],
    ['Ticket medio', formatMoney(ticketMedio)],
  ];
  const cardW = (W - 2 * M - 3 * 4) / 4;
  kpis.forEach(([label, valor], i) => {
    const x = M + i * (cardW + 4);
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(229, 231, 235);
    pdf.roundedRect(x, 88, cardW, 26, 2, 2, 'FD');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text(label.toUpperCase(), x + 4, 95);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(valor.length > 14 ? 11 : 14);
    pdf.setTextColor(17, 24, 39);
    pdf.text(valor, x + 4, 105);
  });

  let y = 126;
  pdf.setTextColor(17, 24, 39);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text('Analise basica das despesas', M, y);
  y += 4;
  pdf.setDrawColor(37, 99, 235);
  pdf.setLineWidth(0.8);
  pdf.line(M, y, M + 22, y);
  y += 9;

  const bullet = (titulo: string, texto: string) => {
    y = garantirEspaco(pdf, y, 3);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(17, 24, 39);
    const linhasTitulo = pdf.splitTextToSize(`${titulo} `, W - 2 * M);
    const wTitulo = pdf.getTextWidth(`${titulo} `);
    let resto = texto;
    pdf.setFont('helvetica', 'normal');
    const primeiras = pdf.splitTextToSize(resto, W - 2 * M - wTitulo);
    if (primeiras.length) {
      pdf.setFont('helvetica', 'bold'); pdf.text(titulo, M, y);
      pdf.setFont('helvetica', 'normal'); pdf.setTextColor(55, 65, 81);
      pdf.text(primeiras[0], M + wTitulo, y);
      y += 5.5;
      resto = primeiras.slice(1).join(' ');
      if (resto) pdf.splitTextToSize(resto, W - 2 * M).forEach((l: string) => { y = garantirEspaco(pdf, y); pdf.text(l, M, y); y += 5.5; });
    } else {
      pdf.splitTextToSize(texto, W - 2 * M).forEach((l: string) => { y = garantirEspaco(pdf, y); pdf.text(l, M, y); y += 5.5; });
    }
    void linhasTitulo;
    y += 3;
  };

  const principal = catOrdenadas[0];
  if (principal) {
    const pct = totalGeral ? (principal[1] / totalGeral) * 100 : 0;
    bullet('Categoria predominante:', `${CAT_LABEL[principal[0]] ?? principal[0]} concentra ${formatMoney(principal[1])} (${pct.toFixed(1)}% do total).`);
  }
  if (maiorDoc) {
    bullet('Maior documento:', `${limpar(maiorDoc.imagemNome).slice(0, 60)} somou ${formatMoney(maiorDoc.total)}${maiorDoc.local ? ` em ${limpar(maiorDoc.local)}` : ''}${maiorDoc.dataCompra ? `, em ${fmtData(maiorDoc.dataCompra)}` : ''}.`);
  }
  if (maiorItem) {
    bullet('Item mais caro:', `${limpar(maiorItem.nome).slice(0, 60)} custou ${formatMoney(maiorItem.valor)} (${CAT_LABEL[maiorItem.categoria] ?? maiorItem.categoria}).`);
  }
  bullet('Medias:', `ticket medio de ${formatMoney(ticketMedio)} por documento e ${formatMoney(mediaItem)} por item extraido.`);
  if (diasPeriodo > 0) {
    bullet('Ritmo de gasto:', `entre ${fmtData(primeiraData)} e ${fmtData(ultimaData)} (${diasPeriodo} dia(s)), a media foi de ${formatMoney(mediaDiaria)} por dia.`);
  }
  if (semData > 0) {
    bullet('Atencao:', `${formatMoney(semData)} esta em documento(s) sem data de compra identificada. Revise em Documentos > editar.`);
  }
  if (locaisOrdenados[0]) {
    bullet('Principal local/destinatario:', `${limpar(locaisOrdenados[0][0]).slice(0, 60)} recebeu ${formatMoney(locaisOrdenados[0][1])} no periodo.`);
  }

  // Barra horizontal: categorias
  y = garantirEspaco(pdf, y + 4, 2);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(17, 24, 39);
  pdf.text('Despesas por categoria', M, y); y += 8;
  const maxCat = Math.max(...catOrdenadas.map(([, v]) => v), 1);
  for (const [cat, val] of catOrdenadas) {
    y = garantirEspaco(pdf, y);
    const pct = totalGeral ? (val / totalGeral) * 100 : 0;
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(55, 65, 81);
    pdf.text((CAT_LABEL[cat] ?? cat).slice(0, 34), M, y);
    pdf.text(`${formatMoney(val)}  (${pct.toFixed(1)}%)`, W - M, y, { align: 'right' });
    y += 3;
    const [r, g, b] = hexToRgb(CAT_COLOR[cat] ?? '#9ca3af');
    pdf.setFillColor(229, 231, 235);
    pdf.rect(M, y, W - 2 * M, 3.2, 'F');
    pdf.setFillColor(r, g, b);
    pdf.rect(M, y, (W - 2 * M) * (val / maxCat), 3.2, 'F');
    y += 8;
  }

  // Evolução mensal (tabela simples)
  y = garantirEspaco(pdf, y + 2, 2);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(17, 24, 39);
  pdf.text('Evolucao mensal', M, y); y += 7;
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(55, 65, 81);
  if (mesesOrdenados.length) {
    for (const [mes, val] of mesesOrdenados) {
      y = garantirEspaco(pdf, y);
      pdf.text(`${mes.slice(5, 7)}/${mes.slice(0, 4)}`, M, y);
      pdf.text(formatMoney(val), W - M, y, { align: 'right' });
      y += 6;
    }
  } else {
    pdf.text('Sem despesas com data identificada.', M, y); y += 6;
  }

  // ---------- Documentos detalhados ----------
  analises.forEach((a, idx) => {
    y = garantirEspaco(pdf, y + 10, 8);
    pdf.setFillColor(243, 244, 246);
    pdf.rect(M, y - 6, W - 2 * M, 10, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(17, 24, 39);
    pdf.text(`${idx + 1}. ${limpar(a.imagemNome).slice(0, 72)}`, M + 3, y + 1);
    pdf.text(formatMoney(a.total), W - M - 3, y + 1, { align: 'right' });
    y += 10;

    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9.5); pdf.setTextColor(75, 85, 99);
    const meta = [
      `Data: ${fmtData(a.dataCompra)}`,
      a.local ? `Local: ${limpar(a.local)}` : null,
      a.destinatario ? `Destinatario: ${limpar(a.destinatario)}` : null,
      `${a.itens.length} item(ns)`,
    ].filter(Boolean).join('   |   ');
    pdf.splitTextToSize(meta, W - 2 * M).forEach((l: string) => { y = garantirEspaco(pdf, y); pdf.text(l, M, y); y += 5; });
    y += 2;

    // Cabeçalho da tabela
    y = garantirEspaco(pdf, y);
    pdf.setFillColor(17, 24, 39);
    pdf.rect(M, y - 4.5, W - 2 * M, 7.5, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(255, 255, 255);
    pdf.text('Item', M + 3, y);
    pdf.text('Categoria', 122, y);
    pdf.text('Valor', W - M - 3, y, { align: 'right' });
    y += 7;

    pdf.setFont('helvetica', 'normal'); pdf.setTextColor(31, 41, 55); pdf.setFontSize(10);
    if (!a.itens.length) {
      pdf.text('Nenhum item extraido para este documento.', M + 3, y); y += 6;
    }
    a.itens.forEach((item, i) => {
      y = garantirEspaco(pdf, y);
      if (i % 2 === 0) { pdf.setFillColor(249, 250, 251); pdf.rect(M, y - 4.5, W - 2 * M, 7, 'F'); }
      pdf.setFontSize(10);
      pdf.text(limpar(item.nome).slice(0, 62), M + 3, y);
      pdf.setTextColor(107, 114, 128);
      pdf.text((CAT_LABEL[item.categoria] ?? item.categoria).slice(0, 26), 122, y);
      pdf.setTextColor(31, 41, 55);
      pdf.text(formatMoney(item.valor), W - M - 3, y, { align: 'right' });
      y += 7;
    });

    y = garantirEspaco(pdf, y);
    pdf.setDrawColor(209, 213, 219); pdf.setLineWidth(0.2);
    pdf.line(M, y - 2, W - M, y - 2);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10.5); pdf.setTextColor(17, 24, 39);
    pdf.text('Total do documento', M + 3, y + 3);
    pdf.text(formatMoney(a.total), W - M - 3, y + 3, { align: 'right' });
    y += 10;
  });

  // Rodapé com numeração em todas as páginas (exceto capa)
  const totalPaginas = pdf.getNumberOfPages();
  for (let p = 2; p <= totalPaginas; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(156, 163, 175);
    pdf.text(`Total geral: ${formatMoney(totalGeral)}`, M, 290);
    pdf.text(`Pagina ${p - 1} de ${totalPaginas - 1}`, W - M, 290, { align: 'right' });
  }

  pdf.save(`relatorio-detalhado-${Date.now()}.pdf`);
}
