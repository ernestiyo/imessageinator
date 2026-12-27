/** Reads just enough of a font file to name it, find its weight, and pull one face out of a .ttc collection. */
export interface FaceInfo { index: number; name: string; style: string }
export interface FontInfo { name: string; weight: number; italic: boolean; variableWeight: [number, number] | null }
export type Container = 'sfnt' | 'ttc' | 'woff' | 'woff2' | 'unknown';

interface Table { tag: string; checksum: number; offset: number; length: number }

const tagAt = (v: DataView, o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
const view = (b: ArrayBuffer) => new DataView(b);

export function containerOf(bytes: ArrayBuffer): Container {
  if (bytes.byteLength < 12) return 'unknown';
  const v = view(bytes);
  const tag = tagAt(v, 0);
  if (tag === 'ttcf') return 'ttc';
  if (tag === 'wOFF') return 'woff';
  if (tag === 'wOF2') return 'woff2';
  return v.getUint32(0) === 0x00010000 || tag === 'OTTO' || tag === 'true' ? 'sfnt' : 'unknown';
}

function directory(v: DataView, start: number): Table[] {
  const count = v.getUint16(start + 4);
  return Array.from({ length: count }, (_, i) => {
    const o = start + 12 + i * 16;
    return { tag: tagAt(v, o), checksum: v.getUint32(o + 4), offset: v.getUint32(o + 8), length: v.getUint32(o + 12) };
  });
}

function faceOffsets(v: DataView): number[] {
  return Array.from({ length: v.getUint32(8) }, (_, i) => v.getUint32(12 + i * 4));
}

export function listFaces(bytes: ArrayBuffer): FaceInfo[] {
  if (containerOf(bytes) !== 'ttc') return [];
  const v = view(bytes);
  return faceOffsets(v).map((start, index) => {
    const name = directory(v, start).find((t) => t.tag === 'name');
    const names = name ? readNames(new Uint8Array(bytes, name.offset, name.length)) : new Map<number, string>();
    return {
      index,
      name: names.get(4) ?? names.get(16) ?? names.get(1) ?? `Face ${index + 1}`,
      style: names.get(17) ?? names.get(2) ?? '',
    };
  });
}

/** Copies one face of a collection into a font file of its own, with valid offsets and checksum. */
export function extractFace(bytes: ArrayBuffer, index: number): ArrayBuffer {
  const v = view(bytes);
  if (containerOf(bytes) !== 'ttc') throw new Error('This is not a .ttc collection.');
  const start = faceOffsets(v)[index];
  if (start === undefined) throw new Error('This collection has no such face.');
  const tables = directory(v, start);
  const headerSize = 12 + tables.length * 16;
  const total = tables.reduce((n, t) => n + ((t.length + 3) & ~3), headerSize);
  const out = new ArrayBuffer(total);
  const target = new Uint8Array(out);
  const w = new DataView(out);
  const source = new Uint8Array(bytes);

  const power = Math.floor(Math.log2(tables.length));
  w.setUint32(0, v.getUint32(start));
  w.setUint16(4, tables.length);
  w.setUint16(6, 2 ** power * 16);
  w.setUint16(8, power);
  w.setUint16(10, tables.length * 16 - 2 ** power * 16);
  let at = headerSize;
  let head = -1;
  tables.forEach((t, i) => {
    const o = 12 + i * 16;
    for (let c = 0; c < 4; c++) w.setUint8(o + c, t.tag.charCodeAt(c));
    w.setUint32(o + 4, t.checksum);
    w.setUint32(o + 8, at);
    w.setUint32(o + 12, t.length);
    target.set(source.subarray(t.offset, t.offset + t.length), at);
    if (t.tag === 'head') head = at;
    at += (t.length + 3) & ~3;
  });
  if (head >= 0) {
    w.setUint32(head + 8, 0);
    let sum = 0;
    for (let i = 0; i + 4 <= total; i += 4) sum = (sum + w.getUint32(i)) >>> 0;
    w.setUint32(head + 8, (0xb1b0afba - sum) >>> 0);
  }
  return out;
}

function readNames(table: Uint8Array): Map<number, string> {
  const v = new DataView(table.buffer, table.byteOffset, table.byteLength);
  const names = new Map<number, string>();
  const strings = v.getUint16(4);
  for (let i = 0; i < v.getUint16(2); i++) {
    const o = 6 + i * 12;
    const platform = v.getUint16(o);
    const language = v.getUint16(o + 4);
    const id = v.getUint16(o + 6);
    const raw = table.subarray(strings + v.getUint16(o + 10), strings + v.getUint16(o + 10) + v.getUint16(o + 8));
    const english = platform === 3 ? language === 0x409 : language === 0;
    if (names.has(id) && !english) continue;
    names.set(id, platform === 1 ? String.fromCharCode(...raw) : new TextDecoder('utf-16be').decode(raw));
  }
  return names;
}

async function woffTable(bytes: ArrayBuffer, tag: string): Promise<Uint8Array | null> {
  const v = view(bytes);
  for (let i = 0; i < v.getUint16(12); i++) {
    const o = 44 + i * 20;
    if (tagAt(v, o) !== tag) continue;
    const packed = new Uint8Array(bytes, v.getUint32(o + 4), v.getUint32(o + 8));
    if (v.getUint32(o + 8) === v.getUint32(o + 12)) return packed;
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return null;
}

/** Name, weight and weight axis. Null when the format hides them (.woff2 is compressed as a whole). */
export async function readInfo(bytes: ArrayBuffer): Promise<FontInfo | null> {
  const kind = containerOf(bytes);
  let table: (tag: string) => Promise<Uint8Array | null>;
  if (kind === 'sfnt') {
    const tables = directory(view(bytes), 0);
    table = async (tag) => {
      const t = tables.find((x) => x.tag === tag);
      return t ? new Uint8Array(bytes, t.offset, t.length) : null;
    };
  } else if (kind === 'woff') table = (tag) => woffTable(bytes, tag);
  else return null;

  const [name, os2, fvar] = await Promise.all([table('name'), table('OS/2'), table('fvar')]);
  const names = name ? readNames(name) : new Map<number, string>();
  let weight = 400;
  let italic = false;
  if (os2) {
    const v = new DataView(os2.buffer, os2.byteOffset, os2.byteLength);
    weight = v.getUint16(4) || 400;
    italic = (v.getUint16(62) & 1) === 1;
  }
  let variableWeight: FontInfo['variableWeight'] = null;
  if (fvar) {
    const v = new DataView(fvar.buffer, fvar.byteOffset, fvar.byteLength);
    const first = v.getUint16(4);
    const size = v.getUint16(10);
    for (let i = 0; i < v.getUint16(8); i++) {
      const o = first + i * size;
      if (tagAt(v, o) === 'wght') variableWeight = [Math.round(v.getInt32(o + 4) / 65536), Math.round(v.getInt32(o + 12) / 65536)];
    }
  }
  return { name: names.get(4) ?? names.get(1) ?? '', weight, italic, variableWeight };
}

/** Weight from a file name such as "SF-Pro-Text-Semibold.woff2", for formats that hide it. */
export function weightFromName(name: string): number {
  const n = name.toLowerCase().replace(/[\s_-]/g, '');
  const table: [string, number][] = [
    ['ultralight', 200], ['extralight', 200], ['thin', 100], ['semibold', 600], ['demibold', 600], ['extrabold', 800],
    ['heavy', 800], ['black', 900], ['light', 300], ['medium', 500], ['bold', 700],
  ];
  return table.find(([word]) => n.includes(word))?.[1] ?? 400;
}
