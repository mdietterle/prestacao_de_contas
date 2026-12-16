import jsPDF from 'jspdf';
import type { Analise } from '../types';
import { formatMoney } from './helpers';

import { CAT_LABEL } from './categorias';

export function gerarPDFTotalizacao(analises: Analise[]) {
  const pdf = new jsPDF();
  const grupos: Record<string, number> = {};
  let totalGeral = 0;

  for (const a of analises) {
    for (const i of a.itens) {
      grupos[i.categoria] = (grupos[i.categoria] || 0) + i.valor;
      totalGeral += i.valor;
    }
  }

  pdf.setFontSize(16);
  pdf.text('Totalização por Grupo', 14, 20);
  pdf.setFontSize(10);
  pdf.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 14, 28);
  pdf.text(`Notas/cupons analisados: ${analises.length}`, 14, 34);

  let y = 46;
  pdf.setFontSize(12);
  pdf.text('Categoria', 14, y);
  pdf.text('Total', 100, y);
  y += 6;
  pdf.line(14, y, 140, y);
  y += 6;

  for (const [cat, val] of Object.entries(grupos)) {
    pdf.text(CAT_LABEL[cat] || cat, 14, y);
    pdf.text(formatMoney(val), 100, y);
    y += 8;
  }

  y += 4;
  pdf.setFontSize(12);
  pdf.text('Total Geral', 14, y);
  pdf.text(formatMoney(totalGeral), 100, y);

  pdf.save(`totalizacao-${Date.now()}.pdf`);
}
