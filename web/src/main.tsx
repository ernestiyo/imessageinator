import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FontManager } from './fonts/manager';
import { SlideFontManager } from './fonts/slide-fonts';
import { sampleProject } from './model/defaults';
import { autosave, loadAutosave } from './model/storage';
import { ProjectStore, type UndoStore } from './model/store';
import { sampleSlideshow } from './slides/defaults';
import { autosaveSlideshow, loadSlideshow } from './slides/storage';
import { SlideshowStore } from './slides/store';
import { App, AUTOSAVE_FAILED } from './ui/App';
import { Player } from './ui/player';
import { SlideView } from './ui/slides/view';
import type { Tool } from './ui/tool';
import './ui/styles.css';

/** Saves a project shortly after each change, and at once when the page closes. */
function keepSaved<P extends object>(store: UndoStore<P>, save: (project: P) => Promise<void>, tool: Tool): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    clearTimeout(timer);
    timer = undefined;
    save(store.project).catch((e: unknown) => {
      console.warn('Autosave failed', e);
      window.dispatchEvent(new CustomEvent<Tool>(AUTOSAVE_FAILED, { detail: tool }));
    });
  };
  store.subscribe(() => { clearTimeout(timer); timer = setTimeout(run, 400); });
  window.addEventListener('pagehide', () => { if (timer) run(); });
}

async function start(): Promise<void> {
  const [chat, slideshow] = await Promise.all([loadAutosave(), loadSlideshow()]);
  const store = new ProjectStore(chat ?? sampleProject());
  const slides = new SlideshowStore(slideshow ?? sampleSlideshow());
  const fonts = new FontManager();
  const player = new Player(store, fonts);
  const view = new SlideView(slides, fonts, new SlideFontManager());
  keepSaved(store, autosave, 'chat');
  keepSaved(slides, autosaveSlideshow, 'slideshow');

  const skipFontCheck = new URLSearchParams(location.search).has('skip-font-check');
  createRoot(document.getElementById('root')!).render(<StrictMode><App store={store} slides={slides} player={player} view={view} fonts={fonts} skipFontCheck={skipFontCheck} /></StrictMode>);
  await fonts.init();
  player.warmUp();
}

void start();
