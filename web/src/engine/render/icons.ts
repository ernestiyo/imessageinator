import type { AnyCtx } from '../text';
import { addRoundRect, circle } from './primitives';

/**
 * Our own line drawings of the symbols iOS shows. Each is centred on (0, 0), in points,
 * and drawn at the size measured in the reference images.
 */
type Icon = (ctx: AnyCtx) => void;

const path = (ctx: AnyCtx, points: number[][], close = false) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x!, y!) : ctx.moveTo(x!, y!)));
  if (close) ctx.closePath();
};
const rounded = (ctx: AnyCtx, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  addRoundRect(ctx, x, y, w, h, r);
};

const mic = (ctx: AnyCtx, k: number) => {
  ctx.lineWidth = 1.7;
  rounded(ctx, -2.9 * k, -9 * k, 5.8 * k, 11.6 * k, 2.9 * k);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6 * k, -1.2 * k);
  ctx.bezierCurveTo(-6 * k, 7.4 * k, 6 * k, 7.4 * k, 6 * k, -1.2 * k);
  ctx.moveTo(0, 5.4 * k);
  ctx.lineTo(0, 9 * k);
  ctx.moveTo(-3.6 * k, 9 * k);
  ctx.lineTo(3.6 * k, 9 * k);
  ctx.stroke();
};
const shiftPath = (ctx: AnyCtx) => {
  path(ctx, [[0, -9], [10.4, 1.2], [5.2, 1.2], [5.2, 9], [-5.2, 9], [-5.2, 1.2], [-10.4, 1.2]], true);
};

