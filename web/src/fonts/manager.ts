import { FONT_SLOTS, SLOT_IDS, type FileSource, type FontSource, type SlotId } from '../fonts.config';
import type { TrackingMode } from '../engine/ios-metrics';
import type { FontFace2D, FontSet } from '../engine/text';
import { dbAll, dbDelete, dbPut } from '../model/db';
import { hasSystemEmoji, isApplePlatform, isInstalled, measure, quote, sampleEmoji, samePixels, tracksItself } from './detect';
import { containerOf, extractFace, listFaces, readInfo, weightFromName, type FaceInfo } from './sfnt';

/** A font file as it is stored in IndexedDB. Only ever on this device. */
export interface StoredFont {
  id: string;
  slot: SlotId;
  fileName: string;
  faceName: string;
  /** CSS weight descriptor: '400', or '100 900' for a variable font. */
  weight: string;
  style: 'normal' | 'italic';
  bytes: ArrayBuffer;
}
export interface SlotStatus {
  slot: SlotId;
  source: 'loaded' | 'system' | 'file' | 'fallback';
  /** Shown in Fonts settings, such as "SF Pro Text" or a file name. */
  label: string;
  ok: boolean;
  files: { id: string; fileName: string; faceName: string; weight: string }[];
  note: string;
}
/** What the export worker needs to draw with the same fonts. */
export interface WorkerFont { family: string; bytes: ArrayBuffer; weight: string; style: string }

export type AddResult = { ok: true; note: string } | { ok: false; error: string } | { ok: false; faces: FaceInfo[] };

