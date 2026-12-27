import type { Participant } from '../../model/types';
import type { AnyCtx } from '../text';
import type { RenderEnv } from './env';
import { capBaseline, circle, drawCover, drawLine } from './primitives';

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const first = words[0]?.match(/[\p{L}\p{N}]/u)?.[0] ?? '';
  const last = words.length > 1 ? words[words.length - 1]!.match(/[\p{L}\p{N}]/u)?.[0] ?? '' : '';
  return (first + last).toUpperCase();
}

export function drawAvatar(ctx: AnyCtx, env: RenderEnv, who: Pick<Participant, 'name' | 'avatar'>, x: number, y: number, size: number): void {
  const r = size / 2;
  const photo = who.avatar ? env.images.get(who.avatar) : undefined;
  ctx.save();
  circle(ctx, x + r, y + r, r);
  ctx.clip();
  if (photo) drawCover(ctx, photo.image, x, y, size, size);
  else {
    // Sampled from an iOS 26 device capture (Tom's Guide, "Unknown Senders").
    const g = ctx.createLinearGradient(0, y, 0, y + size);
    g.addColorStop(0, '#A5C0DB');
    g.addColorStop(1, '#737CBB');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    const text = initialsOf(who.name);
    if (text) {
      const spec = { size: size * (text.length > 1 ? 0.42 : 0.5), weight: 600 };
      const line = env.shaper.shape(text, spec);
      drawLine(ctx, env.shaper.fonts, line, x + r - line.width / 2, capBaseline(y + r, spec.size), spec, '#FFFFFF');
    } else {
      ctx.fillStyle = '#FFFFFF';
      circle(ctx, x + r, y + size * 0.39, size * 0.17);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + r, y + size * 0.86, size * 0.32, size * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Up to four faces inside one circle, for a group without its own photo. [R1] typing cluster */
export function drawCluster(ctx: AnyCtx, env: RenderEnv, people: Participant[], x: number, y: number, size: number, fill: string): void {
  if (people.length <= 1) { drawAvatar(ctx, env, people[0] ?? { name: '', avatar: null }, x, y, size); return; }
  ctx.fillStyle = fill;
  circle(ctx, x + size / 2, y + size / 2, size / 2);
  ctx.fill();
  const spots = people.length === 2
    ? [[0.36, 0.36, 0.5], [0.7, 0.7, 0.34]]
    : people.length === 3
      ? [[0.36, 0.35, 0.48], [0.76, 0.58, 0.36], [0.42, 0.79, 0.28]]
      : [[0.33, 0.33, 0.42], [0.72, 0.4, 0.3], [0.63, 0.74, 0.32], [0.28, 0.73, 0.24]];
  spots.forEach(([cx, cy, s], i) => {
    const d = size * s!;
    drawAvatar(ctx, env, people[i]!, x + size * cx! - d / 2, y + size * cy! - d / 2, d);
  });
}
