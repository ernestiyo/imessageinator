import { ArrowDown, ArrowUp, ChevronDown, Copy, GripVertical, ImageIcon, QrCode, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type RefObject } from 'react';
import { domainOf, participantOf } from '../model/defaults';
import { photoToAsset } from '../model/storage';
import type { Message, Project, Reaction, ReactionKind } from '../model/types';
import { isClockTime, reactionFromText } from '../script/script';
import { errorText, useApp } from './context';
import { Button, Field, FileButton, Row, Segmented, Switch } from './controls';

interface Props {
  message: Message; index: number; total: number; open: boolean; project: Project;
  onToggle(): void; onMove(from: number, to: number): void; onDuplicate(i: number): void; onRemove(i: number): void;
  list: RefObject<HTMLOListElement | null>;
}

const REACTIONS: { kind: ReactionKind; label: string; name: string }[] = [
  { kind: 'heart', label: '❤️', name: 'Heart' }, { kind: 'thumbsUp', label: '👍', name: 'Thumbs up' }, { kind: 'thumbsDown', label: '👎', name: 'Thumbs down' },
  { kind: 'haha', label: 'Haha', name: 'Haha' }, { kind: 'exclaim', label: '!!', name: 'Exclamation marks' }, { kind: 'question', label: '?', name: 'Question mark' },
];
const reactionLabel = (r: Reaction) => (r.kind === 'emoji' ? r.emoji : REACTIONS.find((x) => x.kind === r.kind)?.label);

export function MessageRow(props: Props) {
  const { message: m, index, total, open, project, onToggle, onMove, onDuplicate, onRemove, list } = props;
  const mine = m.from === 'me';
  const sender = mine ? 'You' : project.group.on ? participantOf(project, m.from).name || 'Them' : 'Them';
  const [drag, setDrag] = useState<{ dy: number; to: number } | null>(null);
  const start = useRef(0);

  const targetAt = (y: number): number => {
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    let to = 0;
    rows.forEach((row, i) => {
      const box = row.getBoundingClientRect();
      if (i !== index && y > box.top + box.height / 2) to += 1;
    });
    return to;
  };
  const summary = m.kind === 'photo' ? 'Photo' : m.kind === 'qr' ? (m.qrSource === 'upload' ? 'QR code image' : 'QR code') + (domainOf(m.qrLink) ? ` · ${domainOf(m.qrLink)}` : '') : m.text.trim() || 'Empty message';

  return (
    <li className={`message${open ? ' is-open' : ''}${drag ? ' is-dragged' : ''}`} style={drag ? { transform: `translateY(${drag.dy}px)` } : undefined} data-drop={drag ? drag.to + 1 : undefined}>
      <div className="message-head">
        <span
          className="grip" aria-hidden="true"
          onPointerDown={(e) => { if (e.button !== 0) return; start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ dy: 0, to: index }); }}
          onPointerMove={(e) => { if (drag) setDrag({ dy: e.clientY - start.current, to: targetAt(e.clientY) }); }}
          onPointerUp={() => { if (drag) { setDrag(null); onMove(index, drag.to); } }}
          onPointerCancel={() => setDrag(null)}
        ><GripVertical /></span>
        <button type="button" className="message-toggle" aria-expanded={open} onClick={onToggle}>
          <span className="number">{drag ? drag.to + 1 : index + 1}</span>
          <span className={`chip ${mine ? 'chip-me' : 'chip-them'}`}>{sender}</span>
          {m.kind === 'photo' && <ImageIcon />}{m.kind === 'qr' && <QrCode />}
          <span className={`summary${m.kind === 'text' && !m.text.trim() ? ' is-empty' : ''}`}>{summary}</span>
          {m.reaction && <span className="mini">{reactionLabel(m.reaction)}</span>}
          <ChevronDown className={open ? 'flip' : ''} />
        </button>
        <div className="message-tools">
          <Button variant="ghost" iconOnly icon={<ArrowUp />} aria-label={`Move message ${index + 1} up`} disabled={index === 0} onClick={() => onMove(index, index - 1)} />
          <Button variant="ghost" iconOnly icon={<ArrowDown />} aria-label={`Move message ${index + 1} down`} disabled={index === total - 1} onClick={() => onMove(index, index + 1)} />
          <Button variant="ghost" iconOnly icon={<Copy />} aria-label={`Duplicate message ${index + 1}`} onClick={() => onDuplicate(index)} />
          <Button variant="ghost" iconOnly icon={<Trash2 />} aria-label={`Delete message ${index + 1}`} onClick={() => onRemove(index)} />
        </div>
      </div>
      {open && <MessageEditor message={m} project={project} onDuplicate={() => onDuplicate(index)} />}
    </li>
  );
}

const PAUSES = [0, 0.5, 1, 2, 4];

