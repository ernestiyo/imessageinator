import { composeFrame, outputSize, phoneSize, type Size } from '../engine/compose';
import { ImageStore } from '../engine/images';
import { SCREEN, SCREEN_PX } from '../engine/ios-metrics';
import { createEnv, renderFrame, sceneFor, type RenderEnv } from '../engine/render';
import { createSurface, scratch } from '../engine/render/primitives';
import { canvasShaper } from '../engine/text';
import type { Timeline } from '../engine/timeline';
import type { FontManager } from '../fonts/manager';
import type { ProjectStore } from '../model/store';

/** 'screen' is the bare phone screen, which compare mode needs. */
export type PreviewView = 'phone' | 'video' | 'screen';

/**
 * Plays the project on the visible canvas, once per display refresh. Time follows the clock, not the frame count,
 * so a slow moment skips frames instead of slowing the chat down.
 */
export class Player {
  time = 0;
  playing = false;
  view: PreviewView = 'phone';
  env: RenderEnv;
  /** Measured while playing, over the last second. */
  fps = 0;
  /** Until the first play or seek, the preview shows the whole chat instead of an empty screen. */
  private poster = true;
  private canvas: HTMLCanvasElement | null = null;
  private readonly store: ProjectStore;
  private readonly images = new ImageStore();
  private queued = 0;
  private origin = 0;
  private stamps: number[] = [];
  private readonly tickers = new Set<() => void>();
  private readonly listeners = new Set<() => void>();
  private readonly fonts: FontManager;

  constructor(store: ProjectStore, fonts: FontManager) {
    this.store = store;
    this.fonts = fonts;
    this.env = this.buildEnv();
    store.subscribe(() => { void this.projectChanged(); });
    fonts.subscribe(() => { this.env = this.buildEnv(); this.changed(); });
    void this.projectChanged();
  }

  private buildEnv(): RenderEnv { return createEnv(canvasShaper(createSurface(8, 8).ctx, this.fonts.fonts), this.images.images); }
  get timeline(): Timeline { return sceneFor(this.store.project, this.env).timeline; }

  /** Called on every drawn frame. */
  onTick = (fn: () => void): (() => void) => { this.tickers.add(fn); return () => this.tickers.delete(fn); };
  /** Called when play state, length or view change. */
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  snapshot = (): string => `${this.playing}|${this.view}|${this.timeline.duration}`;

  private changed(): void {
    const tl = this.timeline;
    if (this.poster) this.time = ((tl.qr?.tapAt ?? tl.baseDuration) - 0.3) / tl.speed;
    this.time = Math.max(0, Math.min(this.time, tl.duration));
    this.listeners.forEach((fn) => fn());
    this.draw();
  }
  private async projectChanged(): Promise<void> {
    this.changed();
    if (await this.images.sync(this.store.project)) this.draw();
  }

  /** Moves to just after a message has arrived, so an edit is visible. */
  showMessage(index: number): void {
    if (this.playing) return;
    const tl = this.timeline;
    const step = tl.steps.find((s) => s.count > index);
    if (!step) return;
    const next = tl.steps.find((s) => s.count > index + 1 || (s.t > step.t && s.typing !== null && s.count > index));
    this.seek(Math.min(step.t + 1.5, (next?.t ?? Infinity) - 0.02) / tl.speed);
  }

  attach(canvas: HTMLCanvasElement | null): void { this.canvas = canvas; this.draw(); }
  setView(view: PreviewView): void { this.view = view; this.changed(); }

  /** Size the preview should keep the shape of. */
  get shape(): Size {
    const { project } = this.store;
    if (this.view === 'screen') return { w: SCREEN.w, h: SCREEN.h };
    return this.view === 'video' ? outputSize(project) : phoneSize(project);
  }

  play(): void {
    if (this.poster || this.time >= this.timeline.duration - 1e-3) this.time = 0;
    this.poster = false;
    this.origin = performance.now() - this.time * 1000;
    this.stamps = [];
    this.playing = true;
    this.changed();
  }
  pause(): void { this.playing = false; this.changed(); }
  toggle(): void { if (this.playing) this.pause(); else this.play(); }
  seek(t: number): void {
    this.poster = false;
    this.time = Math.max(0, Math.min(t, this.timeline.duration));
    this.origin = performance.now() - this.time * 1000;
    this.draw();
  }

  /**
   * Draws the ending and the keyboard once, out of sight. The browser prepares its graphics code on first use,
   * which would otherwise show as a stutter the first time the video plays.
   */
  warmUp(): void {
    const { qr, sessions, speed } = this.timeline;
    const moments = [
      ...(sessions[0]?.strokes.slice(0, 1).map((s) => s.t + 0.02) ?? []),
      ...(qr ? [qr.tapAt, qr.viewerStart + 0.1, qr.viewerEnd, qr.highlightAt + 0.1, qr.highlightAt + 0.3, qr.menuStart + 0.08, qr.menuEnd, qr.menuTapAt + 0.05, qr.safariStart + 0.1, qr.safariStart + 0.3] : []),
    ];
    const next = () => {
      const t = moments.shift();
      if (t === undefined || this.playing) return;
      renderFrame(scratch('preview', SCREEN_PX.w, SCREEN_PX.h).ctx, this.store.project, t / speed, this.env);
      setTimeout(next, 50);
    };
    setTimeout(next, 200);
  }

  draw(): void {
    if (!this.queued) this.queued = requestAnimationFrame(this.frame);
  }
  private frame = (now: number): void => {
    this.queued = 0;
    if (this.playing) {
      const { duration } = this.timeline;
      this.time = Math.max(0, (now - this.origin) / 1000);
      this.stamps.push(now);
      while (now - this.stamps[0]! > 1000) this.stamps.shift();
      if (this.stamps.length > 5) this.fps = ((this.stamps.length - 1) * 1000) / (now - this.stamps[0]!);
      if (this.time >= duration) {
        this.time = duration;
        this.playing = false;
        this.listeners.forEach((fn) => fn());
      }
    }
    this.paint();
    this.tickers.forEach((fn) => fn());
    if (this.playing) this.draw();
  };

  private paint(): void {
    const { canvas } = this;
    if (!canvas) return;
    const { project } = this.store;
    const ctx = canvas.getContext('2d')!;
    const phoneOnly = this.view === 'phone';
    let source;
    if (this.view === 'screen' || (phoneOnly && project.phone.frame === 'none')) {
      source = scratch('preview', SCREEN_PX.w, SCREEN_PX.h);
      renderFrame(source.ctx, project, this.time, this.env);
    } else {
      const { w, h } = this.shape;
      const size = phoneOnly ? { w: Math.round(w * 3), h: Math.round(h * 3) } : { w, h };
      source = scratch('preview', size.w, size.h);
      composeFrame(source.ctx, project, this.time, this.env, size, phoneOnly);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(source.canvas, 0, 0, canvas.width, canvas.height);
  }
}
