export const CATEGORIA_VALUES = [
  'alimentacao',
  'vestuario',
  'moradia',
  'transporte',
  'saude',
  'educacao',
  'higiene',
  'lazer',
  'eletronicos_utensilios',
  'servicos',
  'outros',
] as const;

export type Categoria = (typeof CATEGORIA_VALUES)[number];

export const CATEGORIAS: { value: Categoria; label: string }[] = [
  { value: 'alimentacao', label: 'Alimentação' },
  { value: 'vestuario', label: 'Vestuário e calçados' },
  { value: 'moradia', label: 'Moradia' },
  { value: 'transporte', label: 'Transporte' },
  { value: 'saude', label: 'Saúde' },
  { value: 'educacao', label: 'Educação' },
  { value: 'higiene', label: 'Higiene e beleza' },
  { value: 'lazer', label: 'Lazer e entretenimento' },
  { value: 'eletronicos_utensilios', label: 'Eletrônicos e utensílios' },
  { value: 'servicos', label: 'Serviços' },
  { value: 'outros', label: 'Outros' },
];

export const CAT_LABEL: Record<string, string> = Object.fromEntries(
  CATEGORIAS.map(c => [c.value, c.label]),
);

export const CAT_COLOR: Record<string, string> = {
  alimentacao: '#f59e0b',
  vestuario: '#8b5cf6',
  moradia: '#0ea5e9',
  transporte: '#f97316',
  saude: '#10b981',
  educacao: '#3b82f6',
  higiene: '#ec4899',
  lazer: '#06b6d4',
  eletronicos_utensilios: '#6366f1',
  servicos: '#14b8a6',
  outros: '#6b7280',
};

const CHAVES: [Categoria, RegExp][] = [
  ['vestuario', /vest|roup|cal[cç]ad|[tê]nis|[sé]apato|chinelo|bota|meia|cal[cç]a|bermuda|camisa|camiseta|moletom|casaco|blusa|anaquim|under|cueca|suti[aã]|calcinha|lingerie|pijama|terno|gravata|acess[oó]rio|bolsa|mochila|rel[oó]gio|oportunidade|loja de roupas/i],
  ['alimentacao', /alim|comida|food|mercado|supermerc|alimento|bebida|restaurante|lanch|padaria|carne|fruta|leite|cafe/i],
  ['moradia', /moradia|aluguel|condom[ií]nio|iptu|imobili[aá]ria|móvel|móveis|colch[aã]o|cama|mesa|cadeira|sof[aá]|arm[aá]rio|eletrodoméstico|geladeira|fog[aã]o|lavadora/i],
  ['transporte', /transporte|combust[ií]vel|gasolina|etanol|diesel|posto|uber|99|taxi|ped[aá]gio|seguro auto|licenciamento|oficina|pe[cç]a.*ve[ií]culo|ve[ií]culo|carro|moto|pneu/i],
  ['saude', /sa[uú]de|saud|medic|farm[aá]cia|clinica|cl[ií]nica|hospital|consult[aó]rio|exame|tratamento|dentista|oftalmol|plano de sa[uú]de|vacina|suplemento/i],
  ['educacao', /educa|escola|livro|cadern|material escolar|universidade|faculdade|curso|treinamento|matr[ií]cula|mensalidade escolar/i],
  ['higiene', /higiene|limpeza|cosm[eé]tico|beleza|perfume|shampoo|sabonete|desodorante|fralda|papel higi[eê]nico|material de limpeza|barbearia|sal[aã]o/i],
  ['lazer', /lazer|entretenimento|cinema|teatro|show|ingresso|viagem|hotel|passeio|jogo|brinquedo|pet shop|ra[cç][aã]o/i],
  ['eletronicos_utensilios', /eletr[oô]nico|celular|smartphone|notebook|computador|tablet|fone|carregador|cabo|bateria|eletrodoméstico|utens[ií]lio|panela|talher|prato|caneca/i],
  ['servicos', /servi[cç]o|assinatura|assinatura digital|streaming|internet|telefonia|telefone|seguro(exceto auto)|contabilidade|advocacia|reparo|manuten[cç][aã]o|lavanderia|entrega/i],
];

export function normalizarCategoria(c: string, nome = ''): Categoria {
  const v = (c || '').toLowerCase().trim();
  const valor = v.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z_]/g, '');
  if ((CATEGORIA_VALUES as readonly string[]).includes(valor)) return valor as Categoria;

  const aliases: Record<string, Categoria> = {
    vestuario: 'vestuario', roupa: 'vestuario', roupas: 'vestuario', calçado: 'vestuario', calcado: 'vestuario',
    moradia: 'moradia', casa: 'moradia', aluguel: 'moradia',
    transporte: 'transporte', combustivel: 'transporte',
    lazer: 'lazer', entretenimento: 'lazer',
    eletronicos: 'eletronicos_utensilios', eletronico: 'eletronicos_utensilios', utensilios: 'eletronicos_utensilios',
    servico: 'servicos', servicos: 'servicos',
    higiene_beleza: 'higiene', beleza: 'higiene',
  };
  if (aliases[v]) return aliases[v];
  if (aliases[valor]) return aliases[valor];

  const texto = `${v} ${nome}`;
  for (const [cat, re] of CHAVES) if (re.test(texto)) return cat;
  if (v.includes('alim') || v.includes('comida') || v.includes('food')) return 'alimentacao';
  if (v.includes('edu') || v.includes('escola')) return 'educacao';
  return 'outros';
}
