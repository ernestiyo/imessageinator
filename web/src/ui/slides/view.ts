import { createSurface, scratch } from '../../engine/render/primitives';
import { canvasShaper } from '../../engine/text';
import type { FontManager } from '../../fonts/manager';
import type { SlideFontManager } from '../../fonts/slide-fonts';
import { createSlideEnv, SlideImages, type SlideEnv } from '../../slides/env';
import { fontsOf } from '../../slides/presets';
import { drawSafeZones, renderSlide } from '../../slides/render';
import { SLIDE_PX } from '../../slides/slide-metrics';
import type { SlideshowStore } from '../../slides/store';
import { canvasSlideShaper } from '../../slides/text-fit';
import type { SlideRef } from '../../slides/types';

/** Holds what the preview, the thumbnails, the check list and the export share: decoded pictures and measured fonts. */
export class SlideView {
  env: SlideEnv;
  readonly images = new SlideImages();
  readonly fonts: SlideFontManager;
  private readonly store: SlideshowStore;
  private readonly phoneFonts: FontManager;
  private readonly listeners = new Set<() => void>();
  private version = 0;
  /** Changes when pictures or fonts have arrived, but not when the project is edited. */
  loads = 0;

  constructor(store: SlideshowStore, phoneFonts: FontManager, fonts: SlideFontManager) {
    this.store = store;
    this.phoneFonts = phoneFonts;
    this.fonts = fonts;
    this.env = this.build();
  }
  private build(): SlideEnv {
    const { ctx } = createSurface(8, 8);
    return createSlideEnv(this.images, canvasShaper(ctx, this.phoneFonts.fonts), (font) => canvasSlideShaper(ctx, this.fonts.fontSet(font)));
  }

  /** Runs while the Slideshow tool is open, so people who only make chat videos never load its fonts. */
  open(): () => void {
    const refresh = () => { this.env = this.build(); this.loads += 1; this.emit(); };
    const stops = [this.store.subscribe(() => this.changed()), this.phoneFonts.subscribe(refresh), this.fonts.subscribe(refresh)];
    refresh();
    this.changed();
    return () => stops.forEach((stop) => stop());
  }
  private changed(): void {
    const { project } = this.store;
    this.fonts.want(fontsOf(project));
    this.emit();
    void this.images.sync(project).then((news) => { if (news) { this.loads += 1; this.emit(); } });
  }

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  /** Changes whenever a slide may look different. */
  snapshot = (): number => this.version;
  private emit(): void { this.version += 1; this.listeners.forEach((fn) => fn()); }

  /** Draws a slide at full size, then scales it to the canvas, so the preview is the export made smaller. */
  paint(canvas: HTMLCanvasElement, ref: SlideRef, zones = false): void {
    const size = SLIDE_PX[this.store.project.size];
    const full = scratch('slide', size.w, size.h);
    renderSlide(full.ctx, this.store.project, ref, this.env);
    if (zones) drawSafeZones(full.ctx, size);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(full.canvas, 0, 0, canvas.width, canvas.height);
  }
}
