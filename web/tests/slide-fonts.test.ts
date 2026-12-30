import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FONT_SLOTS, SLIDE_EMOJI, SLIDE_FONTS, nearestWeight, slideFontOf } from '../src/fonts.config';
import { SlideFontManager } from '../src/fonts/slide-fonts';
import { sampleSlideshow } from '../src/slides/defaults';
import { duplicatePreset, forgetPreset, presetChoices, rememberPresets, savedPresets, withPreset } from '../src/slides/preset-library';
import { BUILT_IN, fontsOf, PLAIN, presetOf } from '../src/slides/presets';
import { installFakeBrowser, registeredFamilies, resetFonts } from './fakeBrowser';

installFakeBrowser();
const folder = new URL('../public/fonts/', import.meta.url);
const files = SLIDE_FONTS.flatMap((f) => f.files.map((x) => x.url));

describe('slide font files', () => {
  it('are all there, in the woff2 format, and nothing else is', () => {
    for (const url of files) expect(readFileSync(new URL(`../${url}`, folder)).subarray(0, 4).toString('latin1'), url).toBe('wOF2');
    const present = readdirSync(new URL('slides/', folder)).filter((name) => !name.endsWith('-LICENSE.txt'));
    expect(present.map((name) => `fonts/slides/${name}`).sort()).toEqual([...files].sort());
  });
  it('come with their open licence and are listed in the README', () => {
    const list = readFileSync(new URL('README.md', folder), 'utf8');
    for (const font of SLIDE_FONTS) {
      expect(readFileSync(new URL(`slides/${font.id}-LICENSE.txt`, folder), 'utf8'), font.name).toContain('SIL OPEN FONT LICENSE Version 1.1');
      const row = list.split('\n').find((line) => line.startsWith(`| ${font.name} |`));
      expect(row, font.name).toMatch(/@fontsource\S* \d+\.\d+\.\d+ \| SIL OFL 1\.1/);
      for (const { url } of font.files) expect(row).toContain(url.split('/').at(-1));
    }
  });
  it('are none of the fonts we may not serve', () => {
    for (const font of SLIDE_FONTS) expect(font.name).not.toMatch(/SF |San Francisco|Apple|Proxima|Canva|Helvetica/i);
  });
  it('cannot be mistaken for a font of the iPhone slots', () => {
    const slots = Object.values(FONT_SLOTS).flatMap((s) => [...s.sources, ...s.fallback]).map((s) => s.family);
    for (const font of SLIDE_FONTS) expect(slots).not.toContain(font.family);
    expect(SLIDE_EMOJI).toContain('Segoe UI Emoji');
  });
});

describe('loading slide fonts', () => {
  const asked: string[] = [];
  let online = true;
  const fileOf = (url: string) => readFileSync(new URL(`../public/${url.slice(url.indexOf('fonts/'))}`, import.meta.url));
  beforeEach(() => {
    resetFonts();
    asked.length = 0;
    online = true;
    vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return online ? new Response(new Uint8Array(fileOf(url))) : new Response('', { status: 503 }); });
  });

  it('asks for nothing until a slide needs a font, and for each file once', async () => {
    const fonts = new SlideFontManager();
    expect(asked).toEqual([]);
    fonts.want(['anton', 'anton']);
    await fonts.ready(['anton']);
    fonts.want(['anton']);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toBe(new URL(`${import.meta.env.BASE_URL}fonts/slides/anton-latin-400-normal.woff2`, 'https://example.test/wishbox-studio/').href);
    expect(registeredFamilies()).toEqual(['Wishbox Anton']);
    expect(fonts.isReady('anton')).toBe(true);
    expect(fonts.isReady('caveat')).toBe(false);
  });
  it('refuses with the name of a font that failed, and tries again when asked', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    online = false;
    const fonts = new SlideFontManager();
    fonts.want(['anton']);
    await expect(fonts.ready(['anton', 'caveat'])).rejects.toThrow('The fonts Anton and Caveat could not be loaded');
    expect(fonts.failed).toEqual(['anton', 'caveat']);
    const before = asked.length;
    fonts.want(['anton']);
    expect(asked, 'editing does not ask again and again').toHaveLength(before);
    online = true;
    await fonts.ready(['anton', 'caveat']);
    expect(fonts.failed).toEqual([]);
    warn.mockRestore();
  });
});

describe('presets', () => {
  it('are the four of the brief, with weights their fonts really have', () => {
    expect(BUILT_IN.map((p) => p.name)).toEqual(['His birthday ideas', 'Bestie', 'Questions', 'Plain']);
    for (const preset of BUILT_IN) for (const style of [preset.cover, preset.body]) expect(slideFontOf(style.font).weights, preset.name).toContain(style.weight);
    expect(BUILT_IN.every((p) => p.body.font === 'tiktok-sans')).toBe(true);
    expect(new Set(BUILT_IN[2]!.palette).size).toBe(6);
  });
  it('take the closest real weight instead of a faked one', () => {
    expect(nearestWeight(slideFontOf('anton'), 800)).toBe(400);
    expect(nearestWeight(slideFontOf('poppins'), 400)).toBe(600);
  });
  it('can be copied, saved in this browser, carried in the project, and deleted', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    const copy = duplicatePreset(BUILT_IN[0]!, [...BUILT_IN]);
    expect(copy.name).toBe('His birthday ideas copy');
    expect(duplicatePreset(copy, [...BUILT_IN, copy]).name).toBe('His birthday ideas copy 2');
    const project = withPreset(sampleSlideshow(), { ...copy, body: { ...copy.body, font: 'caveat' } });
    expect(presetOf(project).id).toBe(copy.id);
    expect(fontsOf(project)).toEqual(['playfair-display', 'caveat']);
    rememberPresets(project.presets);
    expect(savedPresets()).toEqual([{ ...copy, body: { ...copy.body, font: 'caveat', weight: 700 } }]);
    // In a new slideshow it can be chosen again, and only then becomes part of the project.
    const fresh = sampleSlideshow();
    expect(fresh.presets).toEqual([]);
    expect(presetChoices(fresh, savedPresets()).map((p) => p.id)).toEqual([...BUILT_IN.map((p) => p.id), copy.id]);
    expect(presetChoices(project, savedPresets()).filter((p) => p.id === copy.id)).toHaveLength(1);
    forgetPreset(copy.id);
    expect(savedPresets()).toEqual([]);
  });
  it('fall back to Plain when a file names one that is gone', () => {
    expect(presetOf({ presetId: 'gone', presets: [] })).toBe(PLAIN);
  });
});
