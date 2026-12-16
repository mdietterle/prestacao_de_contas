export interface ImageEditState {
  rotation: 0 | 90 | 180 | 270;
  crop: { x: number; y: number; width: number; height: number } | null; // frações 0..1
}

export const ROTATION_LABEL: Record<number, string> = {
  0: '0°',
  90: '90° sentido horário',
  180: '180°',
  270: '270° sentido horário',
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function applyImageEdit(
  dataUrl: string,
  edit: ImageEditState,
): Promise<{ dataUrl: string; mediaType: string }> {
  if (edit.rotation === 0 && !edit.crop) return { dataUrl, mediaType: 'image/jpeg' };
  const img = await loadImage(dataUrl);

  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (edit.crop) {
    const c = edit.crop;
    sx = Math.round(c.x * img.naturalWidth);
    sy = Math.round(c.y * img.naturalHeight);
    sw = Math.max(1, Math.round(c.width * img.naturalWidth));
    sh = Math.max(1, Math.round(c.height * img.naturalHeight));
  }

  const isSideways = edit.rotation === 90 || edit.rotation === 270;
  const canvas = document.createElement('canvas');
  canvas.width = isSideways ? sh : sw;
  canvas.height = isSideways ? sw : sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Falha ao preparar imagem para edição');

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((edit.rotation * Math.PI) / 180);
  ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Falha ao exportar imagem'))), 'image/jpeg', 0.92),
  );
  const editedDataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
  return { dataUrl: editedDataUrl, mediaType: 'image/jpeg' };
}

/** Gira uma data URL em incrementos de 90° (sem recorte), para uso direto. */
export async function rotateDataUrl(dataUrl: string, rotation: ImageEditState['rotation']): Promise<string> {
  const { dataUrl: out } = await applyImageEdit(dataUrl, { rotation, crop: null });
  return out;
}
