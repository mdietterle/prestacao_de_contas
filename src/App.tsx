import { useState } from 'react';
import { fileToBase64, mediaTypeOf } from './utils/helpers';
import { extrairItens } from './services/groq';
import CropperDialog from './components/CropperDialog';
import { gerarZip, baixarBlob } from './utils/zip';
import { gerarPDFTotalizacao } from './utils/pdf';
import { gerarPDFDetalhado } from './utils/pdfDetalhado';
import { baixarCSV, baixarExcel } from './utils/relatorios';
import Dashboard from './components/Dashboard';
import AnaliseCard from './components/AnaliseCard';
import { applyImageEdit, type ImageEditState } from './utils/imageEdit';
import type { Analise } from './types';
import { PRESTACAO_VAZIA, prestacaoValida, periodoValido, dentroDoPeriodo, estaForaDoPeriodo, formatarDataBR, type PrestacaoContexto } from './utils/prestacao';

const cardStyle: React.CSSProperties = {
  background: '#fff',
  borderRadius: 12,
  padding: 24,
  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
  marginBottom: 24,
};

export default function App() {
  type Aba = 'importar' | 'dashboard' | 'documentos' | 'relatorios';
  const [aba, setAba] = useState<Aba>('importar');
  const [analises, setAnalises] = useState<Analise[]>([]);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [rotacoes, setRotacoes] = useState<Record<string, ImageEditState['rotation']>>({});
  const [recortes, setRecortes] = useState<Record<string, string>>({});
  const [recorteOrigens, setRecorteOrigens] = useState<Record<string, string>>({});
  const [prestacao, setPrestacao] = useState<PrestacaoContexto>(PRESTACAO_VAZIA);
  const [erroPrestacao, setErroPrestacao] = useState<string | null>(null);

  const setCrianca = (idx: number, valor: string) =>
    setPrestacao(p => ({ ...p, criancas: p.criancas.map((c, i) => (i === idx ? valor : c)) }));
  const adicionarCrianca = () => setPrestacao(p => ({ ...p, criancas: [...p.criancas, ''] }));
  const removerCrianca = (idx: number) =>
    setPrestacao(p => ({ ...p, criancas: p.criancas.length <= 1 ? [''] : p.criancas.filter((_, i) => i !== idx) }));

  const setBusy = (id: string, value: boolean) =>
    setBusyIds(prev => ({ ...prev, [id]: value }));

  const updateAnalise = (id: string, patch: Partial<Analise>) => {
    const alvo = analises.find(a => a.id === id);
    if (!alvo) return false;
    if (patch.dataCompra !== undefined && !dentroDoPeriodo(patch.dataCompra, prestacao)) {
      return false;
    }
    setAnalises(prev => prev.map(a => (a.id === id ? { ...a, ...patch } : a)));
    return true;
  };

  const removeAnalise = (id: string) => {
    if (!window.confirm('Excluir este documento da análise atual?')) return;
    setAnalises(prev => prev.filter(a => a.id !== id));
  };

  const extrairComRetry = async (base64: string, mediaType: string) => {
    let tentativas = 0;
    while (tentativas < 3) {
      try {
        return await extrairItens(base64, mediaType);
      } catch (e: any) {
        if (e?.status === 429 || e?.message?.includes('429')) {
          tentativas++;
          await new Promise(r => setTimeout(r, 15000));
        } else throw e;
      }
    }
    throw new Error('Falha após 3 tentativas');
  };

  const reprocessar = async (id: string) => {
    const atual = analises.find(a => a.id === id);
    if (!atual) return;
    setErro(null);
    setBusy(id, true);
    try {
      const base64 = atual.imagem.split(',')[1] ?? atual.imagem;
      const mediaType = atual.imagem.match(/^data:([^;]+);/)?.[1] ?? 'image/jpeg';
      const dados = await extrairComRetry(base64, mediaType);
      if (!dentroDoPeriodo(dados.dataCompra, prestacao)) {
        setErro(dados.dataCompra
          ? `Documento recusado: data ${formatarDataBR(dados.dataCompra)} fora do período da prestação (${formatarDataBR(prestacao.dataInicio)} a ${formatarDataBR(prestacao.dataFim)}).`
          : `Documento recusado: data não identificada; a prestação exige data entre ${formatarDataBR(prestacao.dataInicio)} e ${formatarDataBR(prestacao.dataFim)}.`);
        return;
      }
      updateAnalise(id, {
        dataCompra: dados.dataCompra,
        local: dados.local,
        destinatario: dados.destinatario || null,
        itens: dados.itens,
        total: dados.itens.reduce((s, i) => s + i.valor, 0),
      });
    } catch (e: any) {
      setErro(e?.message || 'Erro ao reprocessar documento');
    } finally {
      setBusy(id, false);
    }
  };

  const girarDocumento = async (id: string, degrees: 90 | -90) => {
    const atual = analises.find(a => a.id === id);
    if (!atual) return;
    setErro(null);
    setBusy(id, true);
    try {
      const atualRotacao = rotacoes[id] ?? 0;
      const novaRotacao = (((atualRotacao + degrees) % 360) + 360) % 360 as ImageEditState['rotation'];
      const { dataUrl } = await applyImageEdit(atual.imagem, {
        rotation: degrees === 90 ? 90 : 270,
        crop: null,
      });
      setRotacoes(prev => ({ ...prev, [id]: novaRotacao }));
      updateAnalise(id, { imagem: dataUrl });
    } catch (e: any) {
      setErro(e?.message || 'Erro ao girar imagem');
    } finally {
      setBusy(id, false);
    }
  };

  const aplicarRecorteEReprocessar = async (id: string, edit: ImageEditState) => {
    const atual = analises.find(a => a.id === id);
    if (!atual) return;
    setErro(null);
    setBusy(id, true);
    try {
      const edited = await applyImageEdit(recorteOrigens[id] ?? atual.imagem, edit);
      const base64 = edited.dataUrl.split(',')[1] ?? edited.dataUrl;
      const dados = await extrairComRetry(base64, edited.mediaType);
      if (!dentroDoPeriodo(dados.dataCompra, prestacao)) {
        setErro(dados.dataCompra
          ? `Documento recusado: data ${formatarDataBR(dados.dataCompra)} fora do período da prestação (${formatarDataBR(prestacao.dataInicio)} a ${formatarDataBR(prestacao.dataFim)}).`
          : `Documento recusado: data não identificada; a prestação exige data entre ${formatarDataBR(prestacao.dataInicio)} e ${formatarDataBR(prestacao.dataFim)}.`);
        return;
      }
      setRotacoes(prev => ({ ...prev, [id]: edit.rotation }));
      updateAnalise(id, {
        imagem: edited.dataUrl,
        dataCompra: dados.dataCompra,
        local: dados.local,
        destinatario: dados.destinatario || null,
        itens: dados.itens,
        total: dados.itens.reduce((s, i) => s + i.valor, 0),
      });
    } catch (e: any) {
      setErro(e?.message || 'Erro ao aplicar recorte');
    } finally {
      setBusy(id, false);
      setRecortes(prev => ({ ...prev, [id]: '' }));
      setRecorteOrigens(prev => ({ ...prev, [id]: '' }));
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    setArquivos(prev => [...prev, ...Array.from(files)]);
  };

  const processar = async () => {
    if (arquivos.length === 0) return;
    if (!prestacaoValida(prestacao)) {
      setErroPrestacao(
        !periodoValido(prestacao)
          ? 'Preencha o período da prestação: data inicial e data final, com inicial ≤ final.'
          : 'Preencha o responsável e ao menos uma criança antes de processar.'
      );
      return;
    }
    setErroPrestacao(null);
    setErro(null);
    setLoading(true);
    try {
      const novasAnalises: Analise[] = [];
      const recursados: string[] = [];
      for (let i = 0; i < arquivos.length; i++) {
        if (i > 0) await new Promise(r => setTimeout(r, 15000));
        const file = arquivos[i];
        const base64 = await fileToBase64(file);
        const dados = await extrairComRetry(base64, mediaTypeOf(file));
        if (!dentroDoPeriodo(dados.dataCompra, prestacao)) {
          // Recusa só este documento; continua o lote e mantém os já aceitos.
          recursados.push(
            dados.dataCompra
              ? `${file.name}: data ${formatarDataBR(dados.dataCompra)} fora do período da prestação (${formatarDataBR(prestacao.dataInicio)} a ${formatarDataBR(prestacao.dataFim)}).`
              : `${file.name}: data não identificada; a prestação exige data entre ${formatarDataBR(prestacao.dataInicio)} e ${formatarDataBR(prestacao.dataFim)}.`
          );
          continue;
        }
        const total = dados.itens.reduce((s, i) => s + i.valor, 0);
        const analise: Analise = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          imagem: `data:${file.type || 'image/jpeg'};base64,${base64}`,
          imagemNome: file.name,
          itens: dados.itens,
          total,
          dataCompra: dados.dataCompra,
          local: dados.local,
          destinatario: dados.destinatario || null,
          criadoEm: new Date().toISOString(),
        };
        novasAnalises.push(analise);
      }
      if (recursados.length) {
        setErro(`${recursados.length} documento(s) recusado(s) por data fora do período:\n${recursados.join('\n')}`);
      }
      setAnalises(prev => [...prev, ...novasAnalises]);
      setArquivos([]);
      if (novasAnalises.length) setAba('dashboard');
    } catch (e: any) {
      setErro(e?.message || 'Erro ao analisar');
    } finally {
      setLoading(false);
    }
  };

  const baixar = async () => {
    const blob = await gerarZip(analises);
    baixarBlob(blob, `analises-${Date.now()}.zip`);
  };

  const btnExport = (bg: string, color = '#fff'): React.CSSProperties => ({
    padding: '10px 20px', background: bg, color, border: bg === '#fff' ? '1px solid #d1d5db' : 'none',
    borderRadius: 8, cursor: 'pointer', fontWeight: 600,
  });
  const abas: { id: Aba; label: string; badge?: number; disabled?: boolean }[] = [
    { id: 'importar', label: 'Importar' },
    { id: 'dashboard', label: 'Dashboard', badge: analises.length, disabled: analises.length === 0 },
    { id: 'documentos', label: 'Documentos', badge: analises.length, disabled: analises.length === 0 },
    { id: 'relatorios', label: 'Relatórios', disabled: analises.length === 0 },
  ];

  return (
    <div style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <h1 style={{ fontSize: 32, fontWeight: 700, color: '#111827', marginBottom: 8 }}>Analisador de Notas e Cupons Fiscais</h1>
        <p style={{ color: '#6b7280', marginBottom: 24 }}>Envie fotos de notas, cupons, PIX, extratos e NFe. A IA extrai os itens e classifica por categoria.</p>

        <nav style={{ display: 'flex', gap: 4, borderBottom: '2px solid #e5e7eb', marginBottom: 24, overflowX: 'auto' }}>
          {abas.map(t => (
            <button
              key={t.id}
              type="button"
              disabled={t.disabled}
              onClick={() => setAba(t.id)}
              style={{
                padding: '10px 18px', border: 'none', background: 'transparent',
                borderBottom: aba === t.id ? '3px solid #2563eb' : '3px solid transparent',
                marginBottom: -2, fontWeight: aba === t.id ? 700 : 500,
                color: aba === t.id ? '#2563eb' : t.disabled ? '#9ca3af' : '#374151',
                cursor: t.disabled ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap', fontSize: 14,
              }}
            >
              {t.label}{t.badge ? ` (${t.badge})` : ''}
            </button>
          ))}
        </nav>

        {aba === 'importar' && (
        <>
        <div style={cardStyle}>
          <h2 style={{ fontSize: 20, margin: '0 0 4px' }}>Responsável pela prestação de contas</h2>
          <p style={{ color: '#6b7280', fontSize: 14, marginBottom: 16 }}>Informe quem responde pela prestação, as crianças envolvidas e o período (de/até). Documentos com data fora do período são recusados. Esses dados entram na capa dos relatórios.</p>
          <div style={{ display: 'grid', gap: 16, maxWidth: 560 }}>
            <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600, color: '#374151' }}>
              Responsável pela prestação de contas
              <input
                value={prestacao.responsavel}
                onChange={e => setPrestacao(p => ({ ...p, responsavel: e.target.value }))}
                placeholder="Nome completo do responsável"
                style={{ padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, fontWeight: 400 }}
              />
            </label>

            <div style={{ display: 'grid', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>Nome das crianças</span>
              {prestacao.criancas.map((crianca, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={crianca}
                    onChange={e => setCrianca(idx, e.target.value)}
                    placeholder={idx === 0 ? 'Nome da criança' : `Nome da ${idx + 1}ª criança`}
                    style={{ flex: 1, padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14 }}
                  />
                  {prestacao.criancas.length > 1 && (
                    <button type="button" onClick={() => removerCrianca(idx)} title="Remover criança" style={{ padding: '10px 14px', border: '1px solid #fecaca', background: '#fff', color: '#dc2626', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>Remover</button>
                  )}
                </div>
              ))}
              <div>
                <button type="button" onClick={adicionarCrianca} style={{ padding: '8px 16px', border: '1px solid #d1d5db', background: '#fff', borderRadius: 8, cursor: 'pointer', fontWeight: 600, color: '#374151' }}>+ Adicionar mais</button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, maxWidth: 500 }}>
              <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600, color: '#374151' }}>
                De
                <input
                  type="date"
                  max={prestacao.dataFim || undefined}
                  value={prestacao.dataInicio}
                  onChange={e => setPrestacao(p => ({ ...p, dataInicio: e.target.value }))}
                  style={{ padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, fontWeight: 400 }}
                />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600, color: '#374151' }}>
                Até
                <input
                  type="date"
                  min={prestacao.dataInicio || undefined}
                  value={prestacao.dataFim}
                  onChange={e => setPrestacao(p => ({ ...p, dataFim: e.target.value }))}
                  style={{ padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, fontWeight: 400 }}
                />
              </label>
            </div>
            {periodoValido(prestacao) && analises.some(a => estaForaDoPeriodo(a.dataCompra, prestacao)) && (
              <p style={{ margin: 0, color: '#b45309', fontSize: 13 }}>
                Atenção: {analises.filter(a => estaForaDoPeriodo(a.dataCompra, prestacao)).length} documento(s) já importado(s) estão fora deste período e serão marcados na aba Documentos.
              </p>
            )}
          </div>
          {erroPrestacao && <p style={{ marginTop: 12, color: '#dc2626', fontSize: 14 }}>{erroPrestacao}</p>}
        </div>

        <div style={cardStyle}>
          <div style={{ border: '2px dashed #d1d5db', borderRadius: 12, padding: 32, textAlign: 'center', background: '#f9fafb' }}>
            <input type="file" accept="image/*,.heic,.heif" multiple onChange={e => handleFiles(e.target.files)} style={{ marginBottom: 8 }} />
            <p style={{ color: '#6b7280', fontSize: 14 }}>Selecione fotos (pode selecionar vários ou adicionar em etapas)</p>
            {arquivos.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <p style={{ color: '#374151', fontWeight: 500 }}>{arquivos.length} arquivo(s) selecionado(s)</p>
                <button onClick={processar} disabled={loading} style={{ marginTop: 8, padding: '10px 24px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>
                  Processar
                </button>
              </div>
            )}
          </div>
          {loading && <p style={{ marginTop: 12, color: '#2563eb', fontWeight: 500 }}>Analisando...</p>}
          {erro && <p style={{ marginTop: 12, color: '#dc2626', whiteSpace: 'pre-line' }}>{erro}</p>}
          {analises.length > 0 && (
            <p style={{ marginTop: 12, fontSize: 13, color: '#6b7280' }}>
              {analises.length} documento(s) já importado(s).{' '}
              <button type="button" onClick={() => setAba('dashboard')} style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Ver dashboard</button>
              {' · '}
              <button type="button" onClick={() => setAba('documentos')} style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Ver documentos</button>
            </p>
          )}
        </div>
        </>
        )}

        {aba === 'dashboard' && analises.length > 0 && <Dashboard analises={analises} />}

        {aba === 'relatorios' && analises.length > 0 && (
          <div style={cardStyle}>
            <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>Relatórios</h2>
            <p style={{ color: '#6b7280', fontSize: 14, marginBottom: 16 }}>Baixe os dados extraídos dos {analises.length} documento(s) importado(s).</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button onClick={baixar} style={btnExport('#059669')}>Baixar tudo (ZIP)</button>
              <button onClick={() => gerarPDFTotalizacao(analises)} style={btnExport('#7c3aed')}>PDF por grupo</button>
              <button onClick={() => gerarPDFDetalhado(analises, prestacao)} style={btnExport('#111827')}>PDF detalhado</button>
              <button onClick={() => baixarExcel(analises, prestacao)} style={btnExport('#15803d')}>Excel</button>
              <button onClick={() => baixarCSV(analises)} style={btnExport('#fff', '#111827')}>CSV</button>
            </div>
          </div>
        )}

        {aba === 'documentos' && analises.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
          {analises.map(a => (
            <AnaliseCard
              key={`${a.id}:${a.imagem.slice(0, 32)}`}
              analise={a}
              periodo={prestacao}
              onUpdate={updateAnalise}
              onRemove={removeAnalise}
              onReprocess={reprocessar}
              onRotate={girarDocumento}
              onRequestCrop={id => {
                const alvo = analises.find(x => x.id === id);
                if (alvo) setRecorteOrigens(prev => ({ ...prev, [id]: alvo.imagem }));
                setRecortes(prev => ({ ...prev, [id]: 'aberto' }));
              }}
              busy={Boolean(busyIds[a.id])}
            />
          ))}
        </div>
        )}

        {analises.some(a => recortes[a.id] === 'aberto') && (() => {
          const alvo = analises.find(a => recortes[a.id] === 'aberto');
          if (!alvo) return null;
          return (
            <CropperDialog
              imageSrc={recorteOrigens[alvo.id] ?? alvo.imagem}
              initial={{ rotation: rotacoes[alvo.id] ?? 0, crop: null }}
              onCancel={() => setRecortes(prev => ({ ...prev, [alvo.id]: '' }))}
              onConfirm={edit => {
                setRecortes(prev => ({ ...prev, [alvo.id]: 'processando' }));
                aplicarRecorteEReprocessar(alvo.id, edit);
              }}
            />
          );
        })()}
      </div>
    </div>
  );
}
