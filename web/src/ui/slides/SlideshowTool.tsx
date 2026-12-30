import { TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { slideFontOf } from '../../fonts.config';
import type { ProjectStore } from '../../model/store';
import type { SlideshowStore } from '../../slides/store';
import { useShell } from '../context';
import { Button } from '../controls';
import { CheckPanel } from './CheckPanel';
import { SlidesContext, useFindings, useLook, useSlidesApp, type SlidePanel, type SlidesApp } from './context';
import { SlideExportPanel } from './SlideExportPanel';
import { SlideScriptPanel } from './SlideScriptPanel';
import { SlidesPanel } from './SlidesPanel';
import { SlideStage } from './SlideStage';
import { StylePanel } from './StylePanel';
import type { SlideView } from './view';

const PANELS: { id: SlidePanel; label: string; page: ReactNode }[] = [
  { id: 'slides', label: 'Slides', page: <SlidesPanel /> }, { id: 'script', label: 'Script', page: <SlideScriptPanel /> }, { id: 'style', label: 'Style', page: <StylePanel /> },
  { id: 'check', label: 'Check', page: <CheckPanel /> }, { id: 'export', label: 'Export', page: <SlideExportPanel /> },
];

/** The Slideshow tool: a slide script and pictures in, a set of images for TikTok's photo mode out. */
export function SlideshowTool({ slides, view, chat }: { slides: SlideshowStore; view: SlideView; chat: ProjectStore }) {
  const shell = useShell();
  const { confirm, exportingRef } = shell;
  const [panel, setPanel] = useState<SlidePanel>('slides');
  const [selected, setSelected] = useState(() => slides.project.covers[0]!.id);
  const panelBox = useRef<HTMLElement>(null);
  useEffect(() => view.open(), [view]);

  const openPanel = useCallback((next: SlidePanel, go = true) => {
    void (async () => {
      if (exportingRef.current && next !== 'export' && !(await confirm({ title: 'Stop the export?', body: 'Leaving this page cancels the ZIP that is being made.', action: 'Stop export', destructive: true }))) return;
      setPanel(next);
      setTimeout(() => {
        const box = panelBox.current;
        if (!box) return;
        box.scrollTo(0, 0);
        if (!go) return;
        if (!document.activeElement?.closest('.tabs')) box.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
        if (box.getBoundingClientRect().top > window.innerHeight * 0.5) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }, 0);
    })();
  }, [confirm, exportingRef]);
  const select = useCallback((id: string, edit = false) => { setSelected(id); if (edit) openPanel('slides'); }, [openPanel]);
  const api = useMemo<SlidesApp>(() => ({ ...shell, slides, view, chat, selected, select, openPanel }), [shell, slides, view, chat, selected, select, openPanel]);

  return (
    <SlidesContext value={api}>
      <SlideFontBanner />
      <main>
        <SlideStage />
        <section className="panel" ref={panelBox} aria-label="Editor"><Tabs panel={panel} onChange={openPanel} />{PANELS.find((p) => p.id === panel)!.page}</section>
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

function SlideFontBanner() {
  const { view } = useSlidesApp();
  useLook();
  const names = view.fonts.failed.map((id) => slideFontOf(id).name);
  if (!names.length) return null;
  return (
    <div className="banner" role="status">
      <TriangleAlert aria-hidden="true" />
      <span><strong>{names.join(' and ')} could not be loaded.</strong> The preview shows another font, and exporting has to wait.</span>
      <Button onClick={() => view.fonts.retry()}>Try again</Button>
    </div>
  );
}
