import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { ConfirmOptions } from './context';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: 'primary' | 'outline' | 'ghost' | 'danger'; icon?: ReactNode; iconOnly?: boolean }
export function Button({ variant = 'outline', icon, iconOnly, children, className = '', ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${variant}${iconOnly ? ' btn-icon' : ''} ${className}`} title={iconOnly ? rest['aria-label'] : undefined} {...rest}>
      {icon}{children}
    </button>
  );
}

export interface Choice<T extends string | number> { value: T; label: ReactNode; name?: string }
/** One choice out of a few, as a row of radio buttons. */
export function Segmented<T extends string | number>({ label, value, options, onChange, size }: {
  label: string; value: T; options: readonly Choice<T>[]; onChange(v: T): void; size?: 'small';
}) {
  const name = useId();
  return (
    <div className={`segmented${size ? ` segmented-${size}` : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={String(o.value)} title={o.name}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} aria-label={o.name} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

export function Switch({ label, checked, onChange, hint }: { label: ReactNode; checked: boolean; onChange(v: boolean): void; hint?: string }) {
  return (
    <label className="switch">
      <span>{label}{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label><span className="field-label">{label}</span>{children}</label>
      {error ? <p className="field-error">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

/** A labelled group whose control brings its own names, such as a row of radio buttons. */
export function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <div className="field"><span className="field-label">{label}</span>{children}{hint && <p className="hint">{hint}</p>}</div>;
}

export function FileButton({ children, accept, onFile, icon, variant = 'outline', label, multiple, disabled }: {
  children?: ReactNode; accept: string; onFile(file: File): void; icon?: ReactNode; variant?: 'outline' | 'ghost'; label?: string; multiple?: boolean; disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant={variant} icon={icon} iconOnly={!children} aria-label={label} disabled={disabled} onClick={() => input.current?.click()}>{children}</Button>
      <input
        ref={input} type="file" accept={accept} multiple={multiple} hidden aria-label={label ?? 'File'}
        onChange={(e) => { for (const f of [...(e.target.files ?? [])]) onFile(f); e.target.value = ''; }}
      />
    </>
  );
}

export function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return <section className="section" id={id}><h3 tabIndex={-1}>{title}</h3>{children}</section>;
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={heading} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-body"><h2 id={heading}>{title}</h2>{children}</div>
    </dialog>
  );
}

export function ConfirmDialog({ options, onDone }: { options: ConfirmOptions; onDone(ok: boolean): void }) {
  return (
    <Dialog title={options.title} onClose={() => onDone(false)}>
      <p>{options.body}</p>
      <div className="dialog-actions">
        <Button onClick={() => onDone(false)}>Cancel</Button>
        <Button variant={options.destructive ? 'danger' : 'primary'} onClick={() => onDone(true)}>{options.action}</Button>
      </div>
    </Dialog>
  );
}
