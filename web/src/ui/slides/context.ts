import { createContext, use, useSyncExternalStore } from 'react';
import type { ProjectStore } from '../../model/store';
import type { SlideshowStore } from '../../slides/store';
import type { SlideshowProject } from '../../slides/types';
import type { Shell } from '../context';

export type SlidePanel = 'slides' | 'script' | 'style' | 'check' | 'export';

/** The Slideshow tool. */
export interface SlidesApp extends Shell {
  slides: SlideshowStore;
  /** The project of the Chat video tool, to copy a chat from. */
  chat: ProjectStore;
  openPanel(panel: SlidePanel): void;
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
