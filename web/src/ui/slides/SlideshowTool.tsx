import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ProjectStore } from '../../model/store';
import type { SlideshowStore } from '../../slides/store';
import { useShell } from '../context';
import { CheckPanel } from './CheckPanel';
import { SlidesContext, useFindings, type SlidePanel, type SlidesApp } from './context';
import { SlideExportPanel } from './SlideExportPanel';
import { SlideScriptPanel } from './SlideScriptPanel';
import type { SlideView } from './view';

const PANELS: { id: SlidePanel; label: string }[] = [{ id: 'script', label: 'Script' }, { id: 'check', label: 'Check' }, { id: 'export', label: 'Export' }];

/** The Slideshow tool: a slide script and pictures in, a set of images for TikTok's photo mode out. */
export function SlideshowTool({ slides, view, chat }: { slides: SlideshowStore; view: SlideView; chat: ProjectStore }) {
  const shell = useShell();
  const [panel, setPanel] = useState<SlidePanel>('script');
  const [selected, setSelected] = useState(() => slides.project.covers[0]!.id);
  useEffect(() => view.open(), [view]);

  const openPanel = useCallback((next: SlidePanel) => setPanel(next), []);
  const select = useCallback((id: string, edit = false) => { setSelected(id); if (edit) openPanel('slides'); }, [openPanel]);
  const api = useMemo<SlidesApp>(() => ({ ...shell, slides, view, chat, selected, select, openPanel }), [shell, slides, view, chat, selected, select, openPanel]);

  let page: ReactNode;
  if (panel === 'check') page = <CheckPanel />;
  else if (panel === 'export') page = <SlideExportPanel />;
  else page = <SlideScriptPanel />;
  return (
    <SlidesContext value={api}>
      <main>
        <div className="stage"><p className="empty">The preview is being built.</p></div>
        <section className="panel" aria-label="Editor"><Tabs panel={panel} onChange={openPanel} />{page}</section>
      </main>
    </SlidesContext>
  );
}

function Tabs({ panel, onChange }: { panel: SlidePanel; onChange(panel: SlidePanel): void }) {
  const warnings = useFindings().filter((f) => f.tone === 'warning').length;
  return (
    <nav className="tabs" aria-label="Slideshow panels">
      {PANELS.map(({ id, label }) => (
        <button key={id} type="button" className="tab" aria-current={panel === id ? 'page' : undefined} onClick={() => onChange(id)}>
          {label}{id === 'check' && warnings > 0 && <span className="count" aria-label={`${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`}>{warnings}</span>}
        </button>
      ))}
    </nav>
  );
}
