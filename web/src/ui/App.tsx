import { FolderOpen, Redo2, Save, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fileName, saveBlob } from '../export';
import type { FontManager } from '../fonts/manager';
import { LARGE_FILE, projectFromFile, projectToFile } from '../model/storage';
import type { ProjectStore } from '../model/store';
import { ChatTool } from './ChatTool';
import { errorText, ShellContext, type ConfirmOptions, type Shell } from './context';
import { Button, ConfirmDialog, FileButton, Segmented } from './controls';
import type { Player } from './player';
import { rememberTool, savedTool, type Tool } from './tool';

export const AUTOSAVE_FAILED = 'imessageinator:autosave-failed';

interface Toast { id: number; message: string; tone: 'info' | 'error' }
interface Props { store: ProjectStore; player: Player; fonts: FontManager; skipFontCheck: boolean }

/** Wishbox Studio: the top bar, messages and questions, around one of the two tools. */
export function App({ store, player, fonts, skipFontCheck }: Props) {
  const [tool, setTool] = useState<Tool>(savedTool);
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
    let told = false;
    const onFail = () => {
      if (!told) toast('This browser could not save the chat, probably because its storage is full or blocked. Use Save project to keep your work.', 'error');
      told = true;
    };
    window.addEventListener(AUTOSAVE_FAILED, onFail);
    return () => window.removeEventListener(AUTOSAVE_FAILED, onFail);
  }, [toast]);

  useEffect(() => {
    if (tool !== 'chat') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio])');
      if (document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !typing && (key === 'z' || key === 'y')) {
        e.preventDefault();
        if (key === 'y' || e.shiftKey) store.redo(); else store.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, tool]);

  return (
    <ShellContext value={shell}>
      <header className="topbar">
        <h1>Wishbox Studio</h1>
        <Segmented label="Tool" value={tool} onChange={(next) => void openTool(next)} options={[{ value: 'chat', label: 'Chat video' }, { value: 'slideshow', label: 'Slideshow' }]} />
        {tool === 'chat' && <ChatActions store={store} player={player} confirm={confirm} toast={toast} />}
      </header>
      {tool === 'chat'
        ? <ChatTool store={store} player={player} />
        : <main><p className="empty">The slideshow editor is being built. Chat video works as before.</p></main>}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}><span>{t.message}</span><Button variant="ghost" iconOnly icon={<X />} aria-label="Dismiss" onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))} /></div>
        ))}
      </div>
      {question && <ConfirmDialog options={question.options} onDone={question.done} />}
    </ShellContext>
  );
}

function ChatActions({ store, player, confirm, toast }: { store: ProjectStore; player: Player } & Pick<Shell, 'confirm' | 'toast'>) {
  const project = useSyncExternalStore(store.subscribe, store.snapshot);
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
    <div className="row-actions">
      <Button variant="ghost" iconOnly icon={<Undo2 />} aria-label="Undo" disabled={!store.canUndo} onClick={() => store.undo()} />
      <Button variant="ghost" iconOnly icon={<Redo2 />} aria-label="Redo" disabled={!store.canRedo} onClick={() => store.redo()} />
      <FileButton variant="ghost" accept=".json,application/json" icon={<FolderOpen />} onFile={(f) => void open(f)}>Open project</FileButton>
      <Button variant="ghost" icon={<Save />} onClick={() => void save()}>Save project</Button>
    </div>
  );
}