function MessageEditor({ message: m, project, onDuplicate }: { message: Message; project: Project; onDuplicate(): void }) {
  const { store, toast } = useApp();
  const [emoji, setEmoji] = useState(m.reaction?.kind === 'emoji' ? m.reaction.emoji ?? '' : '');
  const set = (patch: Partial<Message>, field = '') => store.message(m.id, patch, field);
  const asset = m.photo ? project.assets[m.photo] : undefined;
  const upload = async (file: File) => {
    try {
      const added = await photoToAsset(file);
      store.withAsset(added, (p) => ({ ...p, messages: p.messages.map((x) => (x.id === m.id ? { ...x, photo: added.id } : x)) }));
    } catch (e) { toast(errorText(e), 'error'); }
  };
  const mine = m.from === 'me';
  const pauses = PAUSES.includes(m.pauseAfter) ? PAUSES : [...PAUSES, m.pauseAfter].sort((a, b) => a - b);
  const contact = project.participants[0]!;
  const picker = (label: string) => (
    <div className="photo-pick">
      {asset && <img src={asset.dataUrl} alt="" />}
      <FileButton accept="image/*" icon={<Upload />} onFile={(f) => void upload(f)}>{asset ? 'Replace' : label}</FileButton>
      {asset && <Button variant="ghost" onClick={() => set({ photo: null })}>Remove</Button>}
    </div>
  );

  return (
    <div className="editor">
      <div className="pair">
        <Row label="From">
          {project.group.on
            ? (
              <select aria-label="Sender" value={m.from} onChange={(e) => set({ from: e.target.value })}>
                <option value="me">You</option>
                {project.participants.map((p) => <option key={p.id} value={p.id}>{p.name || 'Unnamed'}</option>)}
              </select>
            )
            : <Segmented label="Sender" value={mine ? 'me' : contact.id} onChange={(from) => set({ from })} options={[{ value: contact.id, label: 'Them' }, { value: 'me', label: 'You' }]} />}
        </Row>
        <Row label="Type">
          <Segmented label="Message type" value={m.kind} onChange={(kind) => set({ kind })} options={[{ value: 'text', label: 'Text' }, { value: 'photo', label: 'Photo' }, { value: 'qr', label: 'QR code' }]} />
        </Row>
      </div>

      {m.kind === 'text' && (
        <Field label="Text"><textarea rows={2} value={m.text} autoFocus onChange={(e) => set({ text: e.target.value }, 'text')} /></Field>
      )}
      {m.kind === 'photo' && <Row label="Photo">{picker('Choose photo')}</Row>}
      {m.kind === 'qr' && (
        <>
          <Row label="QR code"><Segmented label="QR code source" value={m.qrSource} onChange={(qrSource) => set({ qrSource })} options={[{ value: 'generated', label: 'Make one from the link' }, { value: 'upload', label: 'Use my image' }]} /></Row>
          <Field label={m.qrSource === 'upload' ? 'Link it opens' : 'Gift link'} hint={m.qrSource === 'upload' ? 'The menu and Safari show this address. It should match your code.' : 'The code in the video works, so viewers can scan it.'}>
            <input type="url" inputMode="url" value={m.qrLink} placeholder="https://birthdaywishbox.com/g/…" onChange={(e) => set({ qrLink: e.target.value }, 'link')} />
          </Field>
          {m.qrSource === 'upload' && <Row label="Your QR image">{picker('Choose image')}</Row>}
        </>
      )}

      <div className="pair">
        <Field label="Status bar time" hint="Changes the clock from here on." error={m.time.trim() && !isClockTime(m.time) ? 'Write the time like 9:42.' : undefined}>
          <input type="text" value={m.time} placeholder="No change" onChange={(e) => set({ time: e.target.value }, 'time')} />
        </Field>
        <Field label="Pause after">
          <select value={m.pauseAfter} onChange={(e) => set({ pauseAfter: Number(e.target.value) })}>
            {pauses.map((s) => <option key={s} value={s}>{s === 0 ? 'None' : `${s} s`}</option>)}
          </select>
        </Field>
      </div>

      <Switch label="Date line above" checked={m.dateLine.on} onChange={(on) => set({ dateLine: { on, text: m.dateLine.text || 'Today 9:41 AM' } })} />
      {m.dateLine.on && <input type="text" aria-label="Date line text" value={m.dateLine.text} placeholder="Today 9:41 AM" onChange={(e) => set({ dateLine: { on: true, text: e.target.value } }, 'date')} />}

      {!mine && (
        <Row label="Typing dots before">
          <div className="inline">
            <Segmented label="Typing dots" value={m.typing.mode} onChange={(mode) => set({ typing: { ...m.typing, mode } })} options={[{ value: 'auto', label: 'Auto' }, { value: 'fixed', label: 'Fixed' }, { value: 'off', label: 'Off' }]} />
            {m.typing.mode === 'fixed' && (
              <label className="suffix"><input type="number" min={0.2} max={60} step={0.1} value={m.typing.seconds} aria-label="Typing seconds" onChange={(e) => { const s = e.target.valueAsNumber; if (Number.isFinite(s)) set({ typing: { mode: 'fixed', seconds: Math.min(60, Math.max(0, s)) } }, 'typing'); }} /> s</label>
            )}
          </div>
        </Row>
      )}

      <Row label="Tapback">
        <div className="tapbacks">
          {REACTIONS.map((r) => (
            <button key={r.kind} type="button" className="tapback" aria-label={r.name} aria-pressed={m.reaction?.kind === r.kind} onClick={() => set({ reaction: m.reaction?.kind === r.kind ? null : { kind: r.kind } })}>{r.label}</button>
          ))}
          <input type="text" className="tapback-emoji" value={emoji} placeholder="Emoji" aria-label="Other emoji" aria-invalid={emoji.trim() !== '' && !reactionFromText(emoji)}
            onChange={(e) => {
              setEmoji(e.target.value);
              const value = e.target.value.trim();
              const reaction = reactionFromText(value);
              if (reaction?.kind === 'emoji') set({ reaction }, 'emoji');
              else if (!value && m.reaction?.kind === 'emoji') set({ reaction: null });
            }} />
        </div>
      </Row>
      <div className="editor-tools"><Button icon={<Copy />} onClick={onDuplicate}>Duplicate</Button></div>
    </div>
  );
}
