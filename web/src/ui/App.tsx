import { FolderOpen, Redo2, Save, TriangleAlert, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fileName, saveBlob } from '../export';
import type { FontManager } from '../fonts/manager';
import { FONT_SLOTS } from '../fonts.config';
import { LARGE_FILE, projectFromFile, projectToFile } from '../model/storage';
import type { ProjectStore } from '../model/store';
import { ComparePanel } from './ComparePanel';
import { AppContext, errorText, useApp, useFontStatus, useProject, type App as AppApi, type ConfirmOptions, type Panel } from './context';
import { Button, ConfirmDialog, FileButton } from './controls';
import { Conversation } from './Conversation';
import { ExportPanel } from './ExportPanel';
import { PhoneSettings } from './PhoneSettings';
import type { Player } from './player';
import { ScriptPanel } from './ScriptPanel';
import { Playback, Preview, Rail, type Overlay } from './Stage';

export const AUTOSAVE_FAILED = 'imessageinator:autosave-failed';

interface Toast { id: number; message: string; tone: 'info' | 'error' }

export function App({ store, player, fonts, skipFontCheck }: { store: ProjectStore; player: Player; fonts: FontManager; skipFontCheck: boolean }) {
  const [panel, setPanel] = useState<Panel>('chat');
  const [openMessage, setOpenMessage] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [question, setQuestion] = useState<{ options: ConfirmOptions; done(ok: boolean): void } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const exportingRef = useRef(false);
  const panelBox = useRef<HTMLElement>(null);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    setQuestion({ options, done: (ok) => { setQuestion(null); resolve(ok); } });
  }), []);
  const toast = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 12_000 : 6_000);
  }, []);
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
  }, [confirm]);

  const api = useMemo<AppApi>(() => ({ store, player, fonts, openPanel, confirm, toast, exportingRef, skipFontCheck }), [store, player, fonts, openPanel, confirm, toast, skipFontCheck]);

  useEffect(() => {
    let told = false;
    const onFail = () => {
      if (!told) toast('This browser could not save the chat, probably because its storage is full or blocked. Use Save project to keep your work.', 'error');
      told = true;
    };
    window.addEventListener(AUTOSAVE_FAILED, onFail);
    return () => window.removeEventListener(AUTOSAVE_FAILED, onFail);
  }, [toast]);

  const comparing = panel === 'compare';
  useEffect(() => { if (comparing) { player.setView('screen'); return () => player.setView('phone'); } }, [player, comparing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio])');
      if (document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !typing && (key === 'z' || key === 'y')) {
        e.preventDefault();
        if (key === 'y' || e.shiftKey) store.redo(); else store.undo();
      } else if (e.key === ' ' && !typing && !target.closest('button, summary, a, label, input')) { e.preventDefault(); player.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, player]);

  let page: ReactNode;
  if (panel === 'phone') page = <PhoneSettings />;
  else if (panel === 'script') page = <ScriptPanel />;
  else if (panel === 'export') page = <ExportPanel />;
  else if (panel === 'compare') page = <ComparePanel overlay={overlay} onChange={setOverlay} />;
  else page = <Conversation open={openMessage} setOpen={setOpenMessage} />;

  return (
    <AppContext value={api}>
      <TopBar />
      <FontBanner />
      <main>
        <div className="stage">
          <div className="stage-top"><Rail panel={panel} /><Preview overlay={comparing ? overlay : null} /></div>
          <Playback panel={panel} />
        </div>
        <section className="panel" ref={panelBox} aria-label="Editor">{page}</section>
      </main>
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}><span>{t.message}</span><Button variant="ghost" iconOnly icon={<X />} aria-label="Dismiss" onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))} /></div>
        ))}
      </div>
      {question && <ConfirmDialog options={question.options} onDone={question.done} />}
    </AppContext>
  );
}

function TopBar() {
  const { store, player, confirm, toast } = useApp();
  const project = useProject();
  const save = async () => {
    const file = projectToFile(project);
    if (file.size > LARGE_FILE && !(await confirm({ title: 'This project is large', body: `The file will be ${Math.round(file.size / 1024 / 1024)} MB because the photos are inside it. It may be slow to open or too big for email.`, action: 'Save anyway' }))) return;
    saveBlob(file, fileName(project, 'imessageinator.json'));
  };
  const open = async (file: File) => {
    try {
      const next = await projectFromFile(file);
      store.update(() => next);
      player.seek(0);
      toast(`Opened ${file.name}. Undo brings the previous chat back.`);
    } catch (e) { toast(errorText(e), 'error'); }
  };
  return (
    <header className="topbar">
      <h1>iMessageinator</h1>
      <div className="row-actions">
        <Button variant="ghost" iconOnly icon={<Undo2 />} aria-label="Undo" disabled={!store.canUndo} onClick={() => store.undo()} />
        <Button variant="ghost" iconOnly icon={<Redo2 />} aria-label="Redo" disabled={!store.canRedo} onClick={() => store.redo()} />
        <FileButton variant="ghost" accept=".json,application/json" icon={<FolderOpen />} onFile={(f) => void open(f)}>Open project</FileButton>
        <Button variant="ghost" icon={<Save />} onClick={() => void save()}>Save project</Button>
      </div>
    </header>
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
