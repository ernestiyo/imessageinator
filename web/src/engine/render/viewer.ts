import { domainOf, participantOf } from '../../model/defaults';
import { clamp01, easeOut, lerp, pop, spring } from '../ease';
import { CHAT, MENU, SCREEN, VIEWER, palette } from '../ios-metrics';
import { weightOf } from '../layout';
import { graphemes } from '../text';
import { MENU_ROWS, clockAt, type QrPart, type Rect } from '../timeline';
import { drawPhoto } from './chat';
import type { Draw } from './env';
import { drawIcon, type IconName } from './icons';
import { capBaseline, circle, drawLine, fade, glass, outside, roundRect, addRoundRect, type GlassStyle } from './primitives';

const between = (a: Rect, b: Rect, p: number): Rect => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) });
export const linkLabel = (qr: QrPart): string => domainOf(qr.link) || 'example.com';

/** The full-screen photo, its controls, the long-press highlight and the menu. The chat is already drawn below. */
export function drawViewer(d: Draw, qr: QrPart): void {
  const { ctx, t, project, env } = d;
  const pal = palette(project.appearance);
  const dark = project.appearance === 'dark';
  const ink = dark ? '#FFFFFF' : '#000000';
  const open = spring((t - qr.viewerStart) / (qr.viewerEnd - qr.viewerStart));
  const m = d.scene.measured.find((x) => x.id === qr.id)!;

  ctx.fillStyle = fade(pal.viewer, open);
  ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);
  const box = between(qr.from, qr.photo, open);
  drawPhoto(d, m, box.x, box.y, box.w, box.h, lerp(CHAT.photoRadius, 0, open));

  const press = clamp01((t - qr.pressStart) / 0.2);
  const lit = easeOut((t - qr.highlightAt) / 0.25);
  const chrome = clamp01((open - 0.5) * 2);
  if (chrome > 0) {
    ctx.save();
    ctx.globalAlpha = chrome;
    drawChrome(d, qr, ink, dark, lit);
    ctx.restore();
  }

  if (t >= qr.highlightAt) {
    // Everything but the code dims, and the code lifts slightly. [R5] shows the same for text.
    const grow = 1 + 0.025 * pop((t - qr.highlightAt) / 0.35);
    const pad = VIEWER.highlightPad;
    const w = (qr.code.w + pad * 2) * grow;
    const h = (qr.code.h + pad * 2) * grow;
    const cx = qr.code.x + qr.code.w / 2;
    const cy = qr.code.y + qr.code.h / 2;
    outside(ctx, () => addRoundRect(ctx, cx - w / 2, cy - h / 2, w, h, VIEWER.highlightRadius), () => {
      ctx.fillStyle = `rgba(0,0,0,${VIEWER.dim * lit})`;
      ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);
    });
    ctx.save();
    ctx.globalAlpha = lit;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    roundRect(ctx, cx - w / 2, cy - h / 2, w, h, VIEWER.highlightRadius);
    ctx.stroke();
    ctx.restore();
  } else if (press > 0) {
    ctx.fillStyle = `rgba(0,0,0,${0.06 * press})`;
    ctx.fillRect(qr.photo.x, qr.photo.y, qr.photo.w, qr.photo.h);
  }

  if (t >= qr.menuStart) drawMenu(d, qr, env);
}

