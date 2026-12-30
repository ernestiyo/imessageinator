import QRCode from 'qrcode';
import type { Asset, Project } from '../model/types';
import { createSurface, type AnyCanvas, type Picture } from './render/primitives';
import type { Loaded } from './render/env';

/** Bytes of a data URL, without a network-style fetch. */
export function dataUrlToBlob(url: string): Blob {
  const comma = url.indexOf(',');
  const head = url.slice(5, comma);
  const mime = head.split(';')[0] || 'application/octet-stream';
  const body = url.slice(comma + 1);
  if (!/;base64/i.test(head)) return new Blob([decodeURIComponent(body)], { type: mime });
  const raw = atob(body);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function lumaOf(image: Picture): number {
  const { ctx } = createSurface(16, 16);
  ctx.drawImage(image, 0, 0, 16, 16);
  const { data } = ctx.getImageData(0, 0, 16, 16);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
  return sum / (data.length / 4) / 255;
}

export async function decodeAsset(asset: Asset): Promise<Loaded> {
  const image = await createImageBitmap(dataUrlToBlob(asset.dataUrl));
  return { image, luma: lumaOf(image) };
}

/** Quiet zone around generated codes, in modules, as the QR standard asks. */
export const QR_MARGIN = 4;

/** Black on white QR code with a quiet zone, 1024 px or a little more so every module is a whole number of pixels. */
export function drawQr(link: string): AnyCanvas {
  const code = QRCode.create(link, { errorCorrectionLevel: 'M' });
  const n = code.modules.size;
  const total = n + QR_MARGIN * 2;
  const px = Math.ceil(1024 / total);
  const { canvas, ctx } = createSurface(total * px, total * px);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (code.modules.get(y, x)) ctx.fillRect((x + QR_MARGIN) * px, (y + QR_MARGIN) * px, px, px);
  }
  return canvas;
}

/** Keeps decoded pictures in step with a project. Unchanged pictures are reused. */
export class ImageStore {
  readonly images = new Map<string, Loaded>();
  private readonly sources = new Map<string, string>();

  /** Loads what is missing and drops what is gone. Returns true when something changed. */
  async sync(project: Pick<Project, 'assets' | 'messages'>): Promise<boolean> {
    const wanted = new Map<string, { source: string; load: () => Promise<Loaded> }>();
    for (const asset of Object.values(project.assets)) {
      if (asset.mime.startsWith('image/')) wanted.set(asset.id, { source: asset.dataUrl, load: () => decodeAsset(asset) });
    }
    for (const m of project.messages) {
      const link = m.qrLink.trim();
      if (m.kind === 'qr' && m.qrSource === 'generated' && link) {
        wanted.set(`qr:${m.id}`, { source: link, load: async () => ({ image: drawQr(link), luma: 1 }) });
      }
    }
    let changed = false;
    for (const key of [...this.images.keys()]) {
      if (!wanted.has(key)) { this.images.delete(key); this.sources.delete(key); changed = true; }
    }
    await Promise.all([...wanted].map(async ([key, { source, load }]) => {
      if (this.sources.get(key) === source) return;
      this.sources.set(key, source);
      try {
        const loaded = await load();
        if (this.sources.get(key) === source) this.images.set(key, loaded);
      } catch {
        this.images.delete(key);
      }
      changed = true;
    }));
    return changed;
  }
}
