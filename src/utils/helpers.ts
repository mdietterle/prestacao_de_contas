export { normalizarCategoria } from './categorias';

import heic2any from 'heic2any';

async function getExifOrientation(file: File): Promise<number> {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => {
      const view = new DataView(reader.result as ArrayBuffer);
      if (view.getUint16(0, false) !== 0xffd8) return resolve(1);
      let offset = 2;
      while (offset < view.byteLength) {
        if (view.getUint16(offset + 2, false) <= 8) return resolve(1);
        const marker = view.getUint16(offset, false);
        if (marker === 0xffe1) {
          if (view.getUint32(offset + 4, false) !== 0x45786966) return resolve(1);
          const little = view.getUint16(offset + 10, false) === 0x4949;
          const tags = view.getUint16(offset + 18, little);
          for (let i = 0; i < tags; i++) {
            const tagOffset = offset + 20 + i * 12;
            if (view.getUint16(tagOffset, little) === 0x0112) {
              return resolve(view.getUint16(tagOffset + 8, little));
            }
          }
        } else if ((marker & 0xff00) !== 0xff00) break;
        offset += 2 + view.getUint16(offset + 2, false);
      }
      resolve(1);
    };
    reader.readAsArrayBuffer(file.slice(0, 65536));
  });
}

async function rotateImage(file: File, orientation: number): Promise<File> {
  if (orientation <= 1) return file;
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = URL.createObjectURL(file);
  });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  if (orientation >= 5 && orientation <= 8) {
    canvas.width = img.height;
    canvas.height = img.width;
  } else {
    canvas.width = img.width;
    canvas.height = img.height;
  }
  const transforms: Record<number, () => void> = {
    2: () => { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); },
    3: () => { ctx.translate(canvas.width, canvas.height); ctx.rotate(Math.PI); },
    4: () => { ctx.translate(0, canvas.height); ctx.scale(1, -1); },
    5: () => { ctx.rotate(0.5 * Math.PI); ctx.scale(1, -1); },
    6: () => { ctx.rotate(0.5 * Math.PI); ctx.translate(0, -canvas.width); },
    7: () => { ctx.rotate(0.5 * Math.PI); ctx.translate(canvas.height, -canvas.width); ctx.scale(-1, 1); },
    8: () => { ctx.rotate(-0.5 * Math.PI); ctx.translate(-canvas.height, 0); },
  };
  ctx.save();
  transforms[orientation]?.();
  ctx.drawImage(img, 0, 0);
  ctx.restore();
  URL.revokeObjectURL(img.src);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('toBlob failed')), 'image/jpeg', 0.9));
  return new File([blob], file.name, { type: 'image/jpeg' });
}

export async function fileToBase64(file: File): Promise<string> {
  let target = file;
  const lower = file.name.toLowerCase();
  if (file.type === 'image/heic' || file.type === 'image/heif' || lower.endsWith('.heic') || lower.endsWith('.heif')) {
    const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
    target = new File([Array.isArray(blob) ? blob[0] : blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
  }
  const orientation = await getExifOrientation(target);
  if (orientation > 1) {
    target = await rotateImage(target, orientation);
  }
  // Preprocessar: aumentar contraste e nitidez para cupons amassados
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = URL.createObjectURL(target);
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  // Aumentar contraste
  const factor = 1.3;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.min(255, Math.max(0, (data[i] - 128) * factor + 128));
    data[i + 1] = Math.min(255, Math.max(0, (data[i + 1] - 128) * factor + 128));
    data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - 128) * factor + 128));
  }
  ctx.putImageData(imageData, 0, 0);
  URL.revokeObjectURL(img.src);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('toBlob failed')), 'image/jpeg', 0.92));
  target = new File([blob], target.name, { type: 'image/jpeg' });

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result as string;
      const base64 = res.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(target);
  });
}

export function mediaTypeOf(file: File): string {
  const lower = file.name.toLowerCase();
  if (file.type === 'image/heic' || lower.endsWith('.heic') || lower.endsWith('.heif')) return 'image/jpeg';
  return file.type || 'image/jpeg';
}

export function formatMoney(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}