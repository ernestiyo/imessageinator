/** A plain-text script with line numbers, and its errors per line. */
export function ScriptEditor({ text, errors, onChange }: { text: string; errors: { line: number; message: string }[]; onChange(text: string): void }) {
  const lines = text.split('\n').length;
  const bad = new Set(errors.map((e) => e.line));
  return (
    <>
      <div className="script">
        <pre aria-hidden="true">{Array.from({ length: lines }, (_, i) => <span key={i} className={bad.has(i + 1) ? 'bad' : ''}>{i + 1}</span>)}</pre>
        <textarea aria-label="Script" aria-describedby="script-errors" spellCheck={false} rows={Math.max(12, lines + 1)} wrap="off" value={text} onChange={(e) => onChange(e.target.value)} />
      </div>
      <div id="script-errors" aria-live="polite">
        {errors.length > 0 && <ul className="script-errors">{errors.map((e) => <li key={`${e.line}-${e.message}`}><strong>Line {e.line}:</strong> {e.message}</li>)}</ul>}
      </div>
    </>
  );
}
