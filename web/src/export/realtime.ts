import { composeFrame, type Size } from '../engine/compose';
import type { FrameRate } from '../engine/timing';
import { sceneFor, type RenderEnv } from '../engine/render';
import { createSurface } from '../engine/render/primitives';
import type { Project } from '../model/types';
import { Cancelled, type EncodeHooks } from './encode';

const TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
export const realtimeType = (): string | null =>
  (typeof MediaRecorder === 'undefined' ? null : TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null);

/** Last resort for browsers without H.264 encoding: plays the video once in real time and records the canvas. */
export async function recordRealtime(
  project: Project, env: RenderEnv, size: Size, fps: FrameRate, bitrate: number, hooks: EncodeHooks,
): Promise<Blob> {
  const mimeType = realtimeType();
  if (!mimeType) throw new Error('This browser cannot record video. Use a current Chrome, Edge, Safari or Firefox.');
  const { timeline } = sceneFor(project, env);
  const surface = createSurface(size.w, size.h);
  const canvas = surface.canvas as HTMLCanvasElement;
  composeFrame(surface.ctx, project, 0, env, size);
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('The browser stopped recording.'));
  });
  recorder.start(1000);
  const startedAt = performance.now();
  try {
    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        if (hooks.isCancelled()) { reject(new Cancelled()); return; }
        const t = (performance.now() - startedAt) / 1000;
        composeFrame(surface.ctx, project, Math.min(t, timeline.duration), env, size);
        hooks.onProgress(Math.min(t, timeline.duration), timeline.duration);
        if (t >= timeline.duration) resolve();
        else requestAnimationFrame(tick);
      };
      tick();
    });
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  }
  await stopped;
  return new Blob(chunks, { type: mimeType.split(';')[0]! });
}
