import { dataUrlToBlob } from '../engine/images';
import { findQrBox } from '../engine/qr-box';
import { dbAll, dbDelete, dbPut } from './db';
import { normalizeProject, uid } from './defaults';
import type { Asset, Box, Project } from './types';

const KEY = 'imessageinator.project';
export const LARGE_FILE = 20 * 1024 * 1024;

/** Drops photos that nothing uses any more. */
export function pruneAssets(project: Project): Project {
  const used = new Set([
    project.phone.background, project.group.avatar, ...project.participants.map((p) => p.avatar), ...project.messages.map((m) => m.photo),
  ]);
  return { ...project, assets: Object.fromEntries(Object.entries(project.assets).filter(([id]) => used.has(id))) };
}

const codeIn = (ctx: CanvasRenderingContext2D): Box | null => {
  const { width, height } = ctx.canvas;
  return findQrBox(ctx.getImageData(0, 0, width, height).data, width, height);
};

/** Looks for the QR code in message pictures from projects saved before this was done on upload. */
async function withCodes(project: Project): Promise<Project> {
  const assets = { ...project.assets };
  await Promise.all(project.messages.map(async ({ photo }) => {
    const asset = photo ? assets[photo] : undefined;
    if (!asset || asset.code !== undefined) return;
    try {
      const bitmap = await createImageBitmap(dataUrlToBlob(asset.dataUrl));
      assets[asset.id] = { ...asset, code: codeIn(draw(bitmap, bitmap.width, bitmap.height)) };
      bitmap.close();
    } catch { /* A picture that does not open shows a placeholder, and the project still opens. */ }
  }));
  return { ...project, assets };
}

const saved = new Set<string>();

/** The project goes to localStorage and its photos to IndexedDB, because localStorage only holds about 5 MB. */
export async function autosave(project: Project): Promise<void> {
  const clean = pruneAssets(project);
  for (const asset of Object.values(clean.assets)) {
    if (!saved.has(asset.id)) { await dbPut('assets', asset); saved.add(asset.id); }
  }
  const light = { ...clean, assets: Object.fromEntries(Object.entries(clean.assets).map(([id, a]) => [id, { ...a, dataUrl: '' }])) };
  localStorage.setItem(KEY, JSON.stringify(light));
  for (const id of [...saved]) if (!clean.assets[id]) { await dbDelete('assets', id); saved.delete(id); }
}

export async function loadAutosave(): Promise<Project | null> {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const project = normalizeProject(JSON.parse(raw));
    const stored = await dbAll<Asset>('assets').catch(() => []);
    stored.forEach((a) => saved.add(a.id));
    const byId = new Map(stored.map((a) => [a.id, a]));
    const assets = Object.fromEntries(Object.keys(project.assets).flatMap((id) => { const a = byId.get(id); return a ? [[id, a]] : []; }));
    return await withCodes({ ...project, assets });
  } catch {
    return null;
  }
}

/** A single JSON file with the photos inside. Fonts are never part of it. */
export function projectToFile(project: Project): Blob {
  return new Blob([JSON.stringify(pruneAssets(project), null, 1)], { type: 'application/json' });
}
export async function projectFromFile(file: Blob): Promise<Project> {
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('This file is not valid JSON.'); }
  return withCodes(normalizeProject(data));
}

const readAsDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(new Error('The file could not be read.'));
  reader.readAsDataURL(blob);
});

function draw(image: ImageBitmap, w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, w, h);
  return ctx;
}

/** Reads a photo, scaled down so that no side is longer than `max` pixels. PNG stays PNG, which keeps QR codes sharp. */
export async function photoToAsset(file: File, max = 2000): Promise<Asset> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch {
    throw new Error(`${file.name} could not be opened. Use a JPEG, PNG or WebP photo.`);
  }
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));
  const ctx = draw(bitmap, w, h);
  bitmap.close();
  const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) => { ctx.canvas.toBlob(resolve, mime, 0.9); });
  if (!blob) throw new Error('The photo could not be converted.');
  return { id: uid('a'), name: file.name, mime, dataUrl: await readAsDataUrl(blob), w, h, code: codeIn(ctx) };
}
