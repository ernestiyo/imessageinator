/// <reference lib="webworker" />
import type { WorkerFont } from '../fonts/manager';
import { encodeVideo, probeFonts, type EncodeJob } from './encode';

export interface WorkerRequest { job: EncodeJob; files: WorkerFont[]; probe: number[] }
export type WorkerReply =
  | { type: 'progress'; done: number; total: number }
  | { type: 'done'; buffer: ArrayBuffer }
  /** The worker cannot draw like the page can, so the page should encode by itself. */
  | { type: 'unsupported'; reason: string }
  | { type: 'error'; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const reply = (message: WorkerReply, transfer: Transferable[] = []) => scope.postMessage(message, transfer);

scope.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    for (const f of data.files) {
      const face = new FontFace(f.family, f.bytes, { weight: f.weight, style: f.style });
      await face.load();
      (scope as unknown as { fonts: FontFaceSet }).fonts.add(face);
    }
    const mine = probeFonts(data.job.fonts);
    if (mine.some((w, i) => Math.abs(w - data.probe[i]!) > 0.05)) {
      reply({ type: 'unsupported', reason: 'fonts differ in the worker' });
      return;
    }
  } catch (error) {
    reply({ type: 'unsupported', reason: String(error) });
    return;
  }
  try {
    const buffer = await encodeVideo(data.job, {
      onProgress: (done, total) => { if (done % 6 === 0 || done === total) reply({ type: 'progress', done, total }); },
      isCancelled: () => false, // the page ends the worker instead
    });
    reply({ type: 'done', buffer }, [buffer]);
  } catch (error) {
    reply({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
