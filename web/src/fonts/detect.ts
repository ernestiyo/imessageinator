import type { AnyCtx } from '../engine/text';
import { prepareText } from '../engine/text';
import { createSurface } from '../engine/render/primitives';

const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', '-apple-system']);
export const quote = (family: string): string => (GENERIC.has(family) ? family : `"${family.replace(/["\\]/g, '')}"`);

let shared: AnyCtx | null = null;
const context = (): AnyCtx => (shared ??= createSurface(8, 8).ctx);

export function measure(font: string, text: string): number {
  const ctx = context();
  prepareText(ctx);
  ctx.font = font;
  return ctx.measureText(text).width;
}

export function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const hints = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? '';
  return /mac|iphone|ipad|ios/i.test(`${hints} ${navigator.platform} ${navigator.userAgent}`);
}

const PROBE = 'mmmWWWlli 0123 Rag@&';
/** True when the browser really uses this family: text measures differently from the plain fallbacks. */
export function isInstalled(family: string): boolean {
  if (family === 'sans-serif') return true;
  return ['monospace', 'serif'].some((base) => Math.abs(measure(`72px ${quote(family)}, ${base}`, PROBE) - measure(`72px ${base}`, PROBE)) > 0.5);
}

/**
 * Safari and Chrome on Apple devices may space the system font themselves. SF is drawn the same up to 17 pt,
 * so if letters get closer between 12 pt (tracking 0) and 17 pt (−0.43), the browser already tracks it.
 */
export function tracksItself(family: string): boolean {
  const letters = 'n'.repeat(20);
  const per = (size: number) => measure(`${size}px ${quote(family)}`, letters) / size / 20;
  return per(17) - per(12) < -0.012;
}

export interface EmojiSample { blank: boolean; colorful: boolean; pixels: Uint8ClampedArray }

export function sampleEmoji(family: string, emoji = '😀'): EmojiSample {
  const { ctx } = createSurface(64, 64);
  ctx.font = `48px ${family}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000000';
  ctx.fillText(emoji, 2, 48);
  const pixels = ctx.getImageData(0, 0, 64, 64).data;
  let inked = 0;
  let vivid = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! < 40) continue;
    inked++;
    if (Math.max(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!) - Math.min(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!) > 50) vivid++;
  }
  return { blank: inked < 60, colorful: vivid > inked * 0.2 && vivid > 60, pixels };
}

export function samePixels(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 12) diff++;
  return diff < a.length * 0.01;
}

/** Apple Color Emoji: always there on Apple devices; elsewhere it must change how an emoji is drawn. */
export function hasSystemEmoji(family: string): boolean {
  if (isApplePlatform() && family === 'Apple Color Emoji') return true;
  const named = sampleEmoji(`${quote(family)}, sans-serif`);
  return named.colorful && !samePixels(named.pixels, sampleEmoji('sans-serif').pixels);
}
