import { Groq } from 'groq-sdk';
import type { Item } from '../types';
import { normalizarCategoria } from '../utils/helpers';

let client: Groq | null = null;

function getClient() {
  if (!client) {
    const apiKey = import.meta.env.VITE_GROQ_API_KEY;
    const baseURL = import.meta.env.VITE_GROQ_BASE_URL;
    if (!apiKey) throw new Error('VITE_GROQ_API_KEY not configured');
    client = new Groq({ apiKey, baseURL, dangerouslyAllowBrowser: true });
  }
  return client;
}

export interface DadosNota {
  dataCompra: string | null;
  local: string | null;
  destinatario: string | null;
  itens: Item[];
}

export async function extrairItens(base64: string, mediaType: string = 'image/jpeg'): Promise<DadosNota> {
  const groq = getClient();

  const prompt = `
Extraia os dados deste comprovante/documento (pode ser PIX, extrato bancário, extrato de cartão de crédito, NFe, nota fiscal, cupom fiscal). A imagem pode estar amassada, vincada, desfocada ou parcialmente ilegível.
O local (nome do estabelecimento/beneficiário) está impresso na imagem, NÃO no nome do arquivo.
Tente inferir texto parcialmente ilegível por contexto.
Para PIX: o valor da transação SEMPRE está presente (campo "Valor" ou "R$"). Extraia-o obrigatoriamente.
Para extrato de cartão de crédito: cada lançamento SEMPRE tem valor maior que 0. Extraia todos os lançamentos.
Para extratos, extraia cada transação como um item (descrição + valor).
Responda SOMENTE em JSON válido, sem markdown, sem texto extra.
Formato: {"dataCompra": "YYYY-MM-DD ou null", "local": "nome do estabelecimento ou null", "destinatario": "nome do destinatário (PIX) ou null", "itens": [{"nome": "...", "valor": <numero>, "categoria": "<cat>"}]}
categoria: uma de: alimentacao, vestuario, moradia, transporte, saude, educacao, higiene, lazer, eletronicos_utensilios, servicos, outros.
Regras importantes:
- vestuario inclui roupas, calçados, acessórios de vestir (bolsa, mochila, relógio).
- moradia inclui aluguel, condomínio, IPTU, móveis e eletrodomésticos de casa.
- transporte inclui combustível, pedágio, Uber/99/táxi, seguro e manutenção de veículo.
- higiene inclui produtos de limpeza e beleza/cosméticos.
- lazer inclui viagem, hotel, cinema, shows, jogos e pet/rações.
- eletronicos_utensilios inclui eletrônicos e utensílios domésticos.
- servicos inclui assinaturas, internet, telefonia, seguros (exceto auto), reparos e demais serviços.
- Se o item for medicamento/farmácia, use saude. Se for livro/material escolar/curso, use educacao.
- Nunca use "outros" se uma das categorias acima se aplicar claramente.
Se não houver itens claros, retorne {"itens": []}
`;

  const res = await groq.chat.completions.create({
    model: 'qwen/qwen3.8-27b',
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:${mediaType};base64,${base64}` } },
        ],
      },
    ],
    temperature: 0,
    max_completion_tokens: 1024,
    response_format: { type: 'json_object' },
  });

  const texto = res.choices[0]?.message?.content || '';
  const limpo = texto.replace(/```json/g, '').replace(/```/g, '').trim();
  const data = JSON.parse(limpo);

  return {
    dataCompra: data.dataCompra || null,
    local: data.local || null,
    destinatario: data.destinatario || null,
    itens: data.itens.map((i: any) => ({
      nome: i.nome,
      valor: Number(i.valor) || 0,
      categoria: normalizarCategoria(i.categoria || '', i.nome || ''),
    })),
  };
}
