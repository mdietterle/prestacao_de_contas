import JSZip from 'jszip';
import type { Analise } from '../types';
import { formatMoney } from './helpers';

export async function gerarZip(analises: Analise[]): Promise<Blob> {
  const zip = new JSZip();

  for (const a of analises) {
    const folder = zip.folder(a.id);
    if (!folder) continue;

    // Imagem original
    const base64 = a.imagem.split(',')[1];
    if (base64) {
      folder.file(a.imagemNome, base64, { base64: true });
    }

    // JSON da análise
    const json = {
      id: a.id,
      imagemNome: a.imagemNome,
      itens: a.itens,
      total: a.total,
      criadoEm: a.criadoEm,
    };
    folder.file('analise.json', JSON.stringify(json, null, 2));

    // TXT resumo
    const linhas = [
      `Análise: ${a.id}`,
      `Arquivo: ${a.imagemNome}`,
      `Data: ${new Date(a.criadoEm).toLocaleString('pt-BR')}`,
      '',
      'Itens:',
      ...a.itens.map(i => `  - ${i.nome}: ${formatMoney(i.valor)} (${i.categoria})`),
      '',
      `Total: ${formatMoney(a.total)}`,
    ];
    folder.file('resumo.txt', linhas.join('\n'));
  }

  return zip.generateAsync({ type: 'blob' });
}

export function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}