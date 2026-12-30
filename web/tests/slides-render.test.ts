import { beforeAll, describe, expect, it } from 'vitest';
import type { Loaded } from '../src/engine/render';
import { approximateShaper, type AnyCtx } from '../src/engine/text';
import { makeSlide, sampleSlideshow } from '../src/slides/defaults';
import { createSlideEnv, SlideImages, type SlideEnv } from '../src/slides/env';
import { BUILT_IN } from '../src/slides/presets';
import { chatTimeline, colorOf, layoutText, momentOf, panBy, phoneRect, renderSlide, styleOf, viewRect } from '../src/slides/render';
import { bandOf, bandRect, safeZones, SLIDE_PX, type Rect } from '../src/slides/slide-metrics';
import { approximateSlideShaper, fitText } from '../src/slides/text-fit';
import type { Slide, SlideKind, SlideRef, SlideshowProject, SlideSize, TextStyle } from '../src/slides/types';
import { installRecordingCanvas, recordingCanvas } from './fakeBrowser';
import { chat, QR } from './helpers';

const measure = approximateSlideShaper(approximateShaper());
const images = new SlideImages();
const env: SlideEnv = createSlideEnv(images, approximateShaper(), () => measure);
const KINDS: SlideKind[] = ['photo', 'color', 'chat', 'gift'];
const SIZES: SlideSize[] = ['9:16', '4:5'];
const inside = (a: Rect, b: Rect) => a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.w <= b.x + b.w + 1e-6 && a.y + a.h <= b.y + b.h + 1e-6;
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const TEXTS = [
  'Hi', '5 birthday gifts for him that aren’t cologne', 'What he asked for\nvs\nwhat he got', 'Who’s the bigger drama queen? No “both”.',
  '😭😭😭😭😭😭😭😭😭😭😭😭😭😭😭😭', 'one\n\n\ntwo', 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft',
  'a gift he opens on his phone at midnight 🎂 '.repeat(12), 'W'.repeat(400), 'line\n'.repeat(40),
];

beforeAll(installRecordingCanvas);

