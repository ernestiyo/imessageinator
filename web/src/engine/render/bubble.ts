import type { Reaction } from '../../model/types';
import { CHAT, SCREEN, TAPBACK, TYPING_BUBBLE } from '../ios-metrics';
import type { AnyCtx, FontSet, Shaper } from '../text';
import { addRoundRect, circle, drawLine, outside } from './primitives';

/** Bubble outline. The tail hangs from the bottom corner on the sender's side. */
export function bubblePath(ctx: AnyCtx, x: number, y: number, w: number, h: number, tail: 'none' | 'left' | 'right'): void {
  const r = Math.min(CHAT.radius, h / 2, w / 2);
  if (tail === 'none') { addRoundRect(ctx, x, y, w, h, r); return; }
  // Drawn for a right-hand tail and mirrored for the left.
  const X = (dx: number) => (tail === 'right' ? x + w + dx : x - dx);
  const b = y + h;
  const { arcDeg, tipX, tipY, joinX } = CHAT.tail;
  const a = (arcDeg * Math.PI) / 180;
  const k = (4 / 3) * Math.tan(a / 4) * r;
  const px = -r + r * Math.cos(a);
  const py = -r + r * Math.sin(a);
  ctx.moveTo(X(-w + r), y);
  ctx.lineTo(X(-r), y);
  ctx.arcTo(X(0), y, X(0), y + r, r);
  ctx.lineTo(X(0), b - r);
  ctx.bezierCurveTo(X(0), b - r + k, X(px + k * Math.sin(a)), b + py - k * Math.cos(a), X(px), b + py);
  ctx.bezierCurveTo(X(px - 1.5), b + py + 1.5, X(-tipX - 2.6), b + tipY - 3.2, X(-tipX - 0.2), b + tipY - 0.9);
  ctx.quadraticCurveTo(X(-tipX + 0.4), b + tipY, X(-tipX - 1), b + tipY);
  ctx.bezierCurveTo(X(-tipX - 5), b + tipY - 0.4, X(-joinX + 4.4), b, X(-joinX), b);
  ctx.lineTo(X(-w + r), b);
  ctx.arcTo(X(-w), b, X(-w), b - r, r);
  ctx.lineTo(X(-w), y + r);
  ctx.arcTo(X(-w), y, X(-w + r), y, r);
  ctx.closePath();
}

/** Centre of a tapback, on the corner away from the sender's side of the bubble. */
export function tapbackCenter(x: number, y: number, w: number, mine: boolean): { x: number; y: number; side: 1 | -1 } {
  return mine ? { x: x - TAPBACK.dx, y: y + TAPBACK.dy, side: -1 } : { x: x + w + TAPBACK.dx, y: y + TAPBACK.dy, side: 1 };
}

/** Clips out a thin ring around the tapback, so the bubble shows iOS's notch. */
export function withTapbackNotch(ctx: AnyCtx, center: { x: number; y: number; side: 1 | -1 } | null, scale: number, draw: () => void): void {
  if (!center || scale <= 0) { draw(); return; }
  const r = (TAPBACK.size / 2 + TAPBACK.ring) * scale;
  outside(ctx, () => { ctx.moveTo(center.x + r, center.y); ctx.arc(center.x, center.y, r, 0, Math.PI * 2); }, draw);
}

export function drawTapback(
  ctx: AnyCtx, shaper: Shaper, reaction: Reaction, center: { x: number; y: number; side: 1 | -1 }, scale: number, fill: string, ours: boolean,
): void {
  if (scale <= 0) return;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.scale(scale, scale);
  ctx.fillStyle = fill;
  for (const [x, y, r] of [
    [0, 0, TAPBACK.size / 2],
    [TAPBACK.puff1.x * center.side, TAPBACK.puff1.y, TAPBACK.puff1.r],
    [TAPBACK.puff2.x * center.side, TAPBACK.puff2.y, TAPBACK.puff2.r],
  ] as const) { circle(ctx, x, y, r); ctx.fill(); }
  drawReaction(ctx, shaper, reaction, ours);
  ctx.restore();
}

/** Letter glyphs are coloured on their grey tapback and white on ours: colours on blue, estimate, verify. */
function drawReaction(ctx: AnyCtx, shaper: Shaper, reaction: Reaction, ours: boolean): void {
  const fonts: FontSet = shaper.fonts;
  const emoji = { heart: '❤️', thumbsUp: '👍', thumbsDown: '👎', emoji: reaction.emoji?.trim() || '❤️' };
  if (reaction.kind in emoji) {
    const spec = { size: TAPBACK.emojiSize, weight: 400 };
    const line = shaper.shape(emoji[reaction.kind as keyof typeof emoji], spec);
    drawLine(ctx, fonts, line, -line.width / 2, spec.size * 0.36, spec, '#000000');
    return;
  }
  const bold = (text: string, size: number, x: number, y: number, color: string) => {
    const spec = { size, weight: 800 };
    const line = shaper.shape(text, spec);
    drawLine(ctx, fonts, line, x - line.width / 2, y, spec, ours ? '#FFFFFF' : color);
  };
  if (reaction.kind === 'haha') {
    bold('HA', 10.5, -2, -0.6, '#FFC53D');
    bold('HA', 10.5, 2.4, 9, '#4FC3FF');
  } else if (reaction.kind === 'exclaim') bold('!!', 21, 0, 7.4, '#FF453A');
  else bold('?', 21, 0, 7.4, '#BF5AF2');
}

export function drawTypingBubble(ctx: AnyCtx, x: number, y: number, t: number, fill: string, low: string, high: string): void {
  const { w, h, dotR, dotX, puff1, puff2 } = TYPING_BUBBLE;
  ctx.fillStyle = fill;
  ctx.beginPath();
  addRoundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  for (const p of [puff1, puff2]) { circle(ctx, x + p.x, y + h + p.y, p.r); ctx.fill(); }
  dotX.forEach((dx, i) => {
    // Each dot darkens in turn. Period and spread: estimate, verify against a screen recording.
    const wave = (1 + Math.cos(((t / 1.3 - i * 0.17) % 1) * Math.PI * 2)) / 2;
    ctx.fillStyle = low;
    circle(ctx, x + dx, y + h / 2, dotR);
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= wave ** 2;
    ctx.fillStyle = high;
    circle(ctx, x + dx, y + h / 2, dotR);
    ctx.fill();
    ctx.restore();
  });
}

/** Sent bubbles share one gradient fixed to the screen. [R1] */
export function sentFill(ctx: AnyCtx, colors: readonly [string, string]): CanvasGradient {
  const g = ctx.createLinearGradient(0, 0, 0, SCREEN.h * 0.83);
  g.addColorStop(0, colors[0]);
  g.addColorStop(1, colors[1]);
  return g;
}
