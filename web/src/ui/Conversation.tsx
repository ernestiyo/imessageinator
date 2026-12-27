import { ChevronDown, FileText, MessageCirclePlus, Plus, Trash2, Upload, UserPlus, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { blankProject, makeMessage, makeParticipant } from '../model/defaults';
import { photoToAsset } from '../model/storage';
import type { Participant } from '../model/types';
import { AvatarImage } from './Avatar';
import { errorText, useApp, useProject } from './context';
import { Button, FileButton } from './controls';
import { MessageRow } from './MessageRow';

export function Conversation({ open, setOpen }: { open: string | null; setOpen(id: string | null): void }) {
  const { store, player, openPanel, confirm } = useApp();
  const project = useProject();
  const list = useRef<HTMLOListElement>(null);
  const { messages } = project;

  // Keep the edited message in view on the phone, also while typing its text.
  const openIndex = messages.findIndex((m) => m.id === open);
  useEffect(() => { if (openIndex >= 0) player.showMessage(openIndex); }, [player, openIndex, project]);

  const add = () => {
    const last = store.project.messages.at(-1);
    const contact = store.project.participants[0]!.id;
    // People usually take turns, so the new message comes from the other side.
    const message = makeMessage({ from: !last || last.from === 'me' ? contact : 'me' });
    store.update((p) => ({ ...p, messages: [...p.messages, message] }));
    setOpen(message.id);
  };
  const addRef = useRef(add);
  useEffect(() => { addRef.current = add; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !document.querySelector('dialog[open]')) { e.preventDefault(); addRef.current(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const newChat = async () => {
    if (!(await confirm({ title: 'Start a new chat?', body: 'This clears the messages, the contact and the phone settings. You can undo it.', action: 'Start new chat' }))) return;
    const fresh = blankProject();
    store.update(() => fresh);
    setOpen(fresh.messages[0]!.id);
    player.seek(0);
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= messages.length || from === to) return;
    store.update((p) => {
      const next = [...p.messages];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      return { ...p, messages: next };
    });
  };
  const duplicate = (index: number) => {
    const copy = { ...makeMessage(messages[index]), id: makeMessage().id };
    store.update((p) => ({ ...p, messages: p.messages.toSpliced(index + 1, 0, copy) }));
    setOpen(copy.id);
  };
  const remove = (index: number) => {
    store.update((p) => ({ ...p, messages: p.messages.toSpliced(index, 1) }));
    if (messages[index]!.id === open) setOpen(null);
  };

  return (
    <div className="panel-page">
      <header className="panel-head">
        <h2 tabIndex={-1}>Conversation</h2>
        <div className="row-actions">
          <Button variant="ghost" icon={<MessageCirclePlus />} onClick={() => void newChat()}>New chat</Button>
          <Button variant="ghost" icon={<Users />} aria-pressed={project.group.on} onClick={() => store.update((p) => ({ ...p, group: { ...p.group, on: !p.group.on }, participants: !p.group.on && p.participants.length < 2 ? [...p.participants, makeParticipant('Leo')] : p.participants }))}>Group chat</Button>
          <Button variant="ghost" icon={<FileText />} onClick={() => openPanel('script')}>Script</Button>
        </div>
      </header>
      {project.group.on ? <GroupPeople /> : <PersonRow person={project.participants[0]!} label="Contact name" />}
      <ol className="messages" ref={list}>
        {messages.map((m, i) => (
          <MessageRow key={m.id} message={m} index={i} total={messages.length} open={m.id === open} project={project}
            onToggle={() => setOpen(m.id === open ? null : m.id)} onMove={move} onDuplicate={duplicate} onRemove={remove} list={list} />
        ))}
      </ol>
      {messages.length === 0 && <p className="empty">No messages yet. Add the first one, or paste a whole chat with Script.</p>}
      <div className="add-row">
        <Button className="btn-wide" icon={<Plus />} onClick={add}>Add message</Button>
        <p className="hint">Ctrl or ⌘ + Enter adds the next message while you type.</p>
      </div>
    </div>
  );
}

function PersonRow({ person, label, onRemove }: { person: Participant; label: string; onRemove?: () => void }) {
  const { store, toast } = useApp();
  const change = (patch: Partial<Participant>, key = '') =>
    store.update((p) => ({ ...p, participants: p.participants.map((x) => (x.id === person.id ? { ...x, ...patch } : x)) }), key && `${person.id}:${key}`);
  const upload = async (file: File) => {
    try {
      const asset = await photoToAsset(file, 512);
      store.withAsset(asset, (p) => ({ ...p, participants: p.participants.map((x) => (x.id === person.id ? { ...x, avatar: asset.id } : x)) }));
    } catch (e) { toast(errorText(e), 'error'); }
  };
  return (
    <div className="person">
      <AvatarImage person={person} />
      <input type="text" value={person.name} aria-label={label} placeholder="Name" onChange={(e) => change({ name: e.target.value }, 'name')} />
      <FileButton variant="ghost" accept="image/*" icon={<Upload />} label={`Upload a photo for ${person.name || 'this person'}`} onFile={(f) => void upload(f)} />
      {person.avatar && <Button variant="ghost" onClick={() => change({ avatar: null })}>Remove photo</Button>}
      {onRemove && <Button variant="ghost" iconOnly icon={<Trash2 />} aria-label={`Remove ${person.name || 'this person'} from the group`} onClick={onRemove} />}
    </div>
  );
}

function GroupPeople() {
  const { store, toast } = useApp();
  const project = useProject();
  const [open, setOpen] = useState(true);
  const { group, participants } = project;
  const uploadGroup = async (file: File) => {
    try {
      const asset = await photoToAsset(file, 512);
      store.withAsset(asset, (p) => ({ ...p, group: { ...p.group, avatar: asset.id } }));
    } catch (e) { toast(errorText(e), 'error'); }
  };
  const removePerson = (id: string) => store.update((p) => {
    const rest = p.participants.filter((x) => x.id !== id);
    return { ...p, participants: rest, messages: p.messages.map((m) => (m.from === id ? { ...m, from: rest[0]!.id } : m)) };
  });
  return (
    <div className="group">
      <div className="person">
        <AvatarImage person={{ name: group.name, avatar: group.avatar }} />
        <input type="text" value={group.name} aria-label="Group name" placeholder="Group name" onChange={(e) => store.update((p) => ({ ...p, group: { ...p.group, name: e.target.value } }), 'group:name')} />
        <FileButton variant="ghost" accept="image/*" icon={<Upload />} label="Upload a group photo" onFile={(f) => void uploadGroup(f)} />
        {group.avatar && <Button variant="ghost" onClick={() => store.update((p) => ({ ...p, group: { ...p.group, avatar: null } }))}>Remove photo</Button>}
        <Button variant="ghost" iconOnly icon={<ChevronDown className={open ? 'flip' : ''} />} aria-expanded={open} aria-label="Group members" onClick={() => setOpen(!open)} />
      </div>
      {open && (
        <div className="members">
          {participants.map((p) => <PersonRow key={p.id} person={p} label="Member name" onRemove={participants.length > 1 ? () => removePerson(p.id) : undefined} />)}
          <Button variant="ghost" icon={<UserPlus />} onClick={() => store.update((p) => ({ ...p, participants: [...p.participants, makeParticipant('')] }))}>Add person</Button>
        </div>
      )}
    </div>
  );
}

