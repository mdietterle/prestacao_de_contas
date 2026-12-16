import type { Categoria } from '../utils/categorias';

export interface Item {
  nome: string;
  valor: number;
  categoria: Categoria;
}

export interface Analise {
  id: string;
  imagem: string;
  imagemNome: string;
  itens: Item[];
  total: number;
  dataCompra: string | null;
  local: string | null;
  destinatario: string | null;
  criadoEm: string;
}