const isVariable = (weight: string) => weight.includes(' ');
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class FontManager {
  status: Record<SlotId, SlotStatus>;
  fonts: FontSet;
  /** 0 to 1 while a font file from the site is loading. */
  progress: number | null = null;
  /** False until the first check is done. */
  ready = false;
  private stored: StoredFont[] = [];
  private readonly faces = new Map<string, FontFace>();
  private readonly families = new Map<SlotId, string>();
  private readonly fileSources = new Map<string, WorkerFont>();
  private serial = 0;
  private readonly listeners = new Set<() => void>();

  constructor() {
    const blank = (slot: SlotId): SlotStatus => ({ slot, source: 'fallback', label: 'Checking…', ok: false, files: [], note: '' });
    this.status = { text: blank('text'), display: blank('display'), emoji: blank('emoji') };
    this.fonts = { text: { family: 'sans-serif', tracking: 'none' }, display: { family: 'sans-serif', tracking: 'none' }, emoji: { family: 'sans-serif', tracking: 'none' } };
  }

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  private version = 0;
  /** Changes with every update, for React. */
  snapshot = (): number => this.version;
  private emit(): void { this.version += 1; this.listeners.forEach((fn) => fn()); }

  get missing(): SlotStatus[] { return SLOT_IDS.map((s) => this.status[s]).filter((s) => !s.ok); }

  async init(): Promise<void> {
    try { this.stored = await dbAll<StoredFont>('fonts'); } catch { this.stored = []; }
    for (const slot of SLOT_IDS) await this.register(slot);
    this.resolve();
    await this.loadFileSources();
    this.ready = true;
    this.resolve();
  }

  /** Adds a file from the device to a slot. Returns the faces to choose from when a collection has several. */
  async addFile(slot: SlotId, file: { name: string; arrayBuffer(): Promise<ArrayBuffer> }, face?: number): Promise<AddResult> {
    try {
      let bytes = await file.arrayBuffer();
      const kind = containerOf(bytes);
      if (kind === 'unknown') return { ok: false, error: `${file.name} is not a font file this app can read. Use .otf, .ttf, .ttc, .woff or .woff2.` };
      let faceName = '';
      if (kind === 'ttc') {
        const faces = listFaces(bytes);
        if (face === undefined && faces.length > 1) return { ok: false, faces };
        faceName = faces[face ?? 0]?.name ?? '';
        bytes = extractFace(bytes, face ?? 0);
      }
      const info = await readInfo(bytes);
      const font: StoredFont = {
        id: `${slot}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        slot, fileName: file.name, faceName: faceName || info?.name || '',
        weight: info?.variableWeight ? info.variableWeight.join(' ') : String(info?.weight ?? weightFromName(file.name)),
        style: info?.italic ? 'italic' : 'normal', bytes,
      };
      if (!info && slot !== 'emoji' && (await variesByWeight(bytes))) font.weight = '100 900';

      if (slot === 'emoji') {
        const problem = await emojiProblem(bytes);
        if (problem) return { ok: false, error: problem };
      } else await new FontFace('imsg-try', bytes.slice(0)).load();

      // A new file replaces one of the same weight. An emoji slot and a variable font hold a single file.
      const replaced = this.stored.filter((f) => f.slot === slot
        && (slot === 'emoji' || isVariable(font.weight) || isVariable(f.weight) || f.weight === font.weight));
      await dbPut('fonts', font);
      for (const old of replaced) await dbDelete('fonts', old.id);
      this.stored = [...this.stored.filter((f) => !replaced.includes(f)), font];
      await this.register(slot);
      this.resolve();
      return { ok: true, note: isVariable(font.weight) && slot === 'text' ? 'This variable font covers every weight.' : '' };
    } catch (e) {
      return { ok: false, error: `${file.name} could not be loaded: ${messageOf(e)}` };
    }
  }

  async removeFiles(slot: SlotId): Promise<void> {
    for (const f of this.stored.filter((x) => x.slot === slot)) await dbDelete('fonts', f.id);
    this.stored = this.stored.filter((f) => f.slot !== slot);
    await this.register(slot);
    this.resolve();
  }

  /** Font bytes the worker must register. Installed fonts need none. */
  workerFonts(): WorkerFont[] {
    const used = `${this.fonts.text.family}|${this.fonts.display.family}|${this.fonts.emoji.family}`;
    const loaded = this.stored.map((f) => ({ family: this.families.get(f.slot)!, bytes: f.bytes, weight: f.weight, style: f.style }));
    return [...loaded, ...this.fileSources.values()].filter((f) => used.includes(f.family));
  }

  private async register(slot: SlotId): Promise<void> {
    for (const [key, face] of this.faces) if (key.startsWith(`${slot}:`)) { document.fonts.delete(face); this.faces.delete(key); }
    this.families.delete(slot);
    const files = this.stored.filter((f) => f.slot === slot);
    if (!files.length) return;
    // A fresh family name each time, so no browser cache can serve the previous file.
    const family = `imsg-${slot}-${++this.serial}`;
    for (const f of files) {
      try {
        const face = new FontFace(family, f.bytes.slice(0), { weight: f.weight, style: f.style });
        await face.load();
        document.fonts.add(face);
        this.faces.set(`${slot}:${f.id}`, face);
        this.families.set(slot, family);
      } catch (e) { console.warn(`Skipping stored font ${f.fileName}`, e); }
    }
  }

  private async loadFileSources(): Promise<void> {
    const list = SLOT_IDS.flatMap((slot) => FONT_SLOTS[slot].sources.filter((s) => s.type === 'file').map((s) => ({ slot, s })));
    for (const { slot, s } of list) {
      const key = sourceKey(s);
      if (this.fileSources.has(key)) continue;
      try {
        const bytes = await fetchFont(s.url, (p) => { this.progress = p; this.emit(); });
        if (slot === 'emoji') {
          const problem = await emojiProblem(bytes);
          if (problem) { console.warn(problem); continue; }
        }
        const face = new FontFace(s.family, bytes.slice(0), { weight: s.weight, style: s.style });
        await face.load();
        document.fonts.add(face);
        this.fileSources.set(key, { family: s.family, bytes, weight: s.weight, style: s.style });
      } catch (e) { console.warn(`Font file ${s.url} could not be loaded: ${messageOf(e)}`); }
    }
    this.progress = null;
  }

  private available(slot: SlotId, source: FontSource): boolean {
    if (source.type === 'file') return this.fileSources.has(sourceKey(source));
    if (source.appleOnly && !isApplePlatform()) return false;
    return slot === 'emoji' && source.family !== 'sans-serif' ? hasSystemEmoji(source.family) : isInstalled(source.family);
  }

  private resolve(): void {
    for (const slot of SLOT_IDS) {
      const config = FONT_SLOTS[slot];
      const files = this.stored.filter((f) => f.slot === slot).map(({ id, fileName, faceName, weight }) => ({ id, fileName, faceName, weight }));
      const tail = config.fallback.map((s) => quote(s.family)).join(', ');
      const choose = (face: FontFace2D, status: Omit<SlotStatus, 'slot' | 'files'>) => {
        this.fonts = { ...this.fonts, [slot]: face };
        this.status = { ...this.status, [slot]: { slot, files, ...status } };
      };

      const own = this.families.get(slot);
      const textFile = slot === 'display' ? this.stored.find((f) => f.slot === 'text' && isVariable(f.weight)) : undefined;
      if (own) {
        const variable = files.some((f) => isVariable(f.weight));
        const sf = files.some((f) => /sf[\s_-]*pro|san\s*francisco/i.test(`${f.fileName} ${f.faceName}`));
        const cut = files.some((f) => /display/i.test(`${f.fileName} ${f.faceName}`));
        const tracking: TrackingMode = slot === 'emoji' || !sf ? 'none' : cut && !variable ? 'display' : 'hig';
        choose({ family: `${quote(own)}, ${tail}`, tracking }, {
          source: 'loaded', ok: true, label: files.map((f) => f.fileName).join(', '),
          note: slot === 'emoji' ? '' : variable
            ? 'Variable font. The separate SF Pro Text and SF Pro Display files match an iPhone more closely.'
            : missingWeights(files.map((f) => Number(f.weight))),
        });
        continue;
      }
      if (textFile && this.families.has('text')) {
        const { family, tracking } = this.fonts.text;
        choose({ family, tracking }, { source: 'loaded', ok: true, label: `${textFile.fileName} (from Text)`, note: 'Load SF Pro Display here for the closest match.' });
        continue;
      }
      const source = config.sources.find((s) => this.available(slot, s));
      if (source) {
        choose({ family: `${quote(source.family)}, ${tail}`, tracking: trackingOfSource(slot, source) }, {
          source: source.type, ok: true, label: source.family.startsWith('-apple') || source.family === 'system-ui' ? 'Apple system font' : source.family, note: '',
        });
        continue;
      }
      const spare = config.fallback.find((s) => this.available(slot, s)) ?? config.fallback[config.fallback.length - 1]!;
      choose({ family: `${quote(spare.family)}, ${tail}`, tracking: trackingOfSource(slot, spare) }, {
        source: 'fallback', ok: false, label: spare.family !== 'sans-serif' ? spare.family : slot === 'emoji' ? 'this device’s own emoji' : 'the browser’s default font', note: `${config.expected} is not on this device.`,
      });
    }
    this.emit();
  }
}

const sourceKey = (s: FileSource) => `${s.family}|${s.url}|${s.weight}|${s.style}`;

function trackingOfSource(slot: SlotId, source: FontSource): TrackingMode {
  if (slot === 'emoji') return 'none';
  const wanted = source.tracking ?? 'none';
  if (source.type === 'system' && (source.family === '-apple-system' || source.family === 'system-ui') && tracksItself(source.family)) return 'none';
  return wanted;
}

function missingWeights(weights: number[]): string {
  const lacks = [400, 600].filter((w) => !weights.some((x) => Math.abs(x - w) < 100));
  if (!lacks.length) return '';
  return `Add ${lacks.map((w) => (w === 400 ? 'Regular' : 'Semibold')).join(' and ')} for exact weights.`;
}

/** For .woff2, whose tables are hidden: does the same text change width with the weight? */
async function variesByWeight(bytes: ArrayBuffer): Promise<boolean> {
  const face = new FontFace('imsg-axis', bytes.slice(0), { weight: '100 900' });
  await face.load();
  document.fonts.add(face);
  const varies = Math.abs(measure('400 72px "imsg-axis"', 'Hamburgefonstiv') - measure('800 72px "imsg-axis"', 'Hamburgefonstiv')) > 0.5;
  document.fonts.delete(face);
  return varies;
}

/** Draws an emoji with the font. Browsers differ in the colour formats they support, so this is the only sure test. */
async function emojiProblem(bytes: ArrayBuffer): Promise<string | null> {
  const family = `imsg-emoji-${Math.random().toString(36).slice(2, 8)}`;
  const cannot = 'This browser cannot draw the emoji in this file, so the system emoji stay in use. The README lists the formats each browser supports.';
  let face: FontFace;
  try { face = await new FontFace(family, bytes.slice(0)).load(); } catch { return cannot; }
  document.fonts.add(face);
  const loaded = sampleEmoji(`"${family}", sans-serif`);
  const system = sampleEmoji('sans-serif');
  document.fonts.delete(face);
  if (loaded.blank || !loaded.colorful) return cannot;
  if (samePixels(loaded.pixels, system.pixels) && !isApplePlatform()) return cannot;
  return null;
}

/** Downloads a font of this site once, then keeps it in the Cache API. */
export async function fetchFont(url: string, onProgress: (p: number) => void): Promise<ArrayBuffer> {
  const address = new URL(`${import.meta.env.BASE_URL}${url}`, location.href).href;
  const cache = 'caches' in globalThis ? await caches.open('imessageinator-fonts').catch(() => null) : null;
  const hit = await cache?.match(address);
  if (hit) return hit.arrayBuffer();
  // The only requests the app makes: font files of its own site, named in fonts.config.ts.
  // eslint-disable-next-line no-restricted-globals
  const response = await fetch(address);
  if (!response.ok || !response.body) throw new Error(`the server answered ${response.status}`);
  const total = Number(response.headers.get('content-length')) || 0;
  const reader = response.body.getReader();
  const parts: BlobPart[] = [];
  let received = 0;
  onProgress(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    if (total) onProgress(Math.min(1, received / total));
  }
  const bytes = await new Blob(parts).arrayBuffer();
  await cache?.put(address, new Response(bytes.slice(0))).catch(() => undefined);
  return bytes;
}
