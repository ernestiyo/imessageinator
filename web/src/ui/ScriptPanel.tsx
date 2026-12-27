import { useMemo, useState } from 'react';
import { applyScript, parseScript, toScript } from '../script/script';
import { useApp, useProject } from './context';
import { Button } from './controls';
import { PanelHead } from './PanelHead';

const HELP = `Maya: are you home yet?? [typing 3s]
Me: just walked in [react ❤️]
Maya: sending it now [pause 2s] [time 9:42]
Maya: [photo]
Maya: [qr https://birthdaywishbox.com/g/demo]`;

export function ScriptPanel() {
  const { store, player, openPanel, toast } = useApp();
  const project = useProject();
  const current = useMemo(() => toScript(project), [project]);
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? current;
  const parsed = useMemo(() => parseScript(text), [text]);
  const count = parsed.drafts.length;
  const lines = text.split('\n').length;
  const bad = new Set(parsed.errors.map((e) => e.line));

  const apply = () => {
    store.update((p) => applyScript(p, parsed));
    setDraft(null);
    player.seek(0);
    openPanel('chat');
    toast(`Conversation replaced with ${count} ${count === 1 ? 'message' : 'messages'}. Undo brings the old one back.`);
  };

  return (
    <div className="panel-page">
      <PanelHead title="Script" />
      <p className="lead">Write or paste the whole chat, one message per line. Me is you, any other name is the other person.</p>
      <div className="script">
        <pre aria-hidden="true">{Array.from({ length: lines }, (_, i) => <span key={i} className={bad.has(i + 1) ? 'bad' : ''}>{i + 1}</span>)}</pre>
        <textarea aria-label="Script" aria-describedby="script-errors" spellCheck={false} rows={Math.max(12, lines + 1)} wrap="off" value={text} onChange={(e) => setDraft(e.target.value)} />
      </div>
      <div id="script-errors" aria-live="polite">
        {parsed.errors.length > 0 && <ul className="script-errors">{parsed.errors.map((e) => <li key={`${e.line}-${e.message}`}><strong>Line {e.line}:</strong> {e.message}</li>)}</ul>}
      </div>
      <div className="row-actions">
        <Button variant="primary" disabled={parsed.errors.length > 0 || count === 0 || draft === null || draft === current} onClick={apply}>Replace conversation</Button>
        {draft !== null && draft !== current && <Button variant="ghost" onClick={() => setDraft(null)}>Discard changes</Button>}
      </div>
      <details>
        <summary>What you can write</summary>
        <pre className="example">{HELP}</pre>
        <ul className="hint">
          <li><code>--- Today 9:41 AM</code> puts a date line above the next message.</li>
          <li><code>[pause 2s]</code> waits after the message. <code>[typing 3s]</code> sets the typing dots, <code>[no typing]</code> hides them.</li>
          <li><code>[react ❤️]</code> adds a tapback: an emoji, <code>haha</code>, <code>!!</code> or <code>?</code>.</li>
          <li><code>[photo]</code> is a placeholder. Photos you already added keep their place, first to first.</li>
          <li>Write <code>\n</code> for a line break inside a message.</li>
        </ul>
      </details>
    </div>
  );
}
