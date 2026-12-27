import { makeMessage, makeParticipant, participantOf } from '../model/defaults';
import type { Message, Participant, Project, Reaction, ReactionKind } from '../model/types';
import { graphemes, isEmoji } from '../engine/text';

/**
 * Plain-text form of a chat, one message per line:
 *   --- Today 9:41 AM
 *   Maya: are you home yet?? [typing 3s] [react ❤️] [pause 2s] [time 9:42]
 *   Me: just walked in
 *   Maya: [photo]
 *   Maya: [qr https://example.com/gift]
 */
export interface ScriptError { line: number; message: string }
interface Draft { from: string; patch: Partial<Message> }
export interface ParsedScript { drafts: Draft[]; names: string[]; errors: ScriptError[] }

const ME = /^(me|you)$/i;
const TAG = /(?<!\\)\[(pause|typing|no typing|react|time)\b([^\]]*)\]/gi;
const KNOWN_TAG = /\[(?=(?:pause|typing|no typing|react|time|qr|photo)\b)/gi;
const REACTIONS: [ReactionKind, string, string[]][] = [
  ['heart', '❤️', ['❤', '❤️', 'heart', 'love']], ['thumbsUp', '👍', ['👍', 'like', 'thumbs up']], ['thumbsDown', '👎', ['👎', 'dislike', 'thumbs down']],
  ['haha', 'haha', ['haha']], ['exclaim', '!!', ['!!', '‼️', '‼']], ['question', '?', ['?', '❓']],
];

const escape = (text: string) => text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(KNOWN_TAG, '\\[');
const unescape = (text: string) => text.replace(/\\(\\|n|\[)/g, (_, c: string) => (c === 'n' ? '\n' : c));

export function reactionToText(r: Reaction): string {
  return r.kind === 'emoji' ? r.emoji ?? '' : REACTIONS.find(([kind]) => kind === r.kind)![1];
}
export function reactionFromText(text: string): Reaction | null {
  const value = text.trim();
  const known = REACTIONS.find(([, , names]) => names.includes(value.toLowerCase()));
  if (known) return { kind: known[0] };
  return graphemes(value).length === 1 && isEmoji(value) ? { kind: 'emoji', emoji: value } : null;
}

const seconds = (text: string): number | null => {
  const m = /^\s*(\d+(?:\.\d+)?)\s*s?\s*$/i.exec(text);
  return m ? Number(m[1]) : null;
};
export const isClockTime = (text: string): boolean => {
  const m = /^(\d{1,2}):(\d{2})(\s*[ap]m)?$/i.exec(text.trim());
  return !!m && Number(m[1]) < 24 && Number(m[2]) < 60;
};

export function parseScript(source: string): ParsedScript {
  const drafts: Draft[] = [];
  const names: string[] = [];
  const errors: ScriptError[] = [];
  let date: { text: string; line: number } | null = null;

  source.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const fail = (message: string) => errors.push({ line, message });
    const text = raw.trim();
    if (!text) return;
    if (/^-{3,}/.test(text)) {
      const label = text.replace(/^-+\s*/, '');
      if (!label) fail('Add the date after the dashes, such as "--- Today 9:41 AM".');
      else date = { text: label, line };
      return;
    }
    const colon = text.indexOf(':');
    const name = colon > 0 ? text.slice(0, colon).trim() : '';
    if (!name || name.startsWith('[')) { fail('Start the line with a name and a colon, such as "Me: hello".'); return; }

    const patch: Partial<Message> = {};
    let bad = false;
    let body = text.slice(colon + 1).replace(TAG, (_all, tag: string, value: string) => {
      const problem = readTag(patch, tag.toLowerCase(), value.trim());
      if (problem) { fail(problem); bad = true; }
      return '';
    }).trim();
    const qr = /^\[qr\b\s*([^\]]*)\]$/i.exec(body);
    if (/^\[photo\]$/i.test(body)) { patch.kind = 'photo'; body = ''; }
    else if (qr) {
      patch.kind = 'qr';
      patch.qrLink = qr[1]!.trim();
      if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(patch.qrLink)) { fail('The QR line needs a full link, such as [qr https://example.com/gift].'); bad = true; }
      body = '';
    } else if (/(?<!\\)\[(qr\b[^\]]*|photo)\]/i.test(body)) { fail('Put [photo] or [qr …] on a line of its own, without other text.'); bad = true; }
    else if (!body) { fail('This message has no text.'); bad = true; }
    if (bad) return;

    const mine = ME.test(name);
    const from = mine ? 'me' : names.find((n) => n.toLowerCase() === name.toLowerCase()) ?? name;
    if (!mine && !names.includes(from)) names.push(from);
    if (date) { patch.dateLine = { on: true, text: date.text }; date = null; }
    drafts.push({ from, patch: { ...patch, text: unescape(body) } });
  });
  const pending = date as { text: string; line: number } | null;
  if (pending) errors.push({ line: pending.line, message: 'A date line needs a message below it.' });
  errors.sort((a, b) => a.line - b.line);
  return { drafts, names, errors };
}

