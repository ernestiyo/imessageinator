import { useCallback, useMemo } from 'react';
import type { ProjectStore } from '../../model/store';
import type { SlideshowStore } from '../../slides/store';
import { useShell } from '../context';
import { SlidesContext, type SlidesApp } from './context';
import { SlideScriptPanel } from './SlideScriptPanel';

/** The Slideshow tool: a slide script and pictures in, a set of images for TikTok's photo mode out. */
export function SlideshowTool({ slides, chat }: { slides: SlideshowStore; chat: ProjectStore }) {
  const shell = useShell();
  const openPanel = useCallback(() => undefined, []);
  const api = useMemo<SlidesApp>(() => ({ ...shell, slides, chat, openPanel }), [shell, slides, chat, openPanel]);
  return (
    <SlidesContext value={api}>
      <main>
        <div className="stage"><p className="empty">The preview is being built.</p></div>
        <section className="panel" aria-label="Editor"><SlideScriptPanel /></section>
      </main>
    </SlidesContext>
  );
}
