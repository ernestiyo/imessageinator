import { createContext, use, useMemo, useSyncExternalStore } from 'react';
import type { ProjectStore } from '../../model/store';
import { checkSlideshow, type Finding } from '../../slides/checks';
import { findSlide, slideAt } from '../../slides/defaults';
import { layoutText } from '../../slides/render';
import type { SlideshowStore } from '../../slides/store';
import type { Slide, SlideRef, SlideshowProject } from '../../slides/types';
import type { Shell } from '../context';
import type { SlideView } from './view';

export type SlidePanel = 'slides' | 'script' | 'style' | 'check' | 'export';

/** The Slideshow tool. */
export interface SlidesApp extends Shell {
  slides: SlideshowStore;
  view: SlideView;
  /** The project of the Chat video tool, to copy a chat from. */
  chat: ProjectStore;
  /** Id of the slide in the preview. */
  selected: string;
  /** Shows a slide. With `edit`, its settings open too. */
  select(id: string, edit?: boolean): void;
  openPanel(panel: SlidePanel, go?: boolean): void;
}

export const SlidesContext = createContext<SlidesApp | null>(null);
export function useSlidesApp(): SlidesApp {
  const app = use(SlidesContext);
  if (!app) throw new Error('SlidesContext is missing');
  return app;
}
export const useSlideshow = (): SlideshowProject => {
  const { slides } = useSlidesApp();
  return useSyncExternalStore(slides.subscribe, slides.snapshot);
};
/** A number that changes whenever a slide may look different: after an edit, or when a picture or font has arrived. */
export const useLook = (): number => {
  const { view } = useSlidesApp();
  return useSyncExternalStore(view.subscribe, view.snapshot);
};
/** The slide in the preview. When it is gone, for example after an undo, the first cover takes its place. */
export function useSelected(): { slide: Slide; ref: SlideRef } {
  const { selected } = useSlidesApp();
  const project = useSlideshow();
  return useMemo(() => {
    const ref = findSlide(project, selected) ?? { in: 'covers', at: 0 };
    return { ref, slide: slideAt(project, ref)! };
  }, [project, selected]);
}
export function useFindings(): Finding[] {
  const { view } = useSlidesApp();
  const project = useSlideshow();
  const look = useLook();
  // `look` stands for the fonts inside view.env, which decide whether a text fits.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => checkSlideshow(project, (ref) => layoutText(project, ref, view.env)), [project, view, look]);
}
