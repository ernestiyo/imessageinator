import { breakPieces, canvasShaper, fontString, prepareText, type AnyCtx, type FontSet, type Line, type Shaper, type Spec } from '../engine/text';
import { TEXT, type Rect } from './slide-metrics';
import type { TextStyle } from './types';

/** How far the drawn letters of a line reach from its start on the baseline. */
export interface Ink { up: number; down: number; left: number; right: number }
/** Measures text in one slide font. */
export interface SlideShaper { shaper: Shaper; ink(line: Line, spec: Spec): Ink }

export interface PlacedLine { line: Line; x: number; baseline: number }
export interface SlideText {
  lines: PlacedLine[];
  spec: Spec;
  /** Outline in pixels, on each side of a letter. */
  outline: number;
  /** Everything that is drawn, outline included. Null without text. */
  box: Rect | null;
  band: Rect;
  /** False when the text is too long even at the smallest size. */
  fits: boolean;
}

export const slideFonts = (family: string, emoji: string): FontSet => ({
  text: { family, tracking: 'none' }, display: { family, tracking: 'none' }, emoji: { family: emoji, tracking: 'none' },
});

/** Measures with the browser, including letters that lean or curl out of their own space. */
export function canvasSlideShaper(ctx: AnyCtx, fonts: FontSet): SlideShaper {
  const known = new Map<string, Ink>();
  return {
    shaper: canvasShaper(ctx, fonts),
    ink(line, spec) {
      const key = `${spec.size}|${spec.weight}|${line.text}`;
      let ink = known.get(key);
      if (!ink) {
        prepareText(ctx);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ink = { up: 0, down: 0, left: 0, right: 0 };
        let x = 0;
        for (const run of line.runs) {
          ctx.font = fontString(fonts, spec, run.emoji);
          const m = ctx.measureText(run.text);
          ink.up = Math.max(ink.up, m.actualBoundingBoxAscent);
          ink.down = Math.max(ink.down, m.actualBoundingBoxDescent);
          ink.left = Math.max(ink.left, m.actualBoundingBoxLeft - x);
          x += run.width;
          ink.right = Math.max(ink.right, x, x - run.width + m.actualBoundingBoxRight);
        }
        if (known.size > 6000) known.clear();
        known.set(key, ink);
      }
      return ink;
    },
  };
}

/** Stand-in without a browser, for unit tests. */
export const approximateSlideShaper = (shaper: Shaper): SlideShaper => ({
  shaper,
  ink: (line, spec) => ({ up: spec.size * 0.74, down: spec.size * 0.22, left: spec.size * 0.03, right: line.width + spec.size * 0.03 }),
});

/**
 * Finds the largest size between the style's max and min at which the text fits the band, and places the lines. Words stay
 * whole. Text that is too long even at the smallest size is broken anywhere, and what still does not fit is cut off with
 * an ellipsis. So nothing is ever drawn outside the band.
 */
export function fitText(source: string, style: TextStyle, band: Rect, place: 'top' | 'middle', measure: SlideShaper): SlideText {
  const text = (style.caps ? source.toLocaleUpperCase('en-US') : source).trim();
  const at = (size: number): Spec => ({ size, weight: style.weight });
  if (!text) return { lines: [], spec: at(style.maxSize), outline: 0, box: null, band, fits: true };

  const mayFit = quickCheck(text, style, band, measure.shaper);
  for (let size = style.maxSize; size > style.minSize; size -= TEXT.sizeStep) {
    if (!mayFit(size)) continue;
    const found = attempt(text, style, at(size), band, place, measure);
    if (found) return found;
  }
  return attempt(text, style, at(style.minSize), band, place, measure) ?? squeeze(text, style, at(style.minSize), band, place, measure);
}

/**
 * Rules out sizes that are clearly too large, without wrapping the text at each of them. Widths grow with the size, so one
 * measurement gives the fewest lines the text can take. Only for speed: a size that passes is still tried for real.
 */
