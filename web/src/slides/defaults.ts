import { nearestWeight, slideFontOf } from '../fonts.config';
import { normalizeProject, uid } from '../model/defaults';
import { pruneAssets } from '../model/storage';
import type { Asset } from '../model/types';
import { BUILT_IN, PLAIN } from './presets';
import type { Preset, Slide, SlideRef, SlideshowProject, TextStyle } from './types';

export const makeSlide = (patch: Partial<Slide> = {}): Slide => ({
  id: uid('s'), kind: 'photo', text: '', app: false, credit: '', picture: null, view: { x: 0, y: 0, zoom: 1 },
  scrim: 'style', color: null, chat: null, moment: null, ...patch,
});

export function blankSlideshow(): SlideshowProject {
  return {
    app: 'wishbox-slideshow', version: 1, size: '9:16', presetId: BUILT_IN[0]!.id, presets: [],
    covers: [makeSlide()], slides: [makeSlide()], caption: '', hashtags: '', output: { format: 'jpg', quality: 0.92 }, assets: {},
  };
}

/** A first slideshow that follows the playbook, so people replace words and add pictures instead of starting from nothing. */
export function sampleSlideshow(): SlideshowProject {
  return {
    ...blankSlideshow(),
    covers: [makeSlide({ text: '4 birthday gifts for him that aren’t cologne' }), makeSlide({ text: 'What he asked for vs what he got' })],
    slides: [
      makeSlide({ text: '1. A playlist, one song per month' }),
      makeSlide({ text: '2. Dinner where you first met' }),
      makeSlide({ text: '3. A jar of notes for bad days' }),
      makeSlide({ kind: 'gift', app: true, text: '4. A gift on his phone. I made it!' }),
      makeSlide({ kind: 'color', text: 'Which one would make him cry?' }),
      makeSlide({ text: 'Save this for the week before' }),
    ],
    caption: 'the small stuff hits hardest, save this for his birthday week',
    hashtags: '#boyfriendbirthday #birthdayideas #giftsforhim',
  };
}

export const slideAt = (project: SlideshowProject, ref: SlideRef): Slide | undefined => project[ref.in][ref.at];
export function findSlide(project: SlideshowProject, id: string): SlideRef | null {
  for (const list of ['covers', 'slides'] as const) {
    const at = project[list].findIndex((s) => s.id === id);
    if (at >= 0) return { in: list, at };
  }
  return null;
}
export const allSlides = (project: SlideshowProject): Slide[] => [...project.covers, ...project.slides];

/** Drops pictures that no slide uses any more, also inside the copied chats. */
export function pruneSlideshow(project: SlideshowProject): SlideshowProject {
  const used = new Set(allSlides(project).map((s) => s.picture));
  const clean = (s: Slide): Slide => (s.chat ? { ...s, chat: pruneAssets(s.chat) } : s);
  return {
    ...project, covers: project.covers.map(clean), slides: project.slides.map(clean),
    assets: Object.fromEntries(Object.entries(project.assets).filter(([id]) => used.has(id))),
  };
}
/** Every picture of a slideshow, by id: its own and those of the copied chats. */
export function picturesOf(project: SlideshowProject): Record<string, Asset> {
  return Object.assign({}, ...allSlides(project).map((s) => s.chat?.assets ?? {}), project.assets) as Record<string, Asset>;
}

/* ------------------------------------------------------------- opening files */

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};
const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const color = (value: unknown, fallback: string): string => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);
const oneOf = <T extends string>(value: unknown, list: readonly T[], fallback: T): T => list.find((x) => x === value) ?? fallback;

