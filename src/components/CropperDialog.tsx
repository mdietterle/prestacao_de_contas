import { useRef, useState } from 'react';
import type { ImageEditState } from '../utils/imageEdit';

interface Props {
  imageSrc: string;
  initial: ImageEditState;
  onCancel: () => void;
  onConfirm: (edit: ImageEditState) => void;
}

export default function CropperDialog({ imageSrc, initial, onCancel, onConfirm }: Props) {
  const [rotation, setRotation] = useState<ImageEditState['rotation']>(initial.rotation);
  const [crop, setCrop] = useState(initial.crop);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const point = (e: React.PointerEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onDown = (e: React.PointerEvent) => {
    const p = point(e);
    setStart(p);
    setCrop({ x: p.x, y: p.y, width: 0, height: 0 });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start) return;
    const p = point(e);
    setCrop({
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      width: Math.abs(p.x - start.x),
      height: Math.abs(p.y - start.y),
    });
  };
  const onUp = () => {
    setStart(null);
    if (crop && (crop.width < 0.02 || crop.height < 0.02)) setCrop(null);
  };

  const btn: React.CSSProperties = { padding: '7px 12px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff', cursor: 'pointer', fontWeight: 600, fontSize: 13 };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(17,24,39,0.55)', display: 'grid', placeItems: 'center', zIndex: 50, padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 14, padding: 20, width: '100%', maxWidth: 760, maxHeight: '92vh', overflow: 'auto' }}>
        <h2 style={{ margin: '0 0 6px' }}>Girar e cortar imagem</h2>
        <p style={{ margin: '0 0 12px', color: '#6b7280', fontSize: 13 }}>Arraste sobre a imagem para selecionar a área. Use Limpar para remover o recorte.</p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {([0, 90, 180, 270] as const).map(r => (
            <button key={r} type="button" onClick={() => setRotation(r)} style={{ ...btn, background: rotation === r ? '#2563eb' : '#fff', color: rotation === r ? '#fff' : '#111827' }}>{r}°</button>
          ))}
          <button type="button" onClick={() => setCrop(null)} style={btn}>Limpar recorte</button>
        </div>

        <div ref={wrapRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', background: '#f3f4f6', touchAction: 'none', cursor: 'crosshair' }}>
          <img src={imageSrc} alt="Pré-visualização para recorte" style={{ width: '100%', display: 'block', transform: `rotate(${rotation}deg)` }} />
          {crop && crop.width > 0 && (
            <div style={{ position: 'absolute', left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%`, border: '2px solid #2563eb', background: 'rgba(37,99,235,0.18)', boxSizing: 'border-box' }} />
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" onClick={onCancel} style={btn}>Cancelar</button>
          <button type="button" onClick={() => onConfirm({ rotation, crop })} style={{ ...btn, background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}>Aplicar e reprocessar</button>
        </div>
      </div>
    </div>
  );
}