function quickCheck(text: string, style: TextStyle, band: Rect, shaper: Shaper): (size: number) => boolean {
  const spec = { size: style.minSize, weight: style.weight };
  const em = (part: string) => shaper.shape(part.trimEnd(), spec).width / spec.size;
  const paragraphs = text.split('\n');
  const lengths = paragraphs.map(em);
  const widest = Math.max(0, ...paragraphs.flatMap(breakPieces).map(em));
  return (size) => {
    const width = band.w - (style.outline.width / 50) * size;
    // Up to one space per line is not drawn, and rounding differs a little between sizes.
    const lines = lengths.reduce((n, length) => n + Math.max(1, Math.ceil((length * size * 0.98) / (width + size * 0.4))), 0);
    return widest * size * 0.98 <= width && (lines - 1) * size * style.lineHeight <= band.h;
  };
}

const outlineOf = (style: TextStyle, spec: Spec) => (style.outline.width / 100) * spec.size;

function attempt(text: string, style: TextStyle, spec: Spec, band: Rect, place: 'top' | 'middle', measure: SlideShaper): SlideText | null {
  const { shaper } = measure;
  const width = band.w - outlineOf(style, spec) * 2;
  const widest = Math.max(...text.split('\n').flatMap(breakPieces).map((piece) => shaper.shape(piece.trimEnd(), spec).width), 0);
  if (widest > width) return null;
  const { lines } = shaper.wrap(text, spec, width);
  if (!placeLines(lines, style, spec, band, place, measure)) return null;
  // Lines of similar length read better than a full line followed by one word. The number of lines stays the same.
  let low = Math.ceil(Math.max(widest, width * 0.4));
  let high = Math.floor(width);
  while (lines.length > 1 && low < high) {
    const middle = (low + high) >> 1;
    if (shaper.wrap(text, spec, middle).lines.length > lines.length) low = middle + 1;
    else high = middle;
  }
  const even = high >= widest ? shaper.wrap(text, spec, high).lines : lines;
  return placeLines(even.length === lines.length ? even : lines, style, spec, band, place, measure);
}

/** The text at the smallest size, although it does not fit. */
function squeeze(text: string, style: TextStyle, spec: Spec, band: Rect, place: 'top' | 'middle', measure: SlideShaper): SlideText {
  const { shaper } = measure;
  // A little narrower than the band, so letters that lean out of their space stay inside too.
  const width = Math.max(1, band.w - outlineOf(style, spec) * 2 - spec.size * 0.2);
  const all = shaper.wrap(text, spec, width).lines;
  for (let count = all.length; count > 0; count--) {
    const lines = all.slice(0, count);
    if (count < all.length) lines[count - 1] = shorten(lines[count - 1]!.text, spec, width, shaper);
    const placed = placeLines(lines, style, spec, band, place, measure);
    if (placed) return { ...placed, fits: false };
  }
  return { lines: [], spec, outline: 0, box: null, band, fits: false };
}
function shorten(text: string, spec: Spec, width: number, shaper: Shaper): Line {
  let cut = [...text];
  while (cut.length && shaper.shape(`${cut.join('').trimEnd()}…`, spec).width > width) cut = cut.slice(0, -1);
  return shaper.shape(`${cut.join('').trimEnd()}…`, spec);
}

/** Puts lines into the band, or returns null when any of them would reach out of it. */
function placeLines(lines: Line[], style: TextStyle, spec: Spec, band: Rect, place: 'top' | 'middle', measure: SlideShaper): SlideText | null {
  const outline = outlineOf(style, spec);
  const step = spec.size * style.lineHeight;
  const inks = lines.map((line) => measure.ink(line, spec));
  // Capitals and descenders count even where a line has none, so the text does not jump up and down while typing.
  const usual = measure.ink(measure.shaper.shape('Hp', spec), spec);
  const top = Math.min(-usual.up, ...inks.map((ink, i) => i * step - ink.up));
  const bottom = Math.max((lines.length - 1) * step + usual.down, ...inks.map((ink, i) => i * step + ink.down));
  const height = bottom - top + outline * 2;
  const width = Math.max(...inks.map((ink) => ink.left + ink.right)) + outline * 2;
  if (height > band.h || width > band.w) return null;
  const y = band.y + (place === 'top' ? 0 : (band.h - height) / 2);
  const x = style.align === 'left' ? band.x : band.x + (band.w - width) / 2;
  return {
    lines: lines.map((line, i) => {
      const ink = inks[i]!;
      const start = style.align === 'left' ? band.x + outline : band.x + (band.w - ink.left - ink.right) / 2;
      return { line, x: start + ink.left, baseline: y + outline - top + i * step };
    }),
    spec, outline, band, fits: true, box: { x, y, w: width, h: height },
  };
}
