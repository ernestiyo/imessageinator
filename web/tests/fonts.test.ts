import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FONT_SLOTS, SLOT_IDS, type FontSource } from '../src/fonts.config';
import { FontManager, type StoredFont } from '../src/fonts/manager';
import { containerOf, extractFace, listFaces, readInfo, weightFromName } from '../src/fonts/sfnt';
import { dbAll, dbDelete } from '../src/model/db';
import { blankProject } from '../src/model/defaults';
import { projectToFile } from '../src/model/storage';
import { asFile, collection, installFakeBrowser, installed, inter, registeredFamilies, resetFonts } from './fakeBrowser';

installFakeBrowser();
const start = async () => { const m = new FontManager(); await m.init(); return m; };
const shipped = Object.values(FONT_SLOTS).flatMap((s) => [...s.sources, ...s.fallback]);
/** The tests start from system fonts, so adding a font to fonts.config.ts only fails the one test that is about that. */
const system = SLOT_IDS.map((slot) => [slot, FONT_SLOTS[slot].sources.filter((s) => s.type === 'system')] as const);

beforeEach(async () => {
  resetFonts();
  for (const [slot, sources] of system) FONT_SLOTS[slot].sources = [...sources];
  for (const f of await dbAll<StoredFont>('fonts')) await dbDelete('fonts', f.id);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('font files', () => {
  it('are recognised by content, not by name', async () => {
    expect(containerOf(inter('400Regular'))).toBe('sfnt');
    expect(containerOf(new TextEncoder().encode('this is no font at all').buffer as ArrayBuffer)).toBe('unknown');
    expect(await readInfo(inter('600SemiBold'))).toMatchObject({ name: 'Inter SemiBold', weight: 600, italic: false, variableWeight: null });
  });
  it('come out of a .ttc collection as working fonts', async () => {
    const ttc = collection([inter('400Regular'), inter('700Bold')]);
    expect(listFaces(ttc).map((f) => f.name)).toEqual(['Inter Regular', 'Inter Bold']);
    const bold = extractFace(ttc, 1);
    expect(await readInfo(bold)).toMatchObject({ name: 'Inter Bold', weight: 700 });
    // The checksum of a whole font file is a fixed number.
    const v = new DataView(bold);
    let sum = 0;
    for (let i = 0; i < bold.byteLength; i += 4) sum = (sum + v.getUint32(i)) >>> 0;
    expect(sum).toBe(0xb1b0afba);
  });
  it('have a weight in their name when the format hides it', () => {
    expect(['SF-Pro-Text-Semibold.woff2', 'SF Pro Text Bold.woff2', 'SF-Pro-Text-Regular.woff2'].map(weightFromName)).toEqual([600, 700, 400]);
  });
});

describe('font slots', () => {
  it('report what is missing and fall back', async () => {
    installed.add('Segoe UI');
    const m = await start();
    expect(m.missing.map((s) => s.slot)).toEqual(['text', 'display', 'emoji']);
    expect(m.status.text).toMatchObject({ source: 'fallback', label: 'Segoe UI', ok: false });
  });
  it('prefer a loaded file over an installed font, and return to it after removal', async () => {
    installed.add('SF Pro Text');
    const m = await start();
    expect(m.status.text).toMatchObject({ source: 'system', label: 'SF Pro Text', ok: true });
    expect(await m.addFile('text', asFile('Inter_400Regular.ttf', inter('400Regular')))).toMatchObject({ ok: true });
    expect(m.status.text).toMatchObject({ source: 'loaded', label: 'Inter_400Regular.ttf', ok: true });
    expect(m.fonts.text.family.startsWith(`"${registeredFamilies()[0]}"`)).toBe(true);
    await m.removeFiles('text');
    expect(m.status.text).toMatchObject({ source: 'system', label: 'SF Pro Text' });
    expect(registeredFamilies()).toEqual([]);
    expect(await dbAll('fonts')).toEqual([]);
  });
  it('remember loaded files after a reload', async () => {
    const first = await start();
    await first.addFile('text', asFile('Inter_400Regular.ttf', inter('400Regular')));
    await first.addFile('text', asFile('Inter_600SemiBold.ttf', inter('600SemiBold')));
    resetFonts();
    const second = await start();
    expect(second.status.text.files.map((f) => f.weight).sort()).toEqual(['400', '600']);
    expect(second.workerFonts()).toHaveLength(2);
    expect(second.status.display.ok).toBe(false);
  });
  it('hold one file per weight', async () => {
    const m = await start();
    await m.addFile('display', asFile('one.ttf', inter('400Regular')));
    await m.addFile('display', asFile('two.ttf', inter('400Regular')));
    expect(m.status.display.files.map((f) => f.fileName)).toEqual(['two.ttf']);
    expect(await dbAll('fonts')).toHaveLength(1);
  });
  it('ask which font to take from a collection', async () => {
    const m = await start();
    const file = asFile('Inter.ttc', collection([inter('400Regular'), inter('700Bold')]));
    const asked = await m.addFile('text', file);
    expect(asked).toMatchObject({ ok: false, faces: [{ index: 0, name: 'Inter Regular' }, { index: 1, name: 'Inter Bold' }] });
    expect(m.status.text.files).toEqual([]);
    await m.addFile('text', file, 1);
    expect(m.status.text.files).toMatchObject([{ faceName: 'Inter Bold', weight: '700' }]);
  });
  it('refuse a file that is not a font', async () => {
    const m = await start();
    const result = await m.addFile('text', asFile('photo.jpg', new Uint8Array(500).buffer));
    expect(result).toMatchObject({ ok: false });
    expect(await dbAll('fonts')).toEqual([]);
  });
  it('are never part of a project file', async () => {
    const m = await start();
    await m.addFile('text', asFile('Inter_400Regular.ttf', inter('400Regular')));
    const text = await projectToFile(blankProject()).text();
    expect(text).not.toMatch(/Inter|font/i);
  });
});

describe('fonts.config.ts', () => {
  const file: FontSource = { type: 'file', url: 'fonts/Inter.ttf', family: 'Inter Site', weight: '400', style: 'normal' };
  it('ships system fonts only', () => {
    expect(shipped.every((s) => s.type === 'system')).toBe(true);
  });
  it('loads a file source relative to the site, with progress, and tries sources in order', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return new Response(inter('400Regular'), { headers: { 'content-length': String(inter('400Regular').byteLength) } }); });
    FONT_SLOTS.text.sources = [{ type: 'system', family: 'Not Here' }, file, { type: 'system', family: 'SF Pro Text' }];
    installed.add('SF Pro Text');
    const m = new FontManager();
    const seen: number[] = [];
    m.subscribe(() => { if (m.progress !== null) seen.push(m.progress); });
    await m.init();
    expect(asked).toEqual([new URL(`${import.meta.env.BASE_URL}fonts/Inter.ttf`, 'https://example.test/imessageinator/').href]);
    expect(m.status.text).toMatchObject({ source: 'file', label: 'Inter Site', ok: true });
    expect(m.workerFonts()).toMatchObject([{ family: 'Inter Site', weight: '400' }]);
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(1);
    expect(m.progress).toBeNull();
    await m.addFile('text', asFile('mine.ttf', inter('700Bold')));
    expect(m.status.text.source).toBe('loaded');
  });
  it('skips a file that is not on the server', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    FONT_SLOTS.text.sources = [file, { type: 'system', family: 'SF Pro Text' }];
    installed.add('SF Pro Text');
    const m = await start();
    expect(m.status.text).toMatchObject({ source: 'system', label: 'SF Pro Text' });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