function drawChrome(d: Draw, qr: QrPart, ink: string, dark: boolean, lit: number): void {
  const { ctx, project, env, t } = d;
  const { shaper } = env;
  const style: GlassStyle = {
    fill: dark ? 'rgba(48,48,50,0.70)' : 'rgba(250,250,250,0.74)', edge: dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.95)',
    shadow: dark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.12)',
  };
  const s = VIEWER.buttonSize;
  const button = (cx: number, cy: number, icon: IconName, scale = 1) => {
    glass(ctx, cx - s / 2, cy - s / 2, s, s, s / 2, style);
    drawIcon(ctx, icon, cx, cy, ink, scale);
  };
  button(VIEWER.margin + s / 2, VIEWER.topCenterY, 'close');
  button(SCREEN.w - VIEWER.margin - s / 2, VIEWER.topCenterY, 'ellipsis');
  button(VIEWER.margin + 12 + s / 2, VIEWER.bottomCenterY, 'share');

  const message = project.messages.find((x) => x.id === qr.id)!;
  const title = message.from === 'me' ? 'You' : participantOf(project, message.from).name;
  const strong = { size: VIEWER.titleSize, weight: weightOf(project, 600) };
  const small = { size: VIEWER.subtitleSize, weight: weightOf(project, 400) };
  const a = shaper.shape(title, strong);
  const clock = clockAt(d.scene.timeline.clock, t);
  const b = shaper.shape(`Today ${clock}${/[ap]m/i.test(clock) ? '' : ' AM'}`, small);
  drawLine(ctx, shaper.fonts, a, (SCREEN.w - a.width) / 2, VIEWER.topCenterY - 2, strong, ink);
  drawLine(ctx, shaper.fonts, b, (SCREEN.w - b.width) / 2, VIEWER.topCenterY + 14, small, fade(ink, 0.6));

  // Live Text button: glass at first, blue once the code is selected. [R5]
  const lx = SCREEN.w - VIEWER.margin - 12 - s / 2;
  const r = VIEWER.liveTextSize / 2;
  glass(ctx, lx - r, VIEWER.bottomCenterY - r, r * 2, r * 2, r, style);
  if (lit > 0) {
    ctx.fillStyle = `rgba(20,120,235,${lit})`;
    circle(ctx, lx, VIEWER.bottomCenterY, r);
    ctx.fill();
  }
  drawIcon(ctx, 'liveText', lx, VIEWER.bottomCenterY, lit > 0.5 ? '#FFFFFF' : ink);
}

const ROW_ICONS: IconName[] = ['compass', 'glasses', 'copy', 'share'];

function drawMenu(d: Draw, qr: QrPart, env: Draw['env']): void {
  const { ctx, t, project } = d;
  const pal = palette(project.appearance);
  const { shaper } = env;
  const { x, y, w, h } = qr.menu;
  const p = pop((t - qr.menuStart) / (qr.menuEnd - qr.menuStart));
  const scale = 0.7 + 0.3 * p;
  const originX = x + w / 2;
  const bw = w * scale;
  const bh = h * scale;
  const bx = originX - bw / 2;
  ctx.save();
  ctx.globalAlpha = clamp01((t - qr.menuStart) / 0.12);
  glass(ctx, bx, y, bw, bh, MENU.radius * scale, {
    fill: pal.menuFill, edge: project.appearance === 'dark' ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.95)', shadow: 'rgba(0,0,0,0.28)', blur: 3,
  });
  ctx.translate(bx, y);
  ctx.scale(scale, scale);

  const strong = { size: MENU.titleSize, weight: weightOf(project, MENU.titleWeight) };
  let title = shaper.shape(linkLabel(qr), strong);
  if (title.width > w - MENU.inset * 2) {
    const list = graphemes(title.text);
    while (list.length > 1 && title.width > w - MENU.inset * 2) { list.pop(); title = shaper.shape(`${list.join('')}…`, strong); }
  }
  drawLine(ctx, shaper.fonts, title, MENU.inset, capBaseline(MENU.titleH / 2, strong.size), strong, pal.menuText);
  ctx.fillStyle = pal.menuSeparator;
  ctx.fillRect(MENU.inset, MENU.titleH - 0.5, w - MENU.inset * 2, 1);

  const spec = { size: MENU.textSize, weight: weightOf(project, 400) };
  MENU_ROWS.forEach((label, i) => {
    const cy = MENU.titleH + MENU.rowsTop + MENU.rowH * (i + 0.5);
    if (i === 0 && t >= qr.menuTapAt) {
      ctx.fillStyle = project.appearance === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.09)';
      roundRect(ctx, 10, cy - MENU.rowH / 2, w - 20, MENU.rowH, MENU.rowH / 2);
      ctx.fill();
    }
    drawIcon(ctx, ROW_ICONS[i]!, MENU.iconX, cy, pal.menuText);
    drawLine(ctx, shaper.fonts, shaper.shape(label, spec), MENU.textX, capBaseline(cy, spec.size), spec, pal.menuText);
  });
  ctx.restore();
}