describe('slide text', () => {
  it('never reaches out of its band, whatever the text, preset, kind or size', () => {
    for (const preset of BUILT_IN) for (const size of SIZES) for (const kind of KINDS) for (const list of ['covers', 'slides'] as const) for (const text of TEXTS) {
      const project: SlideshowProject = { ...sampleSlideshow(), size, presetId: preset.id, [list]: [makeSlide({ kind, text })] };
      const ref: SlideRef = { in: list, at: 0 };
      const found = layoutText(project, ref, env);
      const what = `${preset.id} ${size} ${kind} ${list} "${text.slice(0, 20)}"`;
      expect(found.lines.length, what).toBeGreaterThan(0);
      expect(inside(found.box!, found.band), what).toBe(true);
      for (const { line, x, baseline } of found.lines) {
        const ink = measure.ink(line, found.spec);
        const drawn = { x: x - ink.left - found.outline, y: baseline - ink.up - found.outline, w: ink.left + ink.right + found.outline * 2, h: ink.up + ink.down + found.outline * 2 };
        expect(inside(drawn, found.band), `${what} line "${line.text}"`).toBe(true);
      }
      const style = styleOf(preset, ref);
      expect(found.spec.size).toBeLessThanOrEqual(style.maxSize);
      expect(found.spec.size).toBeGreaterThanOrEqual(style.minSize);
      if (found.fits) expect(found.lines.map((l) => l.line.text).join(' ').replace(/\s+/g, ''), what).toBe((style.caps ? text.toUpperCase() : text).replace(/\s+/g, ''));
    }
  });

  const style: TextStyle = { ...BUILT_IN[0]!.body, outline: { width: 0, color: '#000000' }, maxSize: 100, minSize: 40 };
  const band = { x: 100, y: 200, w: 600, h: 300 };
  it('takes the largest size that fits', () => {
    expect(fitText('Hi', style, band, 'middle', measure).spec.size).toBe(100);
    const found = fitText('A playlist with one song from every single month together', style, band, 'middle', measure);
    expect(found.spec.size).toBeGreaterThan(40);
    expect(found.spec.size).toBeLessThan(100);
    const larger = fitText('A playlist with one song from every single month together', { ...style, minSize: found.spec.size + 2 }, band, 'middle', measure);
    expect(larger.fits).toBe(false);
  });
  it('keeps the line breaks of the user, and makes lines of similar length', () => {
    expect(fitText('one\ntwo', style, band, 'top', measure).lines.map((l) => l.line.text)).toEqual(['one', 'two']);
    const widths = fitText('What he asked for vs what he got', style, { ...band, h: 180 }, 'top', measure).lines.map((l) => l.line.width);
    expect(widths.length).toBeGreaterThan(1);
    expect(Math.min(...widths) / Math.max(...widths)).toBeGreaterThan(0.6);
  });
  it('says so when the text does not fit, breaks long words, and cuts the rest off', () => {
    const word = fitText('W'.repeat(30), style, band, 'top', measure);
    expect(word.fits).toBe(false);
    expect(word.lines.map((l) => l.line.text).join('')).toBe('W'.repeat(30));
    const long = fitText('far too many words for this little band '.repeat(10), style, band, 'top', measure);
    expect(long.fits).toBe(false);
    expect(long.lines.at(-1)!.line.text).toMatch(/…$/);
  });
  it('starts at the top above a phone, and sits in the middle of the band elsewhere', () => {
    expect(fitText('Hi', style, band, 'top', measure).box!.y).toBe(200);
    const { box } = fitText('Hi', style, band, 'middle', measure);
    expect(box!.y + box!.h / 2).toBeCloseTo(350);
  });
  it('writes capitals when the preset asks for them', () => {
    expect(fitText('so loud', { ...style, caps: true }, band, 'top', measure).lines[0]!.line.text).toBe('SO LOUD');
  });
});

describe('places on a slide', () => {
  it('leave TikTok’s caption, buttons and icons free', () => {
    for (const preset of BUILT_IN) for (const size of SIZES) for (const kind of KINDS) for (const style of [preset.cover, preset.body]) {
      const band = bandRect(bandOf(kind, style), SLIDE_PX[size]);
      expect(safeZones(SLIDE_PX[size]).filter((z) => overlap(z.rect, band)).map((z) => z.name), `${preset.id} ${size} ${kind}`).toEqual([]);
    }
  });
  it('put the phone below the text, inside the slide', () => {
    for (const size of SIZES) for (const text of TEXTS) {
      const project: SlideshowProject = { ...sampleSlideshow(), size, slides: [makeSlide({ kind: 'gift', text })] };
      const found = layoutText(project, { in: 'slides', at: 0 }, env);
      const phone = phoneRect(SLIDE_PX[size], found);
      expect(overlap(phone, found.box!)).toBe(false);
      expect(inside(phone, { x: 0, y: 0, ...SLIDE_PX[size] })).toBe(true);
      expect(phone.h, 'large enough to read').toBeGreaterThan(SLIDE_PX[size].h * 0.5);
    }
  });
  it('never show past the edge of a picture', () => {
    const space = { w: 1080, h: 1920 };
    for (const image of [{ w: 2000, h: 1500 }, { w: 900, h: 2000 }]) for (const zoom of [1, 2.5]) for (const x of [-1, 0, 1]) for (const y of [-1, 0.3, 1]) {
      const part = viewRect(image, space, { x, y, zoom });
      expect(inside(part, { x: 0, y: 0, ...image })).toBe(true);
      expect(part.w / part.h).toBeCloseTo(1080 / 1920);
    }
  });
  it('move a picture as far as it is dragged, and stop at its edges', () => {
    const [image, space] = [{ w: 2000, h: 1500 }, { w: 1080, h: 1920 }];
    const start = { x: 0, y: 0, zoom: 2 };
    const [a, b] = [viewRect(image, space, start), viewRect(image, space, panBy(image, space, start, 100, -50))];
    expect((a.x - b.x) * (space.w / a.w)).toBeCloseTo(100);
    expect((a.y - b.y) * (space.h / a.h)).toBeCloseTo(-50);
    expect(panBy(image, space, start, 1e5, -1e5)).toEqual({ x: -1, y: 1, zoom: 2 });
    // At 100% this picture is exactly as high as the slide, so it cannot move up or down.
    expect(panBy(image, space, { x: 0, y: 0, zoom: 1 }, 0, 500).y).toBe(0);
  });
});

