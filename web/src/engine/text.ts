import { TYPE, trackingIn, type TrackingMode } from './ios-metrics';

/** How the current device draws each font slot. Plain data, so it can be sent to the worker. */
export interface FontFace2D {
  /** CSS family list for a canvas font string. */
  family: string;
  tracking: TrackingMode;
}
export interface FontSet { text: FontFace2D; display: FontFace2D; emoji: FontFace2D }

export const DEFAULT_FONTS: FontSet = {
  text: { family: 'sans-serif', tracking: 'hig' },
  display: { family: 'sans-serif', tracking: 'hig' },
  emoji: { family: 'sans-serif', tracking: 'none' },
};

export interface Spec { size: number; weight: number }
export interface Run { text: string; emoji: boolean; width: number; count: number }
export interface Line { text: string; runs: Run[]; width: number }
export interface Block { lines: Line[]; width: number; height: number; lineHeight: number }

export interface Shaper {
  fonts: FontSet;
  shape(text: string, spec: Spec): Line;
  wrap(text: string, spec: Spec, maxWidth: number): Block;
}

export type RawMeasure = (text: string, spec: Spec, emoji: boolean) => number;

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl
  ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
export const graphemes = (text: string): string[] =>
  segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);

const PICTO = /\p{Extended_Pictographic}/u;
const EMOJI_DEFAULT = /\p{Emoji_Presentation}/u;
const FLAG = /^\p{Regional_Indicator}{2}$/u;
/** True for a grapheme iOS draws with the emoji font. */
export function isEmoji(g: string): boolean {
  if (g.includes('\u20e3') || FLAG.test(g)) return true;
  if (g.includes('\ufe0e')) return false;
  if (EMOJI_DEFAULT.test(g)) return true;
  return PICTO.test(g) && (g.includes('\ufe0f') || g.includes('\u200d') || /[\u{1F000}-\u{1FAFF}]/u.test(g));
}

/** 1 to 3 when the text is only that many emoji, which iOS shows large and without a bubble. */
export function bigEmojiCount(text: string): 0 | 1 | 2 | 3 {
  const list = graphemes(text.trim()).filter((g) => g.trim() !== '');
  return list.length >= 1 && list.length <= 3 && list.every(isEmoji) ? (list.length as 1 | 2 | 3) : 0;
}

export function fontString(fonts: FontSet, spec: Spec, emoji: boolean): string {
  const face = emoji ? fonts.emoji : spec.size < TYPE.displayFrom ? fonts.text : fonts.display;
  return `${emoji ? 400 : spec.weight} ${spec.size}px ${face.family}`;
}
export function trackingOf(fonts: FontSet, spec: Spec): number {
  const face = spec.size < TYPE.displayFrom ? fonts.text : fonts.display;
  return trackingIn(face.tracking, spec.size, spec.weight);
}

export function createShaper(fonts: FontSet, raw: RawMeasure): Shaper {
  const widths = new Map<string, number>();
  const lines = new Map<string, Line>();
  const blocks = new Map<string, Block>();
  const measure = (text: string, spec: Spec, emoji: boolean) => {
    const key = `${spec.size}|${spec.weight}|${emoji ? 1 : 0}|${text}`;
    let w = widths.get(key);
    if (w === undefined) { w = raw(text, spec, emoji); widths.set(key, w); }
    return w;
  };

  const shape = (text: string, spec: Spec): Line => {
    const key = `${spec.size}|${spec.weight}|${text}`;
    const hit = lines.get(key);
    if (hit) return hit;
    const tracking = trackingOf(fonts, spec);
    const runs: Run[] = [];
    for (const g of graphemes(text)) {
      const emoji = isEmoji(g);
      const last = runs[runs.length - 1];
      if (last && last.emoji === emoji) { last.text += g; last.count += 1; }
      else runs.push({ text: g, emoji, width: 0, count: 1 });
    }
    let width = 0;
    for (const run of runs) {
      run.width = measure(run.text, spec, run.emoji) + tracking * run.count;
      width += run.width;
    }
    const line = { text, runs, width };
    if (lines.size > 6000) lines.clear();
    lines.set(key, line);
    return line;
  };

  const wrap = (text: string, spec: Spec, maxWidth: number): Block => {
    const key = `${spec.size}|${spec.weight}|${maxWidth}|${text}`;
    const hit = blocks.get(key);
    if (hit) return hit;
    const out: Line[] = [];
    for (const paragraph of text.split('\n')) {
      let current = '';
      for (const piece of breakPieces(paragraph)) {
        if (shape((current + piece).trimEnd(), spec).width <= maxWidth) { current += piece; continue; }
        if (current.trimEnd()) { out.push(shape(current.trimEnd(), spec)); current = ''; }
        if (shape(piece.trimEnd(), spec).width <= maxWidth) { current = piece; continue; }
        // One word wider than the bubble: break it between characters.
        for (const g of graphemes(piece)) {
          if (current && shape((current + g).trimEnd(), spec).width > maxWidth) { out.push(shape(current, spec)); current = g; }
          else current += g;
        }
      }
      out.push(shape(current.trimEnd(), spec));
    }
    const lineHeight = spec.size * TYPE.lineHeight;
    const block: Block = {
      lines: out, width: Math.max(0, ...out.map((l) => l.width)), height: out.length * lineHeight, lineHeight,
    };
    if (blocks.size > 6000) blocks.clear();
    blocks.set(key, block);
    return block;
  };

  return { fonts, shape, wrap };
}

/** Splits text where iOS may start a new line: after spaces, hyphens, dashes and slashes, and around emoji. */
export function breakPieces(text: string): string[] {
  const pieces: string[] = [];
  let current = '';
  const list = graphemes(text);
  list.forEach((g, i) => {
    current += g;
    const next = list[i + 1];
    if (next === undefined) return;
    const afterSpace = /\s/.test(g) && !/\s/.test(next);
    const afterDash = /[-–—/?&]/.test(g) && /[\p{L}\p{N}]/u.test(next) && i > 0 && /[\p{L}\p{N}]/u.test(list[i - 1]!);
    const nearEmoji = (isEmoji(g) && !/\s/.test(next)) || (isEmoji(next) && !/\s/.test(g));
    if (afterSpace || afterDash || nearEmoji) { pieces.push(current); current = ''; }
  });
  if (current) pieces.push(current);
  return pieces;
}

export type AnyCtx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function canvasShaper(ctx: AnyCtx, fonts: FontSet): Shaper {
  return createShaper(fonts, (text, spec, emoji) => {
    prepareText(ctx);
    ctx.font = fontString(fonts, spec, emoji);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    return ctx.measureText(text).width;
  });
}

/** Sub-pixel text metrics where the browser offers them, so 17 pt text scales cleanly to 3×. */
export function prepareText(ctx: AnyCtx): void {
  if ('textRendering' in ctx) ctx.textRendering = 'geometricPrecision';
  if ('fontKerning' in ctx) ctx.fontKerning = 'normal';
}

/** Deterministic stand-in used by unit tests and anywhere without a canvas. Close to SF Pro's averages. */
export function approximateShaper(): Shaper {
  const narrow = new Set("iljtf.,;:'!|I()[] ");
  const wide = new Set('mwMW@%');
  return createShaper(DEFAULT_FONTS, (text, spec, emoji) => {
    if (emoji) return graphemes(text).length * spec.size * 1.25;
    let em = 0;
    for (const c of text) em += narrow.has(c) ? 0.29 : wide.has(c) ? 0.84 : /[A-Z]/.test(c) ? 0.68 : 0.56;
    return em * spec.size;
  });
}
