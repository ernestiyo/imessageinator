import type { Project } from '../../model/types';
import { clamp01, easeInOut, easeOut } from '../ease';
import { BODY, SCREEN, SCREEN_PX, TOUCH } from '../ios-metrics';
import type { AnyCtx } from '../text';
import { baseTime } from '../timeline';
import { chatFrame, drawChat, drawTouch } from './chat';
import { createDraw, sceneFor, type Draw, type RenderEnv } from './env';
import { roundRect, scratch } from './primitives';
import { drawSafari } from './safari';
import { drawIsland, drawStatusBar } from './statusbar';
import { drawViewer } from './viewer';

export { createEnv, sceneFor, type Loaded, type RenderEnv, type Scene } from './env';

/**
 * Draws the whole phone screen at real time `t` (seconds) on a 1206×2622 canvas.
 * Preview, PNG and video export all call this function, so they always match.
 */
export function renderFrame(ctx: AnyCtx, project: Project, t: number, env: RenderEnv): void {
  const { timeline } = sceneFor(project, env);
  const time = baseTime(timeline, t);
  const d = createDraw(ctx, project, env, time);
  ctx.save();
  ctx.setTransform(SCREEN.scale, 0, 0, SCREEN.scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  const { qr } = timeline;
  const safari = qr && time >= qr.safariStart ? qr : null;
  if (!safari || time < safari.safariEnd) drawPhone(d);
  if (safari) {
    const p = (time - safari.safariStart) / (safari.safariEnd - safari.safariStart);
    if (project.export.endScreen === 'black') {
      ctx.fillStyle = `rgba(0,0,0,${easeOut(p)})`;
      ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);
    } else if (p >= 1) drawSafari(d, safari);
    else {
      // Safari slides over the current app. The order and curve are an estimate, to verify with a recording.
      const layer = scratch('safari', SCREEN_PX.w, SCREEN_PX.h);
      layer.ctx.setTransform(SCREEN.scale, 0, 0, SCREEN.scale, 0, 0);
      drawSafari({ ...d, ctx: layer.ctx }, safari);
      const q = easeInOut(p);
      ctx.fillStyle = `rgba(0,0,0,${0.35 * q})`;
      ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);
      ctx.save();
      const x = SCREEN.w * (1 - q);
      roundRect(ctx, x, 0, SCREEN.w, SCREEN.h, BODY.screenRadius * clamp01((1 - q) * 3));
      ctx.clip();
      ctx.drawImage(layer.canvas, x, 0, SCREEN.w, SCREEN.h);
      ctx.restore();
    }
  }
  if (project.phone.frame === 'body') drawIsland(ctx);
  if (project.phone.showTaps) {
    for (const tap of timeline.taps) {
      const age = time - tap.t;
      if (age > -0.1 && age < tap.hold + 0.2) drawTouch(ctx, tap.x, tap.y, age, tap.hold, d.darkChrome, TOUCH);
    }
  }
  ctx.restore();
}

function drawPhone(d: Draw): void {
  const { ctx, project, env, scene, t } = d;
  const { qr } = scene.timeline;
  const viewing = qr && t >= qr.viewerStart ? qr : null;
  if (!viewing || t < viewing.viewerEnd) drawChat(d, chatFrame(d), viewing ? viewing.id : null);
  if (viewing) drawViewer(d, viewing);
  const ink = viewing ? (project.appearance === 'dark' ? '#FFFFFF' : '#000000') : d.ink;
  drawStatusBar(ctx, env.shaper, project, scene.timeline, t, ink);
}
