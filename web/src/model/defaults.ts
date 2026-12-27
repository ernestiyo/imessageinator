import { newSeed } from '../engine/prng';
import { DEFAULT_FPS, FRAME_RATES, TIMING } from '../engine/timing';
import type { Message, Participant, Project } from './types';

let counter = 0;
export const uid = (prefix = 'm'): string => {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
};

export const SAMPLE_LINK = 'https://birthdaywishbox.com/g/demo';

export const makeMessage = (patch: Partial<Message> = {}): Message => ({
  id: uid(), from: 'me', kind: 'text', text: '', photo: null, qrLink: '', qrSource: 'generated', time: '',
  dateLine: { on: false, text: '' }, pauseAfter: 0, typing: { mode: 'auto', seconds: 2 }, reaction: null, ...patch,
});

export const makeParticipant = (name = '', id = uid('p')): Participant => ({ id, name, avatar: null });

const baseProject = (): Omit<Project, 'participants' | 'messages'> => ({
  app: 'imessageinator',
  version: 1,
  seed: newSeed(),
  appearance: 'light',
  service: 'imessage',
  group: { on: false, name: 'Birthday crew', avatar: null },
  phone: {
    unread: 3, textSize: 'Large', bold: false, background: null, frame: 'none', receipt: 'delivered', showTaps: true,
    status: { time: '9:41', wifi: true, charging: false, battery: 82, showPercent: false, signal: 4 },
  },
  playback: { mode: 'type', speed: 1 },
  export: {
    size: '9:16', fps: DEFAULT_FPS, title: '', fill: { kind: 'color', color: '#14102B' },
    endScreen: 'safari', endHold: TIMING.endHoldDefault,
  },
  assets: {},
});

export function blankProject(): Project {
  const contact = makeParticipant('Maya');
  return {
    ...baseProject(),
    participants: [contact],
    messages: [makeMessage({ from: contact.id, dateLine: { on: true, text: 'Today 9:41 AM' } })],
  };
}

export function sampleProject(): Project {
  const maya = makeParticipant('Maya');
  const them = (text: string, patch: Partial<Message> = {}) => makeMessage({ from: maya.id, text, ...patch });
  const me = (text: string, patch: Partial<Message> = {}) => makeMessage({ from: 'me', text, ...patch });
  return {
    ...baseProject(),
    participants: [maya],
    messages: [
      them('are you home yet??', { dateLine: { on: true, text: 'Today 9:41 AM' } }),
      me('Just walked in, why'),
      them('ok so your present is not a normal present'),
      them('it lives in your phone', { reaction: { kind: 'question' } }),
      me('Maya what did you do 😭'),
      them('hold on, sending it now', { pauseAfter: 0.5 }),
      makeMessage({ from: maya.id, kind: 'qr', qrLink: SAMPLE_LINK, time: '9:42' }),
    ],
  };
}

/** Fills anything missing, so older or hand-edited project files still open. */
export function normalizeProject(input: unknown): Project {
  const raw = input as Partial<Project> | null;
  if (!raw || typeof raw !== 'object' || raw.app !== 'imessageinator' || !Array.isArray(raw.messages)) {
    throw new Error('This file is not an iMessageinator project.');
  }
  if ((raw.version ?? 0) > 1) throw new Error('This project was made with a newer version of iMessageinator.');
  const base = blankProject();
  const participants = Array.isArray(raw.participants) && raw.participants.length
    ? raw.participants.map((p) => ({ ...makeParticipant(), ...p }))
    : base.participants;
  const known = new Set(participants.map((p) => p.id));
  const fallback = participants[0]!.id;
  return {
    ...base,
    ...raw,
    app: 'imessageinator',
    version: 1,
    seed: Number.isFinite(raw.seed) ? Number(raw.seed) : base.seed,
    group: { ...base.group, ...raw.group },
    participants,
    messages: raw.messages.map((m) => {
      const merged = makeMessage(m);
      return {
        ...merged,
        from: merged.from === 'me' || known.has(merged.from) ? merged.from : fallback,
        dateLine: { ...makeMessage().dateLine, ...m.dateLine },
        typing: { ...makeMessage().typing, ...m.typing },
      };
    }),
    phone: { ...base.phone, ...raw.phone, status: { ...base.phone.status, ...raw.phone?.status } },
    playback: { ...base.playback, ...raw.playback },
    export: { ...base.export, ...raw.export, fps: FRAME_RATES.find((f) => f === raw.export?.fps) ?? DEFAULT_FPS, fill: { ...base.export.fill, ...raw.export?.fill } },
    assets: { ...raw.assets },
  };
}

export const participantOf = (project: Project, id: string): Participant =>
  project.participants.find((p) => p.id === id) ?? project.participants[0]!;

/** The QR message the ending uses: the last one in the chat that has a link. */
export function endingQr(project: Project): Message | null {
  for (let i = project.messages.length - 1; i >= 0; i--) {
    const m = project.messages[i]!;
    if (m.kind === 'qr') return m;
  }
  return null;
}

/** "https://www.example.com/x" → "example.com", as Safari shows it. */
export function domainOf(link: string): string {
  const text = link.trim();
  if (!text) return '';
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`).hostname.replace(/^www\./, '');
  } catch {
    return text.replace(/^https?:\/\//i, '').split(/[/?#]/)[0] ?? '';
  }
}
