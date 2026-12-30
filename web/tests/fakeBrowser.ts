import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { containerOf } from '../src/fonts/sfnt';

/**
 * Just enough of a browser for the font manager: fonts have a width each, and a family counts as
 * present when it is "installed" or registered through the FontFace API.
 */
export const installed = new Set<string>();
const registered = new Set<FakeFace>();
export class FakeFace {
  status = 'unloaded';
  constructor(public family: string, private source: ArrayBuffer, public descriptors: { weight?: string; style?: string } = {}) {}
  async load(): Promise<this> {
    if (containerOf(this.source) === 'unknown') throw new Error('not a font');
    this.status = 'loaded';
    return this;
  }
}
const families = (font: string) => font.replace(/^.*?px /, '').split(',').map((f) => f.trim().replace(/"/g, ''));
const present = (font: string) => families(font).find((f) => installed.has(f) || [...registered].some((r) => r.family === f)) ?? families(font).at(-1)!;
const widthOf = (family: string) => 0.4 + ([...family].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997) * 0.3;

const context = () => ({
  font: '10px sans-serif', drawn: '',
  measureText(text: string) { return { width: [...text].length * Number(/([\d.]+)px/.exec(this.font)![1]) * widthOf(present(this.font)) }; },
  fillText() { this.drawn = present(this.font); },
  getImageData() {
    // A coloured block whose shade depends on the family that drew it. Plain "sans-serif" stands for the system emoji.
    const shade = Math.round(widthOf(this.drawn) * 200);
    const data = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < data.length; i += 4) data.set([255, shade, 0, 255], i);
    return { data };
  },
});

export function installFakeBrowser(): void {
  Object.assign(globalThis, {
    FontFace: FakeFace,
    document: {
      createElement: () => ({ width: 0, height: 0, getContext: context }),
      fonts: { add: (f: FakeFace) => registered.add(f), delete: (f: FakeFace) => registered.delete(f) },
    },
    location: { href: 'https://example.test/wishbox-studio/' },
  });
  // Node on a Mac would otherwise be taken for an Apple device.
  Object.defineProperty(globalThis, 'navigator', { value: { platform: 'Win32', userAgent: 'test' }, configurable: true });
}
export const resetFonts = (): void => { registered.clear(); installed.clear(); };
export const registeredFamilies = (): string[] => [...registered].map((f) => f.family);

const require = createRequire(import.meta.url);
/** Open-licensed font files for the tests: Inter, SIL OFL 1.1. */
export function inter(name: '400Regular' | '600SemiBold' | '700Bold'): ArrayBuffer {
  const file = readFileSync(require.resolve(`@expo-google-fonts/inter/${name}/Inter_${name}.ttf`));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}
export const asFile = (name: string, bytes: ArrayBuffer) => ({ name, arrayBuffer: async () => bytes });

/** Packs fonts into a .ttc collection. */
export function collection(fonts: ArrayBuffer[]): ArrayBuffer {
  const header = 12 + fonts.length * 4;
  const out = new Uint8Array(header + fonts.reduce((n, f) => n + ((f.byteLength + 3) & ~3), 0));
  const v = new DataView(out.buffer);
  out.set([...'ttcf'].map((c) => c.charCodeAt(0)));
  v.setUint32(4, 0x00010000);
  v.setUint32(8, fonts.length);
  let at = header;
  fonts.forEach((font, i) => {
    v.setUint32(12 + i * 4, at);
    out.set(new Uint8Array(font), at);
    // Table offsets in a collection count from the start of the file.
    for (let t = 0; t < v.getUint16(at + 4); t++) v.setUint32(at + 20 + t * 16, v.getUint32(at + 20 + t * 16) + at);
    at += (font.byteLength + 3) & ~3;
  });
  return out.buffer;
}

/* ------------------------------------------------------- recording canvas */

interface Recorded { width: number; height: number; log: string[]; getContext(): unknown }

/** The state each drawing command uses. Anything else, such as the font while drawing a picture, does not change the pixels. */
const ALWAYS = ['globalAlpha', 'globalCompositeOperation', 'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY'];
const LETTERS = ['font', 'fontKerning', 'letterSpacing', 'textAlign', 'textBaseline', 'textRendering'];
const LINES = ['strokeStyle', 'lineCap', 'lineJoin', 'lineWidth'];
const USES: Record<string, string[]> = {
  fill: ['fillStyle'], fillRect: ['fillStyle'], fillText: ['fillStyle', ...LETTERS], stroke: LINES, strokeRect: LINES, strokeText: [...LINES, ...LETTERS],
  drawImage: ['imageSmoothingEnabled', 'imageSmoothingQuality'],
};
/** What a new canvas starts with. */
const FRESH = {
  font: '10px sans-serif', fontKerning: 'auto', letterSpacing: '0px', textAlign: 'start', textBaseline: 'alphabetic', textRendering: 'auto',
  fillStyle: '#000000', strokeStyle: '#000000', lineCap: 'butt', lineJoin: 'miter', lineWidth: 1, globalAlpha: 1, globalCompositeOperation: 'source-over',
  shadowBlur: 0, shadowColor: 'rgba(0,0,0,0)', shadowOffsetX: 0, shadowOffsetY: 0, imageSmoothingEnabled: true, imageSmoothingQuality: 'low',
};

/**
 * A canvas that writes down every drawing command with the state in force at that moment (colors, font, shadow, …). Two
 * canvases with the same commands show the same pixels. A canvas drawn onto another one brings its own commands along.
 */
export function recordingCanvas(width = 0, height = 0): Recorded {
  const log: string[] = [];
  const canvas: Recorded = { width, height, log, getContext: () => ctx };
  const show = (v: unknown): string => {
    if (typeof v === 'number') return v.toFixed(4);
    if (v && typeof v === 'object') {
      if ('log' in v) return `canvas(${(v as Recorded).log.splice(0).join(';')})`;
      if ('stops' in v) return (v as { stops: string[] }).stops.join(',');
      if ('id' in v) return String((v as { id: unknown }).id);
    }
    return String(v);
  };
  const gradient = (at: number[]) => {
    const stops = [at.map(show).join(' ')];
    return { stops, addColorStop: (p: number, color: string) => { stops.push(`${show(p)} ${color}`); } };
  };
  let state: Record<string, unknown> = { ...FRESH };
  const past: Record<string, unknown>[] = [];
  const methods: Record<string, unknown> = {
    canvas,
    save: () => { past.push({ ...state }); log.push('save'); },
    restore: () => { state = past.pop() ?? state; log.push('restore'); },
    measureText(text: string) {
      const size = Number(/([\d.]+)px/.exec(state.font as string)![1]);
      const w = [...text].length * size * widthOf(present(state.font as string));
      return { width: w, actualBoundingBoxAscent: size * 0.74, actualBoundingBoxDescent: size * 0.22, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w };
    },
    createLinearGradient: (...at: number[]) => gradient(at),
    createRadialGradient: (...at: number[]) => gradient(at),
  };
  const ctx = new Proxy(methods, {
    has: () => true,
    get: (_, key: string) => methods[key] ?? state[key] ?? ((...args: unknown[]) => {
      const look = USES[key] ? ` {${[...USES[key], ...ALWAYS].map((k) => `${k}:${show(state[k])}`).join(' ')}}` : '';
      log.push(`${key}(${args.map(show).join(' ')})${look}`);
    }),
    set: (_, key: string, value) => { state[key] = value; return true; },
  });
  return canvas;
}
/** Every canvas the app creates from now on is a recording one. */
export function installRecordingCanvas(): void {
  Object.assign(globalThis, { document: { createElement: () => recordingCanvas() } });
}
