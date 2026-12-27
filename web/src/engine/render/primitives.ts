import { SCREEN, SCREEN_PX, TYPE } from '../ios-metrics';
import { fontString, graphemes, prepareText, trackingOf, type AnyCtx, type Block, type FontSet, type Line, type Spec } from '../text';

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type Picture = ImageBitmap | HTMLCanvasElement | OffscreenCanvas;
export interface Surface { canvas: AnyCanvas; ctx: AnyCtx }

export function createSurface(w: number, h: number): Surface {
  let canvas: AnyCanvas;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
  } else canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d') as AnyCtx | null;
  if (!ctx) throw new Error('This browser could not create a 2D canvas.');
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

const surfaces = new Map<string, Surface>();
/** A reusable full-size scratch canvas. */
export function scratch(name: string, w: number, h: number): Surface {
  const key = `${name}:${w}x${h}`;
  let s = surfaces.get(key);
  if (!s) { s = createSurface(w, h); surfaces.set(key, s); }
  return s;
}

/* ----------------------------------------------------------------- paths */

export function roundRect(ctx: AnyCtx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  addRoundRect(ctx, x, y, w, h, k);
}
export function addRoundRect(ctx: AnyCtx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function circle(ctx: AnyCtx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

/** Runs `draw` with only the outside of the given shape visible. */
export function outside(ctx: AnyCtx, shape: () => void, draw: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(-50, -50, SCREEN.w + 100, SCREEN.h + 100);
  shape();
  ctx.clip('evenodd');
  draw();
  ctx.restore();
}

/* ------------------------------------------------------------------ text */

export function drawLine(ctx: AnyCtx, fonts: FontSet, line: Line, x: number, baseline: number, spec: Spec, color: string): void {
  const tracking = trackingOf(fonts, spec);
  const native = Reflect.has(ctx, 'letterSpacing');
  prepareText(ctx);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  let cx = x;
  for (const run of line.runs) {
    ctx.font = fontString(fonts, spec, run.emoji);
    if (native) {
      ctx.letterSpacing = `${tracking}px`;
      ctx.fillText(run.text, cx, baseline);
    } else {
      // Browsers without canvas letterSpacing: place each character, keeping the font's kerning.
      let prefix = '';
      graphemes(run.text).forEach((g, i) => {
        ctx.fillText(g, cx + ctx.measureText(prefix + g).width - ctx.measureText(g).width + tracking * i, baseline);
        prefix += g;
      });
    }
    cx += run.width;
  }
  if (native) ctx.letterSpacing = '0px';
}

export function drawBlock(ctx: AnyCtx, fonts: FontSet, block: Block, x: number, top: number, spec: Spec, color: string): void {
  block.lines.forEach((line, i) => drawLine(ctx, fonts, line, x, top + i * block.lineHeight + spec.size * TYPE.ascent, spec, color));
}

/** Baseline that centres capital letters on `centerY`. */
export const capBaseline = (centerY: number, size: number): number => centerY + (size * TYPE.capHeight) / 2;

/* ------------------------------------------------------------------ blur */

/**
 * Blurs what is already on the canvas inside a rectangle (points) and paints it back.
 * It scales down and up instead of using ctx.filter, which Safari does not support.
 * The context must be at the plain 3× transform.
 */
export function blurBehind(ctx: AnyCtx, x: number, y: number, w: number, h: number, strength: 1 | 2 | 3 = 2): void {
  const s = SCREEN.scale;
  const pad = 12;
  const x0 = Math.max(0, Math.floor((x - pad) * s));
  const y0 = Math.max(0, Math.floor((y - pad) * s));
  const x1 = Math.min(SCREEN_PX.w, Math.ceil((x + w + pad) * s));
  const y1 = Math.min(SCREEN_PX.h, Math.ceil((y + h + pad) * s));
  if (x1 <= x0 || y1 <= y0) return;
  const pw = x1 - x0;
  const ph = y1 - y0;
  const steps = strength === 1 ? [4, 8] : strength === 2 ? [4, 8, 16] : [4, 8, 16, 32];
  const levels = steps.map((d) => ({
    surface: scratch(`blur${d}`, Math.ceil(SCREEN_PX.w / d) + 2, Math.ceil(SCREEN_PX.h / d) + 2),
    w: Math.max(1, Math.round(pw / d)), h: Math.max(1, Math.round(ph / d)),
  }));
  let from: { canvas: CanvasImageSource; x: number; y: number; w: number; h: number } = { canvas: ctx.canvas, x: x0, y: y0, w: pw, h: ph };
  const paint = (level: (typeof levels)[number]) => {
    const c = level.surface.ctx;
    c.globalCompositeOperation = 'copy';
    c.drawImage(from.canvas, from.x, from.y, from.w, from.h, 0, 0, level.w, level.h);
    from = { canvas: level.surface.canvas, x: 0, y: 0, w: level.w, h: level.h };
  };
  levels.forEach(paint);
  // On the way up each level is the mean of four shifted copies, which hides the pixel grid.
  for (let i = levels.length - 2; i >= 0; i--) {
    const level = levels[i]!;
    const c = level.surface.ctx;
    const source = from;
    const shift = (level.w / source.w) * 0.6;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([dx, dy], n) => {
      c.globalCompositeOperation = n ? 'source-over' : 'copy';
      c.globalAlpha = 1 / (n + 1);
      c.drawImage(source.canvas, 0, 0, source.w, source.h, dx! * shift, dy! * shift, level.w, level.h);
    });
    c.globalAlpha = 1;
    from = { canvas: level.surface.canvas, x: 0, y: 0, w: level.w, h: level.h };
  }
  ctx.drawImage(from.canvas, from.x, from.y, from.w, from.h, x0 / s, y0 / s, pw / s, ph / s);
}

/* ----------------------------------------------------------------- glass */

export interface GlassStyle { fill: string; edge: string; shadow: string; blur?: 1 | 2 | 3 }

/** Liquid Glass shape: soft shadow, blurred backdrop, tint and a bright rim. */
export function glass(ctx: AnyCtx, x: number, y: number, w: number, h: number, r: number, style: GlassStyle): void {
  const shape = () => addRoundRect(ctx, x, y, w, h, Math.min(r, w / 2, h / 2));
  outside(ctx, shape, () => {
    ctx.shadowColor = style.shadow;
    ctx.shadowBlur = 16 * SCREEN.scale;
    ctx.shadowOffsetY = 3 * SCREEN.scale;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    shape();
    ctx.fill();
  });
  ctx.save();
  ctx.beginPath();
  shape();
  ctx.clip();
  blurBehind(ctx, x, y, w, h, style.blur ?? 2);
  ctx.fillStyle = style.fill;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  const rim = ctx.createLinearGradient(x, y, x + Math.min(w, h * 1.4), y + h);
  rim.addColorStop(0, style.edge);
  rim.addColorStop(0.45, fade(style.edge, 0.35));
  rim.addColorStop(1, style.edge);
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = rim;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5);
  ctx.stroke();
  ctx.restore();
}

/** Multiplies the alpha of an rgb/rgba/hex colour. */
export function fade(color: string, k: number): string {
  const m = /^rgba?\(([^)]+)\)$/.exec(color);
  if (m) {
    const [r, g, b, a = '1'] = m[1]!.split(',').map((v) => v.trim());
    return `rgba(${r},${g},${b},${Number(a) * k})`;
  }
  const hex = color.replace('#', '');
  const n = parseInt(hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${k})`;
}

/** Draws a picture so it covers the rectangle, like CSS object-fit: cover. */
export function drawCover(ctx: AnyCtx, image: Picture, x: number, y: number, w: number, h: number): void {
  const k = Math.max(w / image.width, h / image.height);
  const sw = w / k;
  const sh = h / k;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}