describe('colors', () => {
  it('take turns, and a cover differs from the slide after it', () => {
    const preset = { ...BUILT_IN[0]!, palette: ['#000001', '#000002', '#000003'] };
    const slide = makeSlide({ kind: 'color' });
    expect([0, 1, 2, 3].map((at) => colorOf(preset, slide, { in: 'slides', at }))).toEqual(['#000002', '#000003', '#000001', '#000002']);
    expect(colorOf(preset, slide, { in: 'covers', at: 0 })).toBe('#000001');
    expect(colorOf(preset, { ...slide, color: 2 }, { in: 'slides', at: 0 })).toBe('#000003');
  });
});

describe('a chat slide', () => {
  it('shows the whole chat before the QR code part, unless a moment is chosen', () => {
    const slide = makeSlide({ kind: 'chat', chat: chat(['hi', '> hello', QR]) });
    const timeline = chatTimeline(slide.chat!, env);
    const t = momentOf(slide, timeline);
    expect(t).toBeLessThan(timeline.qr!.tapAt);
    expect(timeline.steps.filter((s) => s.t <= t).at(-1)!.count).toBe(3);
    expect(momentOf({ ...slide, moment: 0.5 }, timeline)).toBe(0.5);
    expect(momentOf({ ...slide, moment: 9999 }, timeline)).toBe(timeline.duration);
  });
});

describe('the same project', () => {
  const picture = (id: string, width: number, height: number): Loaded => ({ image: { id, width, height } as unknown as ImageBitmap, luma: 0.5 });
  images.images.set('photo', picture('photo', 1600, 1200));
  images.images.set('gift', picture('gift', 1206, 2622));
  const slides: Slide[] = [
    makeSlide({ text: 'A playlist 🎧 for him', picture: 'photo', scrim: 'on', view: { x: 0.4, y: 0, zoom: 1.5 } }),
    makeSlide({ kind: 'color', text: 'Who’s the bigger drama queen?' }),
    makeSlide({ kind: 'chat', text: 'ok but where do I put this??', chat: chat(['are you home??', '> yes why', QR]) }),
    makeSlide({ kind: 'gift', text: 'A gift on his phone', picture: 'gift' }),
  ];
  const project: SlideshowProject = { ...sampleSlideshow(), slides };
  const draw = (p: SlideshowProject, at: number) => {
    const canvas = recordingCanvas(1080, 1920);
    renderSlide(canvas.getContext() as AnyCtx, p, { in: 'slides', at }, env);
    return canvas.log.join('\n');
  };

  it('draws the same pixels each time, also after drawing other slides, and in a copy', () => {
    const first = slides.map((_, at) => draw(project, at));
    expect(new Set(first).size, 'each kind is a different picture').toBe(4);
    expect([3, 1, 0, 2].map((at) => draw(project, at))).toEqual([3, 1, 0, 2].map((at) => first[at]));
    const copy = structuredClone(project);
    expect(slides.map((_, at) => draw(copy, at))).toEqual(first);
  });
  it('draws letters with their outline, and emoji without one', () => {
    const log = draw(project, 0);
    expect(log).toMatch(/strokeText\([^\n]*playlist/);
    expect(log).not.toMatch(/strokeText\([^\n]*🎧/);
    expect(log).toMatch(/fillText\([^\n]*🎧/);
  });
});
