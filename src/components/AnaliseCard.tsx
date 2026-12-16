import { useState } from 'react';
import type { Analise, Item } from '../types';
import { CATEGORIAS, CAT_LABEL, type Categoria } from '../utils/categorias';
import { dentroDoPeriodo, estaForaDoPeriodo } from '../utils/prestacao';

export type { Categoria };

interface Props {
  analise: Analise;
  periodo: { dataInicio: string; dataFim: string };
  onUpdate: (id: string, patch: Partial<Analise>) => boolean;
  onRemove: (id: string) => void;
  onReprocess: (id: string) => Promise<void> | void;
  onRotate: (id: string, degrees: 90 | -90) => Promise<void> | void;
  onRequestCrop: (id: string) => void;
  busy: boolean;
}

const inputStyle: React.CSSProperties = {
  border: '1px solid #d1d5db', borderRadius: 8, padding: '7px 9px', fontSize: 13, width: '100%',
  boxSizing: 'border-box', background: '#fff', color: '#111827',
};
const btnStyle: React.CSSProperties = {
  padding: '6px 12px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff',
  cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151',
};
const btnDanger: React.CSSProperties = { ...btnStyle, color: '#dc2626', borderColor: '#fecaca' };
const iconBtn: React.CSSProperties = {
  width: 32, height: 32, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  borderRadius: 8, border: '1px solid #e5e7eb', background: '#fff', color: '#6b7280', cursor: 'pointer', fontSize: 14,
};

function formatarDeltaData(v: string | null) {
  if (!v) return 'Sem data';
  const [ano, mes, dia] = v.split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : v;
}

