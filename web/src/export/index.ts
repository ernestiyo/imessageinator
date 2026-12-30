import { composeFrame, outputSize, phoneSize } from '../engine/compose';
import { createEnv, renderFrame, sceneFor, type Loaded, type RenderEnv } from '../engine/render';
import { SCREEN, SCREEN_PX } from '../engine/ios-metrics';
import { createSurface } from '../engine/render/primitives';
import type { FrameRate } from '../engine/timing';
import type { FontManager } from '../fonts/manager';
import type { Project } from '../model/types';
import { bitrateFor, Cancelled, encodeVideo, pickFrameRate, probeFonts, type EncodeJob } from './encode';
import { fileName } from './name';
import { recordRealtime, realtimeType } from './realtime';
import type { WorkerReply, WorkerRequest } from './worker';
import ExportWorker from './worker?worker&inline';

export { Cancelled } from './encode';
export { fileName, saveBlob, slideshowFileName } from './name';
export { captionText, exportSlide, exportSlides, type SlidesResult } from './slides';

export interface ExportPlan { method: 'offline' | 'realtime' | 'none'; fps: FrameRate; note: string }
export interface ExportResult { blob: Blob; name: string; fps: FrameRate; seconds: number }

/** What this browser can do, so the user knows before starting. */
export async function planExport(project: Project): Promise<ExportPlan> {
  const wanted = project.export.fps;
  const fps = await pickFrameRate(outputSize(project), wanted);
  if (fps) return { method: 'offline', fps, note: fps === wanted ? '' : `This browser cannot encode ${wanted} fps at this size, so the video will be ${fps} fps.` };
  if (realtimeType()) {
    return { method: 'realtime', fps: wanted, note: 'This browser cannot encode H.264 directly. The export plays in real time and may drop frames. Keep this tab in front.' };
  }
  return { method: 'none', fps: wanted, note: 'This browser cannot export video. Use a current Chrome, Edge, Safari or Firefox.' };
}

/** The current picture at full resolution: the video frame, or the phone alone, with its body when that is on. */
export async function exportPng(project: Project, env: RenderEnv, t: number, view: 'video' | 'phone' | 'screen'): Promise<Blob> {
  const phone = phoneSize(project);
  const body = view === 'phone' && project.phone.frame === 'body';
  const size = view === 'video' ? outputSize(project) : body ? { w: Math.round(phone.w * SCREEN.scale), h: Math.round(phone.h * SCREEN.scale) } : SCREEN_PX;
  const surface = createSurface(size.w, size.h);
  if (view === 'video' || body) composeFrame(surface.ctx, project, t, env, size, body);
  else renderFrame(surface.ctx, project, t, env);
  return new Promise((resolve, reject) => {
    (surface.canvas as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be created.'))), 'image/png');
  });
}

export interface ExportOptions {
  project: Project;
  env: RenderEnv;
  fonts: FontManager;
  signal: AbortSignal;
  onProgress(share: number): void;
}

export async function exportVideo(o: ExportOptions): Promise<ExportResult> {
  const { project, signal } = o;
  const plan = await planExport(project);
  if (plan.method === 'none') throw new Error(plan.note);
  const size = outputSize(project);
  const { fps } = plan;
  const bitrate = bitrateFor(size, fps);
  // Copies of the pictures, so editing during the export cannot change the video.
  const images: [string, Loaded][] = await Promise.all([...o.env.images].map(async ([key, l]) => [key, { image: await createImageBitmap(l.image), luma: l.luma }] as [string, Loaded]));
  const env = createEnv(o.env.shaper, new Map(images));
  const { timeline, measured } = sceneFor(project, env);
  if (signal.aborted) throw new Cancelled();
  const hooks = { onProgress: (done: number, total: number) => o.onProgress(done / total), isCancelled: () => signal.aborted };

  if (plan.method === 'realtime') {
    const blob = await recordRealtime(project, env, size, fps, bitrate, hooks);
    return { blob, name: fileName(project, blob.type.includes('mp4') ? 'mp4' : 'webm'), fps, seconds: timeline.duration };
  }
  const job: EncodeJob = {
    // The worker gets decoded pictures, not the original files.
    project: { ...project, assets: Object.fromEntries(Object.entries(project.assets).map(([id, a]) => [id, { ...a, dataUrl: '' }])) },
    timeline, measured, images, fonts: env.shaper.fonts, size, fps, bitrate,
  };
  const buffer = await inWorker(job, o.fonts, signal, hooks.onProgress).catch((error: unknown) => {
    if (error instanceof WorkerUnsupported) return encodeVideo(job, hooks);
    throw error;
  });
  if (signal.aborted) throw new Cancelled();
  return { blob: new Blob([buffer], { type: 'video/mp4' }), name: fileName(project, 'mp4'), fps, seconds: timeline.duration };
}

class WorkerUnsupported extends Error {}

function inWorker(job: EncodeJob, fonts: FontManager, signal: AbortSignal, onProgress: (done: number, total: number) => void): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') { reject(new WorkerUnsupported('no OffscreenCanvas')); return; }
    let worker: Worker;
    try { worker = new ExportWorker(); } catch (error) { reject(new WorkerUnsupported(String(error))); return; }
    let started = false;
    const end = (finish: () => void) => { signal.removeEventListener('abort', cancel); worker.terminate(); finish(); };
    const cancel = () => end(() => reject(new Cancelled()));
    signal.addEventListener('abort', cancel);
    worker.onerror = (event) => {
      event.preventDefault();
      end(() => reject(started ? new Error(event.message || 'The export worker stopped.') : new WorkerUnsupported(event.message)));
    };
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (data.type === 'progress') { started = true; onProgress(data.done, data.total); }
      else if (data.type === 'done') end(() => resolve(data.buffer));
      else if (data.type === 'unsupported') end(() => reject(new WorkerUnsupported(data.reason)));
      else end(() => reject(new Error(data.message)));
    };
    worker.postMessage({ job, files: fonts.workerFonts(), probe: probeFonts(job.fonts) } satisfies WorkerRequest);
  });
}
