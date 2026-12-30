import { TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FONT_SLOTS } from '../fonts.config';
import type { ProjectStore } from '../model/store';
import { ComparePanel } from './ComparePanel';
import { AppContext, useApp, useFontStatus, useShell, type App as AppApi, type Panel } from './context';
import { Button } from './controls';
import { Conversation } from './Conversation';
import { ExportPanel } from './ExportPanel';
import { PhoneSettings } from './PhoneSettings';
import type { Player } from './player';
import { ScriptPanel } from './ScriptPanel';
import { Playback, Preview, Rail, type Overlay } from './Stage';

/** The Chat video tool: a chat script in, a video of an iPhone conversation out. */
export function ChatTool({ store, player }: { store: ProjectStore; player: Player }) {
  const shell = useShell();
  const { confirm, exportingRef } = shell;
  const [panel, setPanel] = useState<Panel>('chat');
  const [openMessage, setOpenMessage] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const panelBox = useRef<HTMLElement>(null);

  const openPanel = useCallback((next: Panel, section?: string) => {
    void (async () => {
      if (exportingRef.current && next !== 'export' && !(await confirm({ title: 'Stop the export?', body: 'Leaving this page cancels the video that is being made.', action: 'Stop export', destructive: true }))) return;
      setPanel(next);
      setTimeout(() => {
        const box = panelBox.current;
        const heading = box?.querySelector<HTMLElement>(section ? `#${section} h3` : 'h2');
        heading?.focus({ preventScroll: true });
        if (section) heading?.scrollIntoView({ block: 'start' });
        else {
          box?.scrollTo(0, 0);
          if (box && box.getBoundingClientRect().top > window.innerHeight * 0.5) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
      }, 0);
    })();
  }, [confirm, exportingRef]);

  const api = useMemo<AppApi>(() => ({ ...shell, store, player, openPanel }), [shell, store, player, openPanel]);

  const comparing = panel === 'compare';
  useEffect(() => { if (comparing) { player.setView('screen'); return () => player.setView('phone'); } }, [player, comparing]);
  useEffect(() => () => { if (player.playing) player.pause(); }, [player]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio])');
      if (document.querySelector('dialog[open]')) return;
      if (e.key === ' ' && !typing && !target.closest('button, summary, a, label, input')) { e.preventDefault(); player.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player]);

  let page: ReactNode;
  if (panel === 'phone') page = <PhoneSettings />;
  else if (panel === 'script') page = <ScriptPanel />;
  else if (panel === 'export') page = <ExportPanel />;
  else if (panel === 'compare') page = <ComparePanel overlay={overlay} onChange={setOverlay} />;
  else page = <Conversation open={openMessage} setOpen={setOpenMessage} />;

  return (
    <AppContext value={api}>
      <FontBanner />
      <main>
        <div className="stage">
          <div className="stage-top"><Rail panel={panel} /><Preview overlay={comparing ? overlay : null} /></div>
          <Playback panel={panel} />
        </div>
        <section className="panel" ref={panelBox} aria-label="Editor">{page}</section>
      </main>
    </AppContext>
  );
}

function FontBanner() {
  const { openPanel, skipFontCheck } = useApp();
  const fonts = useFontStatus();
  if (fonts.progress !== null) {
    return <div className="banner" role="status"><span>Loading a font file from this site: {Math.round(fonts.progress * 100)}%</span><progress max={1} value={fonts.progress} aria-label="Font download" /></div>;
  }
  if (!fonts.ready || skipFontCheck || fonts.missing.length === 0) return null;
  const names = fonts.missing.map((s) => FONT_SLOTS[s.slot].expected);
  const using = fonts.missing.map((s) => s.label);
  return (
    <div className="banner" role="status">
      <TriangleAlert aria-hidden="true" />
      <span><strong>Missing on this device: {names.join(' and ')}.</strong> The preview uses {[...new Set(using)].join(' and ')} instead, so it does not match an iPhone yet.</span>
      <Button onClick={() => openPanel('phone', 'fonts')}>Load fonts</Button>
    </div>
  );
}
