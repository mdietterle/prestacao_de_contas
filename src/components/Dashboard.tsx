import { useState } from 'react';
import type { Analise } from '../types';
import { CAT_LABEL, CAT_COLOR } from '../utils/categorias';

const BRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const panel: React.CSSProperties = { flex: 1, minWidth: 260, background: '#fff', borderRadius: 8, padding: 16 };
const barRow = (label: string, val: number, max: number, color: string, suffix?: string) => (
  <div key={label} style={{ marginBottom: 8 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 2 }}>
      <span>{label}</span><span>{suffix ?? BRL(val)}</span>
    </div>
    <div style={{ height: 10, background: '#e5e7eb', borderRadius: 5, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${max ? (val / max) * 100 : 0}%`, background: color }} />
    </div>
  </div>
);

export default function Dashboard({ analises }: { analises: Analise[] }) {
  const [limitePrevisto, setLimitePrevisto] = useState('');
  const grupos: Record<string, number> = {};
  let totalGeral = 0;
  let totalItens = 0;
  for (const a of analises) {
    for (const i of a.itens) {
      grupos[i.categoria] = (grupos[i.categoria] || 0) + i.valor;
      totalGeral += i.valor;
      totalItens++;
    }
  }

  const porLocal: Record<string, number> = {};
  for (const a of analises) {
    const loc = a.local || 'Desconhecido';
    porLocal[loc] = (porLocal[loc] || 0) + a.total;
  }

  const porData: Record<string, number> = {};
  for (const a of analises) {
    const d = a.dataCompra || 'Sem data';
    porData[d] = (porData[d] || 0) + a.total;
  }

  const maxGrupo = Math.max(...Object.values(grupos), 1);
  const maxLocal = Math.max(...Object.values(porLocal), 1);
  const maxData = Math.max(...Object.values(porData), 1);
  const mediaPorNota = analises.length ? totalGeral / analises.length : 0;

  const porMes: Record<string, number> = {};
  for (const a of analises) {
    const k = a.dataCompra ? a.dataCompra.slice(0, 7) : 'Sem data';
    porMes[k] = (porMes[k] || 0) + a.total;
  }
  const meses = Object.entries(porMes).sort(([a], [b]) => a.localeCompare(b));
  const maxMes = Math.max(...meses.map(([, v]) => v), 1);

  const porFornecedor: Record<string, number> = {};
  for (const a of analises) for (const i of a.itens) {
    const nome = a.local || a.destinatario || 'Desconhecido';
    porFornecedor[nome] = (porFornecedor[nome] || 0) + i.valor;
  }
  const fornecedores = Object.entries(porFornecedor).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxFornecedor = Math.max(...fornecedores.map(([, v]) => v), 1);

  const diasComData = [...new Set(analises.map(a => a.dataCompra).filter(Boolean))] as string[];
  let mediaDiaria = 0;
  if (diasComData.length) {
    const primeiro = new Date(`${diasComData.slice().sort()[0]}T00:00:00`);
    const ultimo = new Date(`${diasComData.slice().sort().at(-1)}T00:00:00`);
    const dias = Math.max(1, Math.round((ultimo.getTime() - primeiro.getTime()) / 86400000) + 1);
    mediaDiaria = analises.filter(a => a.dataCompra).reduce((s, a) => s + a.total, 0) / dias;
  }
  const previsto = Number(limitePrevisto.replace(',', '.')) || 0;
  const percentualPrevisto = previsto ? (totalGeral / previsto) * 100 : 0;

  // Pie chart (donut) data
  const pieEntries = Object.entries(grupos).filter(([, v]) => v > 0);
  const pieTotal = pieEntries.reduce((s, [, v]) => s + v, 0) || 1;
  let acc = 0;
  const slices = pieEntries.map(([cat, val]) => {
    const start = (acc / pieTotal) * 2 * Math.PI;
    acc += val;
    const end = (acc / pieTotal) * 2 * Math.PI;
    return { cat, val, start, end };
  });

  const polarToCartesian = (cx: number, cy: number, r: number, angle: number) => ({
    x: cx + r * Math.cos(angle - Math.PI / 2),
    y: cy + r * Math.sin(angle - Math.PI / 2),
  });

  const describeArc = (cx: number, cy: number, r: number, start: number, end: number) => {
    const s = polarToCartesian(cx, cy, r, start);
    const e = polarToCartesian(cx, cy, r, end);
    const large = end - start > Math.PI ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
  };

  const card = (label: string, valor: string, cor: string) => (
    <div style={{ flex: 1, minWidth: 160, padding: 16, borderRadius: 8, background: cor, color: '#fff' }}>
      <div style={{ fontSize: 12, opacity: 0.9 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 'bold', marginTop: 4 }}>{valor}</div>
    </div>
  );

  return (
    <div style={{ marginTop: 24, padding: 16, border: '1px solid #ddd', borderRadius: 8, background: '#fafafa' }}>
      <h2>Dashboard</h2>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        {card('Total geral', totalGeral.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), '#3b82f6')}
        {card('Notas/cupons', String(analises.length), '#10b981')}
        {card('Itens', String(totalItens), '#f59e0b')}
        {card('Média por nota', mediaPorNota.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), '#ec4899')}
        {card('Média diária', BRL(mediaDiaria), '#0891b2')}
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 24 }}>
        {/* Donut chart */}
        <div style={{ flex: 1, minWidth: 260, background: '#fff', borderRadius: 8, padding: 16 }}>
          <h3>Distribuição por categoria</h3>
          <svg viewBox="0 0 200 200" width={180} height={180} style={{ margin: '0 auto', display: 'block' }}>
            {slices.map((sl, idx) => (
              <path
                key={idx}
                d={describeArc(100, 100, 70, sl.start, sl.end)}
                fill="none"
                stroke={CAT_COLOR[sl.cat] || '#999'}
                strokeWidth={30}
              />
            ))}
            <text x={100} y={100} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight="bold" fill="#111">
              {totalGeral.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </text>
          </svg>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8, justifyContent: 'center' }}>
            {pieEntries.map(([cat, val]) => (
              <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: CAT_COLOR[cat] || '#999', display: 'inline-block' }} />
                <span>{CAT_LABEL[cat] || cat} ({((val / pieTotal) * 100).toFixed(0)}%)</span>
              </div>
            ))}
          </div>
        </div>

        {/* Barras por categoria */}
        <div style={{ flex: 1, minWidth: 260, background: '#fff', borderRadius: 8, padding: 16 }}>
          <h3>Total por categoria</h3>
          {Object.entries(grupos).map(([cat, val]) => (
            <div key={cat} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 2 }}>
                <span>{CAT_LABEL[cat] || cat}</span>
                <span>{val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
              </div>
              <div style={{ height: 12, background: '#e5e7eb', borderRadius: 6, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${(val / maxGrupo) * 100}%`, background: CAT_COLOR[cat] || '#999', transition: 'width 0.3s' }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 24 }}>
        <div style={{ flex: 1, minWidth: 260, background: '#fff', borderRadius: 8, padding: 16 }}>
          <h3>Por local</h3>
          {Object.entries(porLocal).map(([loc, val]) => (
            <div key={loc} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 2 }}>
                <span>{loc}</span>
                <span>{val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
              </div>
              <div style={{ height: 10, background: '#e5e7eb', borderRadius: 5, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${(val / maxLocal) * 100}%`, background: '#6366f1' }} />
              </div>
            </div>
          ))}
        </div>

        <div style={{ flex: 1, minWidth: 260, background: '#fff', borderRadius: 8, padding: 16 }}>
          <h3>Por data</h3>
          {Object.entries(porData).map(([d, val]) => (
            <div key={d} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 2 }}>
                <span>{d}</span>
                <span>{val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
              </div>
              <div style={{ height: 10, background: '#e5e7eb', borderRadius: 5, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${(val / maxData) * 100}%`, background: '#14b8a6' }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 260, background: '#fff', borderRadius: 8, padding: 16 }}>
          <h3>Itens mais caros (top 5)</h3>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {analises.flatMap(a => a.itens).slice().sort((a, b) => b.valor - a.valor).slice(0, 5).map((i, idx) => (
              <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 14 }}>
                <span>{i.nome} ({CAT_LABEL[i.categoria] || i.categoria})</span>
                <span>{i.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
              </li>
            ))}
          </ul>
        </div>

        <div style={{ flex: 1, minWidth: 260, background: '#fff', borderRadius: 8, padding: 16 }}>
          <h3>Comparativo percentual por categoria</h3>
          {Object.entries(grupos).map(([cat, val]) => (
            <div key={cat} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '4px 0' }}>
              <span>{CAT_LABEL[cat] || cat}</span>
              <span>{((val / (totalGeral || 1)) * 100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 24 }}>
        <div style={panel}>
          <h3>Evolução mensal</h3>
          {meses.length ? meses.map(([mes, val]) => barRow(mes === 'Sem data' ? mes : `${mes.slice(5, 7)}/${mes.slice(0, 4)}`, val, maxMes, '#2563eb')) : <p>Sem datas informadas.</p>}
        </div>

        <div style={panel}>
          <h3>Maiores fornecedores/destinatários</h3>
          {fornecedores.length ? fornecedores.map(([nome, val]) => barRow(nome, val, maxFornecedor, '#7c3aed')) : <p>Sem dados.</p>}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 24 }}>
        <div style={panel}>
          <h3>Média diária</h3>
          <p style={{ fontSize: 28, fontWeight: 800, margin: '8px 0' }}>{BRL(mediaDiaria)}</p>
          <p style={{ color: '#6b7280', fontSize: 13 }}>Intervalo entre primeira e última compra datada.</p>
        </div>

        <div style={panel}>
          <h3>Previsto × realizado</h3>
          <label style={{ display: 'block', fontSize: 13, color: '#6b7280', marginBottom: 8 }}>
            Valor previsto (R$)
            <input inputMode="decimal" value={limitePrevisto} onChange={e => setLimitePrevisto(e.target.value)} placeholder="Ex.: 2000" style={{ width: '100%', marginTop: 4, padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 8 }} />
          </label>
          <div style={{ height: 14, background: '#e5e7eb', borderRadius: 7, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(100, percentualPrevisto)}%`, background: percentualPrevisto > 100 ? '#dc2626' : '#059669' }} />
          </div>
          <p style={{ fontSize: 13, marginTop: 8 }}>
            {previsto ? <>Realizado: <strong>{BRL(totalGeral)}</strong> de {BRL(previsto)} ({percentualPrevisto.toFixed(1)}%)</> : 'Informe um valor previsto para comparar.'}
          </p>
        </div>
      </div>
    </div>
  );
}