function normalizeStyle(raw: Partial<TextStyle> | undefined, base: TextStyle): TextStyle {
  const r = raw ?? {};
  const font = slideFontOf(r.font ?? base.font);
  const top = clamp(r.band?.top, 0, 0.9, base.band.top);
  const maxSize = clamp(r.maxSize, 20, 300, base.maxSize);
  return {
    font: font.id, weight: nearestWeight(font, clamp(r.weight, 100, 900, base.weight)), color: color(r.color, base.color), caps: r.caps ?? base.caps,
    align: oneOf(r.align, ['left', 'center'], base.align),
    outline: { width: clamp(r.outline?.width, 0, 30, base.outline.width), color: color(r.outline?.color, base.outline.color) },
    shadow: clamp(r.shadow, 0, 1, base.shadow),
    band: { top, bottom: clamp(r.band?.bottom, top + 0.05, 1, base.band.bottom), side: clamp(r.band?.side, 0, 0.4, base.band.side) },
    maxSize, minSize: Math.min(maxSize, clamp(r.minSize, 16, 300, base.minSize)), lineHeight: clamp(r.lineHeight, 0.8, 2, base.lineHeight),
  };
}
export function normalizePreset(raw: Partial<Preset>): Preset {
  const palette = Array.isArray(raw.palette) ? raw.palette.map((c) => color(c, '')).filter(Boolean) : [];
  return {
    id: text(raw.id) || uid('preset'), name: text(raw.name) || 'My preset',
    cover: normalizeStyle(raw.cover, PLAIN.cover), body: normalizeStyle(raw.body, PLAIN.body),
    palette: palette.length ? palette : [...PLAIN.palette], coverKind: oneOf(raw.coverKind, ['photo', 'color'], 'photo'),
    tint: { color: color(raw.tint?.color, '#000000'), amount: clamp(raw.tint?.amount, 0, 0.8, 0) }, scrim: raw.scrim === true,
  };
}

function normalizeSlide(raw: Partial<Slide>): Slide {
  let chat: Slide['chat'] = null;
  if (raw.chat) { try { chat = normalizeProject(raw.chat); } catch { /* The slide stays, and asks for a chat again. */ } }
  return {
    id: text(raw.id) || uid('s'), kind: oneOf(raw.kind, ['photo', 'color', 'chat', 'gift'], 'photo'), text: text(raw.text), app: raw.app === true,
    credit: text(raw.credit), picture: typeof raw.picture === 'string' ? raw.picture : null,
    view: { x: clamp(raw.view?.x, -1, 1, 0), y: clamp(raw.view?.y, -1, 1, 0), zoom: clamp(raw.view?.zoom, 1, 4, 1) },
    scrim: oneOf(raw.scrim, ['style', 'on', 'off'], 'style'),
    color: typeof raw.color === 'number' && Number.isInteger(raw.color) && raw.color >= 0 ? raw.color : null,
    chat, moment: typeof raw.moment === 'number' && Number.isFinite(raw.moment) ? Math.max(0, raw.moment) : null,
  };
}

/** Fills anything missing, so older or hand-edited files still open. */
export function normalizeSlideshow(input: unknown): SlideshowProject {
  const raw = input as Partial<SlideshowProject> | null;
  if (!raw || typeof raw !== 'object' || raw.app !== 'wishbox-slideshow' || !Array.isArray(raw.slides)) {
    throw new Error('This file is not a Wishbox Studio slideshow.');
  }
  if ((raw.version ?? 0) > 1) throw new Error('This slideshow was made with a newer version of Wishbox Studio.');
  const base = blankSlideshow();
  const covers = Array.isArray(raw.covers) ? raw.covers.map(normalizeSlide) : [];
  return {
    app: 'wishbox-slideshow', version: 1, size: oneOf(raw.size, ['9:16', '4:5'], '9:16'),
    presetId: text(raw.presetId, base.presetId), presets: Array.isArray(raw.presets) ? raw.presets.map(normalizePreset) : [],
    covers: covers.length ? covers : base.covers, slides: raw.slides.map(normalizeSlide),
    caption: text(raw.caption), hashtags: text(raw.hashtags),
    output: { format: oneOf(raw.output?.format, ['jpg', 'png'], 'jpg'), quality: clamp(raw.output?.quality, 0.5, 1, 0.92) },
    assets: { ...raw.assets },
  };
}
