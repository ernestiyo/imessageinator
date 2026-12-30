import type { Asset } from '../model/types';
import { UndoStore } from '../model/store';
import type { Slide, SlideshowProject } from './types';

/** The project of the Slideshow tool. */
export class SlideshowStore extends UndoStore<SlideshowProject> {
  slide(id: string, patch: Partial<Slide>, field = ''): void {
    this.update((p) => withSlide(p, id, patch), field ? `${id}:${field}` : '');
  }
  /** Adds a picture and puts it on a slide, as one step. */
  picture(id: string, asset: Asset): void {
    this.update((p) => withSlide({ ...p, assets: { ...p.assets, [asset.id]: asset } }, id, { picture: asset.id, view: { x: 0, y: 0, zoom: 1 } }));
  }
}

function withSlide(p: SlideshowProject, id: string, patch: Partial<Slide>): SlideshowProject {
  const change = (list: Slide[]) => (list.some((s) => s.id === id) ? list.map((s) => (s.id === id ? { ...s, ...patch } : s)) : list);
  return { ...p, covers: change(p.covers), slides: change(p.slides) };
}
