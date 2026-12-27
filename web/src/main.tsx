import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FontManager } from './fonts/manager';
import { sampleProject } from './model/defaults';
import { autosave, loadAutosave } from './model/storage';
import { ProjectStore } from './model/store';
import { App, AUTOSAVE_FAILED } from './ui/App';
import { Player } from './ui/player';
import './ui/styles.css';

async function start(): Promise<void> {
  const store = new ProjectStore((await loadAutosave()) ?? sampleProject());
  const fonts = new FontManager();
  const player = new Player(store, fonts);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    autosave(store.project).catch((e: unknown) => {
      console.warn('Autosave failed', e);
      window.dispatchEvent(new Event(AUTOSAVE_FAILED));
    });
  };
  store.subscribe(() => { clearTimeout(timer); timer = setTimeout(save, 400); });
  window.addEventListener('pagehide', () => { if (timer) save(); });

  const skipFontCheck = new URLSearchParams(location.search).has('skip-font-check');
  createRoot(document.getElementById('root')!).render(<StrictMode><App store={store} player={player} fonts={fonts} skipFontCheck={skipFontCheck} /></StrictMode>);
  await fonts.init();
  player.warmUp();
}

void start();
