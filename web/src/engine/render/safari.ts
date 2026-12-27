import { clamp01 } from '../ease';
import { SAFARI, SCREEN, palette } from '../ios-metrics';
import { weightOf } from '../layout';
import { graphemes, type Spec } from '../text';
import type { QrPart } from '../timeline';
import type { Draw } from './env';
import { drawIcon } from './icons';
import { capBaseline, drawLine, glass, roundRect, type GlassStyle } from './primitives';
import { drawStatusBar } from './statusbar';
import { linkLabel } from './viewer';

/** Page load as Safari shows it: a quick start that slows down and never finishes. */
export const loadProgress = (since: number): number => (since <= 0 ? 0.04 : Math.min(0.92, 0.1 + 0.62 * (1 - Math.exp(-since * 1.5)) + 0.06 * since));

/** Safari with a blank page that is still loading. */
export function drawSafari(d: Draw, qr: QrPart, breadcrumb = 1): void {
  const { ctx, project, env, t } = d;
  const { shaper } = env;
  const dark = project.appearance === 'dark';
  const pal = palette(project.appearance);
  const ink = dark ? '#FFFFFF' : '#000000';
  ctx.fillStyle = pal.safariPage;
  ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);

  const style: GlassStyle = { fill: pal.glassFill, edge: pal.glassEdge, shadow: dark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.13)' };
  const { h, margin, gap } = SAFARI;
  const y = SCREEN.h - SAFARI.bottom - h;
  const cy = y + h / 2;
  glass(ctx, margin, y, h, h, h / 2, style);
  drawIcon(ctx, 'chevronLeft', margin + h / 2 - 1.4, cy, ink, 0.95);
  const right = SCREEN.w - margin - h;
  glass(ctx, right, y, h, h, h / 2, style);
  drawIcon(ctx, 'ellipsis', right + h / 2, cy, ink);

  const ax = margin + h + gap;
  const aw = right - gap - ax;
  glass(ctx, ax, y, aw, h, h / 2, style);
  drawIcon(ctx, 'pageMenu', ax + SAFARI.menuIconX, cy, ink);
  drawIcon(ctx, 'stop', ax + aw - SAFARI.stopIconX, cy, ink);
  let spec: Spec = { size: SAFARI.textSize, weight: weightOf(project, SAFARI.textWeight) };
  const room = aw - SAFARI.textLeft - SAFARI.textRight;
  let line = shaper.shape(linkLabel(qr), spec);
  if (line.width > room) {
    // A long address shrinks a little, then loses its start, so the end of the domain stays readable.
    spec = { ...spec, size: spec.size * Math.max(SAFARI.textMinScale, room / line.width - 0.005) };
    const list = graphemes(line.text);
    line = shaper.shape(line.text, spec);
    while (list.length > 1 && line.width > room) { list.shift(); line = shaper.shape(`…${list.join('')}`, spec); }
  }
  drawLine(ctx, shaper.fonts, line, ax + Math.max(SAFARI.textLeft, (aw - line.width) / 2), capBaseline(cy, spec.size), spec, ink);

  // Loading bar along the bottom edge of the address bar
  ctx.save();
  roundRect(ctx, ax, y, aw, h, h / 2);
  ctx.clip();
  ctx.fillStyle = pal.tint;
  ctx.globalAlpha *= clamp01((t - qr.safariStart) / 0.2);
  ctx.fillRect(ax, y + h - SAFARI.progressH, aw * loadProgress(t - qr.safariStart), SAFARI.progressH);
  ctx.restore();
  drawStatusBar(ctx, shaper, project, d.scene.timeline, t, ink, breadcrumb);
}
