import type { Project } from '../../model/types';
import { ISLAND, SCREEN, STATUS, TYPE } from '../ios-metrics';
import { weightOf } from '../layout';
import type { AnyCtx, Shaper } from '../text';
import { clockAt, type Timeline } from '../timeline';
import { addRoundRect, capBaseline, circle, drawLine, fade, roundRect } from './primitives';

export function drawStatusBar(
  ctx: AnyCtx, shaper: Shaper, project: Project, timeline: Timeline, t: number, ink: string, breadcrumb = 0,
): void {
  const s = project.phone.status;
  const cy = STATUS.centerY;
  const time = clockAt(timeline.clock, t);
  const spec = { size: STATUS.timeSize, weight: weightOf(project, STATUS.timeWeight) };
  const line = shaper.shape(time, spec);
  drawLine(ctx, shaper.fonts, line, STATUS.timeCenterX - line.width / 2, capBaseline(cy, spec.size), spec, ink);

  if (breadcrumb > 0) {
    const small = { size: STATUS.breadcrumbSize, weight: weightOf(project, 400) };
    const color = fade(ink, breadcrumb);
    const y = STATUS.breadcrumbY;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(STATUS.breadcrumbX, y);
    ctx.lineTo(STATUS.breadcrumbX + 6, y - 3.8);
    ctx.lineTo(STATUS.breadcrumbX + 6, y + 3.8);
    ctx.closePath();
    ctx.fill();
    drawLine(ctx, shaper.fonts, shaper.shape('Messages', small), STATUS.breadcrumbX + 9, capBaseline(y, small.size), small, color);
  }

  // Signal
  const bar = STATUS.signalW * 0.171;
  const pitch = (STATUS.signalW - bar) / 3;
  for (let i = 0; i < 4; i++) {
    const h = STATUS.signalH * [0.36, 0.55, 0.77, 1][i]!;
    ctx.fillStyle = i < s.signal ? ink : fade(ink, 0.28);
    roundRect(ctx, STATUS.signalX + i * pitch, cy + STATUS.signalH / 2 - h, bar, h, 1.2);
    ctx.fill();
  }

  // Wi-Fi, or 5G when it is off
  if (s.wifi) {
    const x = STATUS.wifiX + STATUS.wifiW / 2;
    const bottom = cy + STATUS.wifiH / 2;
    const half = Math.PI * 0.251;
    const unit = STATUS.wifiH / 12.3;
    ctx.fillStyle = ink;
    for (const [outer, inner] of [[12.1, 9.3], [7.9, 5.1]] as const) {
      ctx.beginPath();
      ctx.arc(x, bottom, outer * unit, -Math.PI / 2 - half, -Math.PI / 2 + half);
      ctx.arc(x, bottom, inner * unit, -Math.PI / 2 + half, -Math.PI / 2 - half, true);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(x, bottom);
    ctx.arc(x, bottom, 3.8 * unit, -Math.PI / 2 - half, -Math.PI / 2 + half);
    ctx.closePath();
    ctx.fill();
  } else if (s.signal > 0) {
    const small = { size: 13, weight: weightOf(project, 600) };
    drawLine(ctx, shaper.fonts, shaper.shape('5G', small), STATUS.wifiX - 0.5, capBaseline(cy, small.size), small, ink);
  }

  drawBattery(ctx, shaper, project, ink);
}

function drawBattery(ctx: AnyCtx, shaper: Shaper, project: Project, ink: string): void {
  const s = project.phone.status;
  const { batteryX: x, batteryW: w, batteryH: h, batteryRadius: r } = STATUS;
  const y = STATUS.centerY - h / 2;
  const level = Math.max(0, Math.min(100, s.battery)) / 100;
  const color = s.charging ? STATUS.chargingGreen : s.battery <= STATUS.lowLevel ? STATUS.lowRed : ink;
  ctx.fillStyle = fade(ink, 0.36);
  ctx.beginPath();
  ctx.arc(x + w + 1, STATUS.centerY, 2.1, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fill();

  if (s.showPercent || s.charging) {
    // Filled style, with the level or the charging bolt inside.
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = fade(ink, 0.36);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * level, h);
    ctx.restore();
    const text = s.showPercent ? String(Math.round(s.battery)) : '';
    const inside = ink === '#FFFFFF' && color === ink ? '#000000' : '#FFFFFF';
    const spec = { size: 11, weight: 700 };
    const line = shaper.shape(text, spec);
    const bolt = s.charging ? 5.4 : 0;
    const start = x + (w - line.width - (text && bolt ? bolt + 1 : bolt)) / 2;
    if (text) drawLine(ctx, shaper.fonts, line, start, capBaseline(STATUS.centerY, spec.size), spec, inside);
    if (s.charging) {
      const bx = text ? start + line.width + 1 + bolt / 2 : x + w / 2;
      ctx.fillStyle = inside;
      ctx.beginPath();
      for (const [px, py] of [[1, -4.6], [-2.9, 0.7], [-0.3, 0.7], [-1, 4.6], [2.9, -0.8], [0.4, -0.8]] as const) ctx.lineTo(bx + px, STATUS.centerY + py);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  ctx.strokeStyle = fade(ink, 0.36);
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5);
  ctx.stroke();
  ctx.fillStyle = color;
  roundRect(ctx, x + 2, y + 2, Math.max(2.5, (w - 4) * level), h - 4, r - 1.8);
  ctx.fill();
}

export function drawIsland(ctx: AnyCtx): void {
  const x = (SCREEN.w - ISLAND.w) / 2;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  addRoundRect(ctx, x, ISLAND.y, ISLAND.w, ISLAND.h, ISLAND.h / 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(28,34,74,0.55)';
  circle(ctx, x + ISLAND.w - ISLAND.h / 2, ISLAND.y + ISLAND.h / 2, 4.6);
  ctx.fill();
}

export const ascentOf = (size: number): number => size * TYPE.ascent;
