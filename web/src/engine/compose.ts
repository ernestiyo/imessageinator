import type { Project } from '../model/types';
import { BODY, SCREEN, SCREEN_PX } from './ios-metrics';
import { renderFrame, type RenderEnv } from './render';
import { capBaseline, drawCover, drawLine, roundRect, scratch, type AnyCanvas } from './render/primitives';
import type { AnyCtx, Shaper } from './text';

export interface Size { w: number; h: number }

const even = (n: number) => Math.round(n / 2) * 2;
export const BODY_PAD = BODY.bezel + BODY.rim;
/** Phone size in points, with the body around it when that is on. */
export const phoneSize = (p: Project): Size =>
  (p.phone.frame === 'body' ? { w: SCREEN.w + BODY_PAD * 2, h: SCREEN.h + BODY_PAD * 2 } : { w: SCREEN.w, h: SCREEN.h });

export function outputSize(project: Project): Size {
  if (project.export.size === '9:16') return { w: 1080, h: 1920 };
  const phone = phoneSize(project);
  return { w: 1080, h: even((1080 * phone.h) / phone.w) };
}

/** Our own drawing of a phone body: a plain metal rim and an even black bezel, no buttons or logos. */
export function drawBody(ctx: AnyCtx, x: number, y: number, k: number): void {
  const w = (SCREEN.w + BODY_PAD * 2) * k;
  const h = (SCREEN.h + BODY_PAD * 2) * k;
  const metal = ctx.createLinearGradient(x, y, x + w, y);
  for (const [at, color] of [[0, '#8E9096'], [0.012, '#D9DBE0'], [0.03, '#A3A5AB'], [0.5, '#C2C4CA'], [0.97, '#A3A5AB'], [0.988, '#D9DBE0'], [1, '#85878D']] as const) metal.addColorStop(at, color);
  ctx.fillStyle = metal;
  roundRect(ctx, x, y, w, h, (BODY.screenRadius + BODY_PAD) * k);
  ctx.fill();
  const rim = BODY.rim * k;
  ctx.fillStyle = '#2A2B2E';
  roundRect(ctx, x + rim * 0.72, y + rim * 0.72, w - rim * 1.44, h - rim * 1.44, (BODY.screenRadius + BODY.bezel + BODY.rim * 0.28) * k);
  ctx.fill();
  ctx.fillStyle = '#000000';
  roundRect(ctx, x + rim, y + rim, w - rim * 2, h - rim * 2, (BODY.screenRadius + BODY.bezel) * k);
  ctx.fill();
}

function drawFill(ctx: AnyCtx, project: Project, env: RenderEnv, screen: AnyCanvas, size: Size): void {
  const { fill } = project.export;
  if (fill.kind === 'color') {
    ctx.fillStyle = fill.color;
    ctx.fillRect(0, 0, size.w, size.h);
    return;
  }
  // The chat's background photo when there is one, otherwise the phone screen itself.
  const photo = project.phone.background ? env.images.get(project.phone.background)?.image : undefined;
  const small = scratch('fill', 54, 96);
  drawCover(small.ctx, photo ?? screen, 0, 0, 54, 96);
  const tiny = scratch('fill2', 14, 24);
  tiny.ctx.drawImage(small.canvas, 0, 0, 14, 24);
  small.ctx.drawImage(tiny.canvas, 0, 0, 54, 96);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small.canvas, 1, 1, 52, 94, 0, 0, size.w, size.h);
  ctx.fillStyle = project.appearance === 'dark' ? 'rgba(0,0,0,0.30)' : 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 0, size.w, size.h);
}

/** Black or white, whichever reads better on a hex colour. */
export function inkOn(color: string): string {
  const n = parseInt(color.replace('#', ''), 16);
  const luma = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return luma > 0.6 ? '#14102B' : '#FFFFFF';
}

const TITLE = { size: 58, weight: 700, top: 84, side: 90, gap: 48, bottom: 56, maxLines: 3 };

export interface Placement { x: number; y: number; k: number; titleTop: number }

/** Where the phone goes in the output frame. `k` is output pixels per point. */
export function placePhone(project: Project, size: Size, shaper: Shaper, phoneOnly = false): Placement {
  const phone = phoneSize(project);
  const body = project.phone.frame === 'body';
  const title = project.export.size === '9:16' ? project.export.title.trim() : '';
  if (phoneOnly || project.export.size === 'original') return { x: 0, y: 0, k: size.w / phone.w, titleTop: 0 };
  if (!title) {
    const pad = body ? 40 : 0;
    const k = Math.min((size.h - pad * 2) / phone.h, (size.w - pad * 2) / phone.w);
    return { x: (size.w - phone.w * k) / 2, y: (size.h - phone.h * k) / 2, k, titleTop: 0 };
  }
  const lines = Math.min(TITLE.maxLines, shaper.wrap(title, TITLE, size.w - TITLE.side * 2).lines.length);
  const top = TITLE.top + lines * TITLE.size * 1.193 + TITLE.gap;
  const k = (size.h - top - TITLE.bottom) / phone.h;
  return { x: (size.w - phone.w * k) / 2, y: top, k, titleTop: TITLE.top };
}

/** Draws one finished video frame: fill, title, phone body and the phone screen. `phoneOnly` leaves the surroundings clear. */
export function composeFrame(ctx: AnyCtx, project: Project, t: number, env: RenderEnv, size: Size, phoneOnly = false): void {
  const screen = scratch('screen', SCREEN_PX.w, SCREEN_PX.h);
  renderFrame(screen.ctx, project, t, env);
  const place = placePhone(project, size, env.shaper, phoneOnly);
  const body = project.phone.frame === 'body';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (phoneOnly) ctx.clearRect(0, 0, size.w, size.h);
  else drawFill(ctx, project, env, screen.canvas, size);

  if (place.titleTop > 0) {
    const ink = project.export.fill.kind === 'color' ? inkOn(project.export.fill.color) : '#FFFFFF';
    const block = env.shaper.wrap(project.export.title.trim(), TITLE, size.w - TITLE.side * 2);
    block.lines.slice(0, TITLE.maxLines).forEach((line, i) => {
      drawLine(ctx, env.shaper.fonts, line, (size.w - line.width) / 2, capBaseline(place.titleTop + (i + 0.5) * block.lineHeight, TITLE.size), TITLE, ink);
    });
  }
  let { x, y } = place;
  if (body) {
    drawBody(ctx, x, y, place.k);
    x += BODY_PAD * place.k;
    y += BODY_PAD * place.k;
  }
  const w = SCREEN.w * place.k;
  const h = SCREEN.h * place.k;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (body || place.titleTop > 0) {
    roundRect(ctx, x, y, w, h, (body ? BODY.screenRadius : 40) * place.k);
    ctx.clip();
  }
  ctx.drawImage(screen.canvas, x, y, w, h);
  ctx.restore();
}
