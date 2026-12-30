import { FolderOpen, Redo2, Save, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fileName, saveBlob, slideshowFileName } from '../export';
import type { FontManager } from '../fonts/manager';
import { LARGE_FILE, projectToFile } from '../model/storage';
import type { ProjectStore, UndoStore } from '../model/store';
import { openStudioFile, slideshowToFile } from '../slides/storage';
import type { SlideshowStore } from '../slides/store';
import { ChatTool } from './ChatTool';
import { errorText, ShellContext, useShell, type ConfirmOptions, type Shell } from './context';
import { Button, ConfirmDialog, FileButton, Segmented } from './controls';
import type { Player } from './player';
import { SlideshowTool } from './slides/SlideshowTool';
import type { SlideView } from './slides/view';
import { rememberTool, savedTool, type Tool } from './tool';

export const AUTOSAVE_FAILED = 'imessageinator:autosave-failed';

interface Toast { id: number; message: string; tone: 'info' | 'error' }
interface Props { store: ProjectStore; slides: SlideshowStore; player: Player; view: SlideView; fonts: FontManager; skipFontCheck: boolean }

/** Wishbox Studio: the top bar, messages and questions, around one of the two tools. */
export function App({ store, slides, player, view, fonts, skipFontCheck }: Props) {
  const [tool, setTool] = useState<Tool>(savedTool);
  const active: UndoStore<object> = tool === 'chat' ? store : slides;
  const [question, setQuestion] = useState<{ options: ConfirmOptions; done(ok: boolean): void } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const exportingRef = useRef(false);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    setQuestion({ options, done: (ok) => { setQuestion(null); resolve(ok); } });
  }), []);
  const toast = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 12_000 : 6_000);
  }, []);
  const openTool = useCallback(async (next: Tool) => {
    if (next !== tool && exportingRef.current && !(await confirm({ title: 'Stop the export?', body: 'Switching tools cancels the export that is running.', action: 'Stop export', destructive: true }))) return false;
    setTool(next);
    rememberTool(next);
    return true;
  }, [tool, confirm]);

  const shell = useMemo<Shell>(() => ({ tool, openTool, fonts, confirm, toast, exportingRef, skipFontCheck }), [tool, openTool, fonts, confirm, toast, skipFontCheck]);

  useEffect(() => {
    const told = new Set<Tool>();
    const onFail = (e: Event) => {
      const failed = (e as CustomEvent<Tool>).detail;
      if (!told.has(failed)) toast(`This browser could not save the ${failed}, probably because its storage is full or blocked. Use Save project to keep your work.`, 'error');
      told.add(failed);
    };
    window.addEventListener(AUTOSAVE_FAILED, onFail);
    return () => window.removeEventListener(AUTOSAVE_FAILED, onFail);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio])');
      if (document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !typing && (key === 'z' || key === 'y')) {
        e.preventDefault();
        if (key === 'y' || e.shiftKey) active.redo(); else active.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  return (
    <ShellContext value={shell}>
      <header className="topbar">
        <h1>Wishbox Studio</h1>
        <Segmented label="Tool" value={tool} onChange={(next) => void openTool(next)} options={(['chat', 'slideshow'] as const).map((value) => ({ value, label: TOOL_NAMES[value] }))} />
        <ProjectActions key={tool} active={active} store={store} slides={slides} player={player} />
      </header>
      {tool === 'chat'
        ? <ChatTool store={store} player={player} />
        : <SlideshowTool slides={slides} view={view} chat={store} />}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}><span>{t.message}</span><Button variant="ghost" iconOnly icon={<X />} aria-label="Dismiss" onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))} /></div>
        ))}
      </div>
      {question && <ConfirmDialog options={question.options} onDone={question.done} />}
    </ShellContext>
  );
}

const TOOL_NAMES: Record<Tool, string> = { chat: 'Chat video', slideshow: 'Slideshow' };

/** Undo, redo, open and save for the tool that is open. */
function ProjectActions({ active, store, slides, player }: { active: UndoStore<object>; store: ProjectStore; slides: SlideshowStore; player: Player }) {
  const { tool, openTool, confirm, toast } = useShell();
  useSyncExternalStore(active.subscribe, active.snapshot);
  const save = async () => {
    const file = tool === 'chat' ? projectToFile(store.project) : slideshowToFile(slides.project);
    if (file.size > LARGE_FILE && !(await confirm({ title: 'This project is large', body: `The file will be ${Math.round(file.size / 1024 / 1024)} MB because the photos are inside it. It may be slow to open or too big for email.`, action: 'Save anyway' }))) return;
    saveBlob(file, tool === 'chat' ? fileName(store.project, 'imessageinator.json') : slideshowFileName(slides.project, 'wishbox-slideshow.json'));
  };
  const open = async (file: File) => {
    try {
      const opened = await openStudioFile(file);
      if (opened.tool !== tool) {
        const name = TOOL_NAMES[opened.tool];
        const ok = await confirm({
          title: opened.tool === 'slideshow' ? 'This file is a slideshow' : 'This file is a chat',
          body: `It belongs to the ${name} tool. Opening it there replaces the ${opened.tool} you have in that tool. You can undo it.`, action: `Open in ${name}`,
        });
        if (!ok || !(await openTool(opened.tool))) return;
      }
      if (opened.tool === 'chat') {
        store.update(() => opened.project);
        player.seek(0);
      } else slides.update(() => opened.project);
      toast(`Opened ${file.name}. Undo brings the previous ${opened.tool} back.`);
    } catch (e) { toast(errorText(e), 'error'); }
  };
  return (
    <div className="row-actions">
      <Button variant="ghost" iconOnly icon={<Undo2 />} aria-label="Undo" disabled={!active.canUndo} onClick={() => active.undo()} />
      <Button variant="ghost" iconOnly icon={<Redo2 />} aria-label="Redo" disabled={!active.canRedo} onClick={() => active.redo()} />
      <FileButton variant="ghost" accept=".json,application/json" icon={<FolderOpen />} onFile={(f) => void open(f)}>Open project</FileButton>
      <Button variant="ghost" icon={<Save />} onClick={() => void save()}>Save project</Button>
    </div>
  );
}