function readTag(patch: Partial<Message>, tag: string, value: string): string | null {
  if (tag === 'no typing') { patch.typing = { mode: 'off', seconds: 2 }; return null; }
  if (tag === 'time') {
    if (!isClockTime(value)) return 'Write the time like [time 9:42].';
    patch.time = value;
    return null;
  }
  if (tag === 'react') {
    const reaction = reactionFromText(value);
    if (!reaction) return 'Use one emoji, haha, !! or ? in [react …].';
    patch.reaction = reaction;
    return null;
  }
  const s = seconds(value);
  if (s === null) return `Write a number of seconds, such as [${tag} 2s].`;
  if (s > 60) return `[${tag} …] can be at most 60 seconds.`;
  if (tag === 'pause') patch.pauseAfter = s;
  else patch.typing = { mode: 'fixed', seconds: s };
  return null;
}

/** Replaces the conversation. Photos and uploaded QR images are kept by position: the first photo line keeps the first photo. */
export function applyScript(project: Project, script: ParsedScript): Project {
  const { drafts, names } = script;
  const people: Participant[] = [...project.participants];
  const idOf = new Map<string, string>();
  const unmatched: string[] = [];
  for (const name of names) {
    const match = people.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
    if (match) idOf.set(name, match.id);
    else unmatched.push(name);
  }
  for (const name of unmatched) {
    // In a one-to-one chat, a new name simply renames the contact.
    const contact = people[0]!;
    if (!project.group.on && names.length === 1) {
      people[0] = { ...contact, name };
      idOf.set(name, contact.id);
    } else {
      const free = people.findIndex((p) => !p.name.trim() && ![...idOf.values()].includes(p.id));
      const person = free >= 0 ? { ...people[free]!, name } : makeParticipant(name);
      if (free >= 0) people[free] = person;
      else people.push(person);
      idOf.set(name, person.id);
    }
  }
  const group = project.group.on || names.length > 1;
  if (!group && names.length === 1) {
    // Keep the speaker first, because a one-to-one chat shows the first participant.
    people.sort((a, b) => Number(b.id === idOf.get(names[0]!)) - Number(a.id === idOf.get(names[0]!)));
  }

  const photos = project.messages.filter((m) => m.kind === 'photo');
  const codes = project.messages.filter((m) => m.kind === 'qr');
  const messages = drafts.map(({ from, patch }) => {
    const base = makeMessage({ ...patch, from: from === 'me' ? 'me' : idOf.get(from)! });
    if (base.kind === 'photo') base.photo = photos.shift()?.photo ?? null;
    if (base.kind === 'qr') {
      const old = codes.shift();
      if (old?.qrSource === 'upload') { base.qrSource = 'upload'; base.photo = old.photo; }
    }
    return base;
  });
  return { ...project, participants: people, group: { ...project.group, on: group }, messages };
}

export function toScript(project: Project): string {
  const lines: string[] = [];
  for (const m of project.messages) {
    if (m.kind === 'text' && !m.text.trim()) continue;
    if (m.dateLine.on && m.dateLine.text.trim()) lines.push(`--- ${m.dateLine.text.trim()}`);
    const name = m.from === 'me' ? 'Me' : participantOf(project, m.from).name.replace(/[:\n]/g, ' ').trim() || 'Them';
    const parts = [m.kind === 'photo' ? '[photo]' : m.kind === 'qr' ? `[qr ${m.qrLink.trim()}]` : escape(m.text.trim())];
    if (m.typing.mode === 'off') parts.push('[no typing]');
    if (m.typing.mode === 'fixed') parts.push(`[typing ${m.typing.seconds}s]`);
    if (m.reaction) parts.push(`[react ${reactionToText(m.reaction)}]`);
    if (m.time.trim()) parts.push(`[time ${m.time.trim()}]`);
    if (m.pauseAfter > 0) parts.push(`[pause ${m.pauseAfter}s]`);
    lines.push(`${name}: ${parts.join(' ')}`);
  }
  return lines.join('\n');
}
