import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, canEncodeVideo } from 'mediabunny';
import { composeFrame, type Size } from '../engine/compose';
import type { FrameRate } from '../engine/timing';
import type { Measured } from '../engine/layout';
import { createEnv, type Loaded } from '../engine/render';
import { createSurface } from '../engine/render/primitives';
import { canvasShaper, fontString, type FontSet } from '../engine/text';
import { frameCount, type Timeline } from '../engine/timeline';
import type { Project } from '../model/types';

/** Everything the encoder needs, as data that can be sent to a worker. */
export interface EncodeJob {
  project: Project;
  timeline: Timeline;
  measured: Measured[];
  images: [string, Loaded][];
  fonts: FontSet;
  size: Size;
  fps: FrameRate;
  bitrate: number;
}
export interface EncodeHooks { onProgress(done: number, total: number): void; isCancelled(): boolean }
export class Cancelled extends Error { constructor() { super('Export cancelled.'); } }

/** Bits per second. 12 Mbps suits 1080×1920 at 30 fps; 60 fps needs more, but not twice as much. */
export function bitrateFor(size: Size, fps: FrameRate): number {
  const area = (size.w * size.h) / (1080 * 1920);
  return Math.round(12e6 * area * (fps === 60 ? 1.5 : 1));
}

/** The best rate this browser can encode as H.264, or null when it cannot encode H.264 at all. */
export async function pickFrameRate(size: Size, wanted: FrameRate): Promise<FrameRate | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const fps of wanted === 60 ? ([60, 30] as const) : ([30] as const)) {
    const quality = new Quality({ bitrate: bitrateFor(size, fps) });
    if (await canEncodeVideo('avc', { width: size.w, height: size.h, frameRate: fps, quality }).catch(() => false)) return fps;
  }
  return null;
}

/** Text widths under a font set. Compared between page and worker, to be sure both draw with the same fonts. */
export function probeFonts(fonts: FontSet): number[] {
  const { ctx } = createSurface(8, 8);
  return [17, 25].flatMap((size) => [400, 600].map((weight) => {
    ctx.font = fontString(fonts, { size, weight }, false);
    return ctx.measureText('Hamburgefonstiv 0123 WMil@').width;
  })).concat((() => { ctx.font = fontString(fonts, { size: 17, weight: 400 }, true); return ctx.measureText('😀❤️🎂').width; })());
}

/** Renders and encodes the whole video, frame by frame and without sound. Slow devices take longer but never drop a frame. */
export async function encodeVideo(job: EncodeJob, hooks: EncodeHooks): Promise<ArrayBuffer> {
  const { project, timeline, size, fps } = job;
  const surface = createSurface(size.w, size.h);
  const env = createEnv(canvasShaper(createSurface(8, 8).ctx, job.fonts), new Map(job.images));
  env.scenes.set(project, { timeline, measured: job.measured, layouts: new Map() });

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(surface.canvas, { codec: 'avc', quality: new Quality({ bitrate: job.bitrate }), keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: fps });
  output.setMetadataTags({ title: 'iMessageinator' });

  const total = frameCount(timeline, fps);
  try {
    await output.start();
    for (let frame = 0; frame < total; frame++) {
      if (hooks.isCancelled()) throw new Cancelled();
      composeFrame(surface.ctx, project, frame / fps, env, size);
      // Waits while the encoder is busy, which also lets the page breathe when there is no worker.
      await video.add(frame / fps, 1 / fps);
      hooks.onProgress(frame + 1, total);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }
  const { buffer } = output.target;
  if (!buffer) throw new Error('The video file came out empty.');
  return buffer;
}