export default function AnaliseCard({ analise: a, periodo, onUpdate, onRemove, onReprocess, onRotate, onRequestCrop, busy }: Props) {
  const [editandoDoc, setEditandoDoc] = useState(false);
  const [editandoItem, setEditandoItem] = useState<number | 'novo' | null>(null);
  const [formDoc, setFormDoc] = useState({ dataCompra: a.dataCompra, local: a.local, destinatario: a.destinatario });
  const [formItem, setFormItem] = useState<Item>({ nome: '', valor: 0, categoria: 'outros' });

  const abrirEdicaoDoc = () => {
    setFormDoc({ dataCompra: a.dataCompra, local: a.local, destinatario: a.destinatario });
    setEditandoDoc(true);
  };

  const [erroDoc, setErroDoc] = useState<string | null>(null);
  const salvarDoc = () => {
    if (!dentroDoPeriodo(formDoc.dataCompra, periodo)) {
      setErroDoc('Data fora do período da prestação de contas. Documento recusado.');
      return;
    }
    setErroDoc(null);
    const ok = onUpdate(a.id, {
      dataCompra: formDoc.dataCompra || null,
      local: formDoc.local?.trim() || null,
      destinatario: formDoc.destinatario?.trim() || null,
    });
    if (ok !== false) setEditandoDoc(false);
  };

  const abrirItem = (idx: number | 'novo') => {
    setEditandoItem(idx);
    setFormItem(idx === 'novo' ? { nome: '', valor: 0, categoria: 'outros' } : { ...a.itens[idx] });
  };

  const salvarItem = () => {
    const item: Item = {
      nome: formItem.nome.trim(),
      valor: Number(formItem.valor) || 0,
      categoria: formItem.categoria,
    };
    if (!item.nome) return;
    const itens = editandoItem === 'novo'
      ? [...a.itens, item]
      : a.itens.map((it, i) => (i === editandoItem ? item : it));
    onUpdate(a.id, { itens, total: itens.reduce((s, i) => s + i.valor, 0) });
    setEditandoItem(null);
  };

  const removerItem = (idx: number) => {
    const itens = a.itens.filter((_, i) => i !== idx);
    onUpdate(a.id, { itens, total: itens.reduce((s, i) => s + i.valor, 0) });
    setEditandoItem(null);
  };

  const meta: string[] = [];
  if (a.local) meta.push(a.local);
  if (a.destinatario) meta.push(`Destinatário: ${a.destinatario}`);

  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 4px 14px rgba(0,0,0,0.07)', border: '1px solid #f1f5f9' }}>
      <img src={a.imagem} alt={a.imagemNome} style={{ width: '100%', height: 190, objectFit: 'contain', background: '#f9fafb', borderRadius: 10, marginBottom: 14 }} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#111827', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.imagemNome}</h3>
          <p style={{ color: '#6b7280', fontSize: 13, margin: '3px 0 0' }}>
            {formatarDeltaData(a.dataCompra)}
            {meta.length > 0 && <> · {meta.join(' · ')}</>}
            {estaForaDoPeriodo(a.dataCompra, periodo) && (
              <span style={{ color: '#dc2626', fontWeight: 600 }}> · ⚠ Fora do período da prestação</span>
            )}
          </p>
        </div>
        <button type="button" title="Editar dados do documento" aria-label="Editar dados do documento" onClick={abrirEdicaoDoc} disabled={busy} style={iconBtn}>✎</button>
      </div>

      {editandoDoc && (
        <div style={{ display: 'grid', gap: 8, marginTop: 12, padding: 12, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10 }}>
          <label style={{ fontSize: 12, color: '#64748b' }}>
            Data da compra
            <input
              type="date"
              min={periodo.dataInicio || undefined}
              max={periodo.dataFim || undefined}
              style={inputStyle}
              value={formDoc.dataCompra ?? ''}
              onChange={e => { setFormDoc(f => ({ ...f, dataCompra: e.target.value || null })); setErroDoc(null); }}
            />
          </label>
          {erroDoc && <p style={{ margin: 0, fontSize: 13, color: '#dc2626' }}>{erroDoc}</p>}
          <label style={{ fontSize: 12, color: '#64748b' }}>
            Local
            <input style={inputStyle} value={formDoc.local ?? ''} placeholder="Estabelecimento" onChange={e => setFormDoc(f => ({ ...f, local: e.target.value }))} />
          </label>
          <label style={{ fontSize: 12, color: '#64748b' }}>
            Destinatário (PIX)
            <input style={inputStyle} value={formDoc.destinatario ?? ''} placeholder="Destinatário" onChange={e => setFormDoc(f => ({ ...f, destinatario: e.target.value }))} />
          </label>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" onClick={() => setEditandoDoc(false)} style={btnStyle}>Cancelar</button>
            <button type="button" onClick={salvarDoc} style={{ ...btnStyle, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>Salvar</button>
          </div>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        {a.itens.length === 0 && editandoItem === null && (
          <p style={{ fontSize: 13, color: '#9ca3af', margin: 0 }}>Nenhum item. Use “+ Item” para adicionar.</p>
        )}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {a.itens.map((i, idx) => (
            <li key={idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
              {editandoItem === idx ? (
                <div style={{ display: 'grid', gap: 8, padding: '10px 0' }}>
                  <label style={{ fontSize: 12, color: '#64748b' }}>
                    Item
                    <input style={inputStyle} value={formItem.nome} onChange={e => setFormItem(f => ({ ...f, nome: e.target.value }))} />
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={{ fontSize: 12, color: '#64748b' }}>
                      Valor (R$)
                      <input style={inputStyle} type="number" step="0.01" min="0" value={formItem.valor} onChange={e => setFormItem(f => ({ ...f, valor: Number(e.target.value) }))} />
                    </label>
                    <label style={{ fontSize: 12, color: '#64748b' }}>
                      Categoria
                      <select style={inputStyle} value={formItem.categoria} onChange={e => setFormItem(f => ({ ...f, categoria: e.target.value as Categoria }))}>
                        {CATEGORIAS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button type="button" onClick={() => removerItem(idx)} style={btnDanger}>Excluir item</button>
                    <button type="button" onClick={() => setEditandoItem(null)} style={btnStyle}>Cancelar</button>
                    <button type="button" onClick={salvarItem} style={{ ...btnStyle, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>Salvar</button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, color: '#111827', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.nome}</div>
                    <div style={{ fontSize: 12, color: '#9ca3af' }}>{CAT_LABEL[i.categoria] ?? i.categoria}</div>
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#111827' }}>{i.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                  <button type="button" title="Editar item" aria-label={`Editar ${i.nome}`} onClick={() => abrirItem(idx)} disabled={busy} style={iconBtn}>✎</button>
                </div>
              )}
            </li>
          ))}
        </ul>

        {editandoItem === 'novo' && (
          <div style={{ display: 'grid', gap: 8, padding: '12px 0 0' }}>
            <label style={{ fontSize: 12, color: '#64748b' }}>
              Item
              <input style={inputStyle} value={formItem.nome} placeholder="Nome do item" onChange={e => setFormItem(f => ({ ...f, nome: e.target.value }))} />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ fontSize: 12, color: '#64748b' }}>
                Valor (R$)
                <input style={inputStyle} type="number" step="0.01" min="0" value={formItem.valor} onChange={e => setFormItem(f => ({ ...f, valor: Number(e.target.value) }))} />
              </label>
              <label style={{ fontSize: 12, color: '#64748b' }}>
                Categoria
                <select style={inputStyle} value={formItem.categoria} onChange={e => setFormItem(f => ({ ...f, categoria: e.target.value as Categoria }))}>
                  {CATEGORIAS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setEditandoItem(null)} style={btnStyle}>Cancelar</button>
              <button type="button" onClick={salvarItem} style={{ ...btnStyle, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>Salvar</button>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
        <span style={{ fontSize: 13, color: '#6b7280' }}>Total</span>
        <strong style={{ color: '#111827' }}>{a.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14, paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
        <button onClick={() => abrirItem('novo')} disabled={busy || editandoItem !== null} style={btnStyle}>+ Item</button>
        <button onClick={() => onRotate(a.id, -90)} disabled={busy} style={btnStyle}>Girar -90°</button>
        <button onClick={() => onRotate(a.id, 90)} disabled={busy} style={btnStyle}>Girar +90°</button>
        <button onClick={() => onRequestCrop(a.id)} disabled={busy} style={btnStyle}>Recortar e reprocessar</button>
        <button onClick={() => onReprocess(a.id)} disabled={busy} style={btnStyle}>{busy ? 'Reprocessando…' : 'Reprocessar'}</button>
        <button onClick={() => onRemove(a.id)} disabled={busy} style={{ ...btnDanger, marginLeft: 'auto' }}>Excluir documento</button>
      </div>
    </div>
  );
}