export const icons = {
  chevronLeft: (ctx) => { ctx.lineWidth = 2.5; path(ctx, [[4.4, -8.4], [-4.4, 0], [4.4, 8.4]]); ctx.stroke(); },
  chevronSmall: (ctx) => { ctx.lineWidth = 1.7; path(ctx, [[-1.8, -4], [1.8, 0], [-1.8, 4]]); ctx.stroke(); },
  video: (ctx) => {
    ctx.lineWidth = 2;
    rounded(ctx, -12.6, -7.9, 17.6, 15.8, 4.2);
    ctx.stroke();
    path(ctx, [[7.4, -2.2], [12.4, -6], [12.4, 6], [7.4, 2.2]], true);
    ctx.stroke();
  },
  plus: (ctx) => { ctx.lineWidth = 2; path(ctx, [[-7.6, 0], [7.6, 0]]); ctx.stroke(); path(ctx, [[0, -7.6], [0, 7.6]]); ctx.stroke(); },
  mic: (ctx) => mic(ctx, 1),
  micLarge: (ctx) => mic(ctx, 1.28),
  arrowUp: (ctx) => { ctx.lineWidth = 2.4; path(ctx, [[-5.6, -1.6], [0, -7.2], [5.6, -1.6]]); ctx.stroke(); path(ctx, [[0, -6.6], [0, 7.4]]); ctx.stroke(); },
  shift: (ctx) => { ctx.lineWidth = 1.9; shiftPath(ctx); ctx.stroke(); },
  shiftFilled: (ctx) => { ctx.lineWidth = 1.9; shiftPath(ctx); ctx.fill(); ctx.stroke(); },
  capsLock: (ctx) => { ctx.save(); ctx.translate(0, -1.6); ctx.lineWidth = 1.9; shiftPath(ctx); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.lineWidth = 2; path(ctx, [[-5, 10.6], [5, 10.6]]); ctx.stroke(); },
  delete: (ctx) => {
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4.4, -8.4);
    ctx.lineTo(8, -8.4);
    ctx.quadraticCurveTo(10.8, -8.4, 10.8, -5.6);
    ctx.lineTo(10.8, 5.6);
    ctx.quadraticCurveTo(10.8, 8.4, 8, 8.4);
    ctx.lineTo(-4.4, 8.4);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.stroke();
    path(ctx, [[-1.4, -3.6], [5.6, 3.6]]);
    ctx.stroke();
    path(ctx, [[5.6, -3.6], [-1.4, 3.6]]);
    ctx.stroke();
  },
  return: (ctx) => {
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-0.4, -7);
    ctx.lineTo(6.4, -7);
    ctx.quadraticCurveTo(8.8, -7, 8.8, -4.6);
    ctx.lineTo(8.8, 0);
    ctx.quadraticCurveTo(8.8, 2.4, 6.4, 2.4);
    ctx.lineTo(-8.2, 2.4);
    ctx.stroke();
    path(ctx, [[-3.6, -2.4], [-8.6, 2.4], [-3.6, 7.2]]);
    ctx.stroke();
  },
  smiley: (ctx) => {
    ctx.lineWidth = 1.7;
    circle(ctx, 0, 0, 10.6);
    ctx.stroke();
    circle(ctx, -3.6, -3, 1.35);
    ctx.fill();
    circle(ctx, 3.6, -3, 1.35);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6.2, 1.4);
    ctx.lineTo(6.2, 1.4);
    ctx.bezierCurveTo(5.8, 8.6, -5.8, 8.6, -6.2, 1.4);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 4.4);
    ctx.lineTo(5, 4.4);
    ctx.bezierCurveTo(3.6, 7.6, -3.6, 7.6, -5, 4.4);
    ctx.fill();
  },
  close: (ctx) => { ctx.lineWidth = 2.1; path(ctx, [[-6.4, -6.4], [6.4, 6.4]]); ctx.stroke(); path(ctx, [[6.4, -6.4], [-6.4, 6.4]]); ctx.stroke(); },
  stop: (ctx) => { ctx.lineWidth = 1.9; path(ctx, [[-5.6, -5.6], [5.6, 5.6]]); ctx.stroke(); path(ctx, [[5.6, -5.6], [-5.6, 5.6]]); ctx.stroke(); },
  ellipsis: (ctx) => { for (const x of [-7.6, 0, 7.6]) { circle(ctx, x, 0, 1.9); ctx.fill(); } },
  pageMenu: (ctx) => {
    ctx.lineWidth = 1.8;
    rounded(ctx, -7, -8, 14, 8.4, 2.2);
    ctx.stroke();
    path(ctx, [[-7, 3.8], [7, 3.8]]);
    ctx.stroke();
    path(ctx, [[-7, 7.6], [2, 7.6]]);
    ctx.stroke();
  },
  share: (ctx) => {
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3.6, -3.4);
    ctx.lineTo(-5.4, -3.4);
    ctx.quadraticCurveTo(-7.6, -3.4, -7.6, -1.2);
    ctx.lineTo(-7.6, 7);
    ctx.quadraticCurveTo(-7.6, 9.2, -5.4, 9.2);
    ctx.lineTo(5.4, 9.2);
    ctx.quadraticCurveTo(7.6, 9.2, 7.6, 7);
    ctx.lineTo(7.6, -1.2);
    ctx.quadraticCurveTo(7.6, -3.4, 5.4, -3.4);
    ctx.lineTo(3.6, -3.4);
    ctx.stroke();
    path(ctx, [[0, 3.6], [0, -10]]);
    ctx.stroke();
    path(ctx, [[-3.8, -6.6], [0, -10.4], [3.8, -6.6]]);
    ctx.stroke();
  },
  liveText: (ctx) => {
    ctx.lineWidth = 1.8;
    const c = 8.4;
    const a = 3.6;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      ctx.beginPath();
      ctx.moveTo(sx * a, sy * c);
      ctx.lineTo(sx * (c - 2.4), sy * c);
      ctx.quadraticCurveTo(sx * c, sy * c, sx * c, sy * (c - 2.4));
      ctx.lineTo(sx * c, sy * a);
      ctx.stroke();
    }
    path(ctx, [[-4.4, -3.4], [4.4, -3.4]]);
    ctx.stroke();
    path(ctx, [[-4.4, 0], [4.4, 0]]);
    ctx.stroke();
    path(ctx, [[-4.4, 3.4], [1.4, 3.4]]);
    ctx.stroke();
  },
  compass: (ctx) => {
    ctx.lineWidth = 1.7;
    circle(ctx, 0, 0, 9.4);
    ctx.stroke();
    path(ctx, [[5, -5], [1.6, 1.6], [-5, 5], [-1.6, -1.6]], true);
    ctx.stroke();
    circle(ctx, 0, 0, 1.1);
    ctx.fill();
  },
  glasses: (ctx) => {
    ctx.lineWidth = 1.7;
    circle(ctx, -5.6, 1.8, 4);
    ctx.stroke();
    circle(ctx, 5.6, 1.8, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 1.6, 1.8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    path(ctx, [[-9.6, 1.4], [-7.6, -5.6]]);
    ctx.stroke();
    path(ctx, [[9.6, 1.4], [7.6, -5.6]]);
    ctx.stroke();
  },
  copy: (ctx) => {
    ctx.lineWidth = 1.7;
    rounded(ctx, -7.4, -4.6, 10.4, 13.4, 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3.4, -4.8);
    ctx.lineTo(-3.4, -6.6);
    ctx.quadraticCurveTo(-3.4, -9, -1, -9);
    ctx.lineTo(5, -9);
    ctx.quadraticCurveTo(7.4, -9, 7.4, -6.6);
    ctx.lineTo(7.4, 2.4);
    ctx.quadraticCurveTo(7.4, 4.8, 5, 4.8);
    ctx.lineTo(3.2, 4.8);
    ctx.stroke();
  },
  photo: (ctx) => {
    ctx.lineWidth = 2;
    rounded(ctx, -16, -12.5, 32, 25, 5);
    ctx.stroke();
    circle(ctx, -7, -4.6, 2.8);
    ctx.fill();
    path(ctx, [[-15, 9], [-5.4, 1], [0, 5.4], [6.4, -1.6], [15, 7]]);
    ctx.stroke();
  },
} satisfies Record<string, Icon>;

export type IconName = keyof typeof icons;

export function drawIcon(ctx: AnyCtx, name: IconName, x: number, y: number, color: string, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  icons[name](ctx);
  ctx.restore();
}
