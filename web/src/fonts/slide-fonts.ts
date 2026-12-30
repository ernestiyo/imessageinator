import { SLIDE_EMOJI, slideFontOf, type SlideFontId } from '../fonts.config';
import type { FontSet } from '../engine/text';
import { slideFonts } from '../slides/text-fit';
import { quote } from './detect';
import { fetchFont } from './manager';

/** Loads the fonts of slideshow slides from this site, each one only when a slide needs it. */
export class SlideFontManager {
  private readonly loads = new Map<SlideFontId, Promise<void>>();
  private readonly loaded = new Set<SlideFontId>();
  private readonly broken = new Set<SlideFontId>();
  private readonly listeners = new Set<() => void>();
  private version = 0;

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  /** Changes when a font has arrived or failed. */
  snapshot = (): number => this.version;
  private emit(): void { this.version += 1; this.listeners.forEach((fn) => fn()); }

  isReady(id: SlideFontId): boolean { return this.loaded.has(id); }
  /** Fonts that could not be loaded, for a message. */
  get failed(): SlideFontId[] { return [...this.broken]; }

  /** Starts loading what is missing. A font that failed is not asked for again until `ready` or `retry`. */
  want(ids: Iterable<SlideFontId>): void {
    for (const id of new Set(ids)) if (!this.broken.has(id)) this.load(id).catch((e: unknown) => console.warn(e));
  }
  retry(): void {
    const ids = this.failed;
    this.broken.clear();
    this.want(ids);
  }

  /** Waits until these fonts can be drawn. Throws a message for the user when one is missing. */
  async ready(ids: Iterable<SlideFontId>): Promise<void> {
    const wanted = [...new Set(ids)];
    const results = await Promise.allSettled(wanted.map((id) => this.load(id)));
    const missing = wanted.filter((_, i) => results[i]!.status === 'rejected').map((id) => slideFontOf(id).name);
    if (missing.length) throw new Error(`The ${missing.length === 1 ? 'font' : 'fonts'} ${missing.join(' and ')} could not be loaded, so the slides would look wrong. Check your internet connection and try again.`);
  }

  private load(id: SlideFontId): Promise<void> {
    let load = this.loads.get(id);
    if (!load) {
      load = this.fetch(id).then(
        () => { this.loaded.add(id); this.broken.delete(id); this.emit(); },
        (e: unknown) => { this.loads.delete(id); this.broken.add(id); this.emit(); throw e; },
      );
      this.loads.set(id, load);
    }
    return load;
  }
  private async fetch(id: SlideFontId): Promise<void> {
    const { family, files } = slideFontOf(id);
    const faces = await Promise.all(files.map(async ({ url, weight }) => new FontFace(family, await fetchFont(url, () => undefined), { weight, style: 'normal' }).load()));
    faces.forEach((face) => document.fonts.add(face));
  }

  /** How a canvas names this font. Emoji come from the device. */
  fontSet(id: SlideFontId): FontSet {
    return slideFonts(`${quote(slideFontOf(id).family)}, sans-serif`, SLIDE_EMOJI.map(quote).join(', '));
  }
}
