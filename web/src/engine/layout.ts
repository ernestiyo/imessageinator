import type { Message, Project } from '../model/types';
import { CHAT, DYNAMIC_TYPE, INPUT, KEYBOARD, SCREEN, TAPBACK, TYPE, TYPING_BUBBLE } from './ios-metrics';
import { bigEmojiCount, type Block, type Shaper, type Spec } from './text';

export interface Measured {
  id: string;
  msg: Message;
  mine: boolean;
  kind: 'text' | 'emoji' | 'photo';
  w: number;
  h: number;
  block: Block | null;
  emojiCount: number;
}

/** What the conversation contains at one moment. The layout is a pure function of it. */
export interface ChatState {
  /** Messages on screen. */
  count: number;
  /** Participant who is typing. */
  typing: string | null;
  receipt: { id: string; kind: 'delivered' | 'read'; time: string } | null;
  /** The first `reactions` messages show their tapback. */
  reactions: number;
}

export interface Item {
  key: string;
  type: 'date' | 'name' | 'msg' | 'typing' | 'receipt';
  x: number;
  y: number;
  w: number;
  h: number;
  index: number;
  label?: string;
  text?: string;
  tail?: boolean;
  avatar?: string;
  reaction?: boolean;
}
export interface ChatLayout { items: Item[]; byKey: Map<string, Item>; height: number }

export const bodySize = (p: Project): number => DYNAMIC_TYPE[p.phone.textSize];
export const weightOf = (p: Project, weight: number): number => (p.phone.bold ? Math.min(900, weight + 200) : weight);
export const bodySpec = (p: Project): Spec => ({ size: bodySize(p), weight: weightOf(p, 400) });
/** Secondary text grows with Dynamic Type too, but more slowly. */
export const smallScale = (p: Project): number => 1 + (bodySize(p) / 17 - 1) * 0.6;

export function photoSize(w: number, h: number): { w: number; h: number } {
  const a = Math.max(0.2, Math.min(5, w / Math.max(1, h)));
  if (a >= 1) {
    const pw = CHAT.photoSquare + (CHAT.photoMaxW - CHAT.photoSquare) * Math.min(1, (a - 1) / 0.33);
    return { w: pw, h: pw / a };
  }
  const ph = CHAT.photoSquare + (CHAT.photoMaxH - CHAT.photoSquare) * Math.min(1, (1 - a) / 0.25);
  return { w: ph * a, h: ph };
}

export function measureMessages(project: Project, shaper: Shaper): Measured[] {
  const spec = bodySpec(project);
  return project.messages.map((msg) => {
    const mine = msg.from === 'me';
    const base = { id: msg.id, msg, mine, block: null, emojiCount: 0 };
    if (msg.kind !== 'text') {
      const generated = msg.kind === 'qr' && msg.qrSource === 'generated';
      const asset = !generated && msg.photo ? project.assets[msg.photo] : undefined;
      return { ...base, kind: 'photo' as const, ...photoSize(asset?.w || 1, asset?.h || 1) };
    }
    const emojiCount = bigEmojiCount(msg.text);
    if (emojiCount) {
      const size = CHAT.bigEmoji[emojiCount]! * (spec.size / 17);
      const pitch = size * CHAT.bigEmojiPitch;
      return {
        ...base, kind: 'emoji' as const, emojiCount,
        w: size + pitch * (emojiCount - 1) + CHAT.bigEmojiInset * 2, h: size + CHAT.bigEmojiPadY * 2,
      };
    }
    const max = project.group.on && !mine ? CHAT.maxWidthGroupIn : CHAT.maxWidth;
    const block = shaper.wrap(msg.text || ' ', spec, max - CHAT.padX * 2);
    return {
      ...base, kind: 'text' as const, block,
      w: Math.max(block.width + CHAT.padX * 2, CHAT.radius * 2 + 2), h: block.height + CHAT.padY * 2,
    };
  });
}

export function layoutChat(project: Project, measured: Measured[], state: ChatState): ChatLayout {
  const items: Item[] = [];
  const small = smallScale(project);
  const group = project.group.on;
  const leftEdge = group ? CHAT.groupEdge : CHAT.edge;
  const count = Math.min(state.count, measured.length);
  let y = 0;

  for (let i = 0; i < count; i++) {
    const m = measured[i]!;
    const prev = i > 0 ? measured[i - 1]! : null;
    const next = i + 1 < count ? measured[i + 1]! : null;
    const dated = m.msg.dateLine.on && m.msg.dateLine.text.trim() !== '';
    const joined = !!prev && prev.msg.from === m.msg.from && !dated;
    const lastOfGroup = !next || next.msg.from !== m.msg.from || (next.msg.dateLine.on && next.msg.dateLine.text.trim() !== '');
    const named = group && !m.mine && !joined;
    const reacted = i < state.reactions && !!m.msg.reaction;

    if (dated) {
      const lines = i === 0 ? 2 : 1;
      const h = CHAT.dateLine * small * lines;
      if (prev) y += CHAT.dateGapAbove;
      items.push({
        key: `date:${m.id}`, type: 'date', x: 0, y, w: SCREEN.w, h, index: i, text: m.msg.dateLine.text,
        ...(i === 0 ? { label: project.service === 'sms' ? 'Text Message • SMS' : 'iMessage' } : {}),
      });
      y += h + CHAT.dateGapBelow;
      if (named) y += CHAT.gapPerson - CHAT.gapBetween;
    } else if (prev) {
      y += joined ? CHAT.gapInGroup : named ? CHAT.gapPerson : CHAT.gapBetween;
    } else if (named) {
      y += CHAT.gapPerson - CHAT.gapBetween;
    }
    if (reacted) y += named ? TAPBACK.extraGapNamed : TAPBACK.extraGap;

    const x = m.mine ? SCREEN.w - CHAT.edge - m.w : leftEdge;
    if (named) {
      items.push({
        key: `name:${m.id}`, type: 'name', x: leftEdge + CHAT.nameInset,
        y: y - CHAT.nameBaselineAbove - (reacted ? TAPBACK.extraGapNamed - 9 : 0), w: 0, h: 0, index: i, text: nameOf(project, m.msg.from),
      });
    }
    items.push({
      key: m.id, type: 'msg', x, y, w: m.w, h: m.h, index: i, tail: m.kind === 'text' && lastOfGroup, reaction: reacted,
      ...(group && !m.mine && lastOfGroup ? { avatar: m.msg.from } : {}),
    });
    y += m.h;
    if (state.receipt?.id === m.id) {
      const h = CHAT.receiptHeight * small;
      items.push({
        key: `receipt:${m.id}`, type: 'receipt', x: 0, y, w: SCREEN.w - CHAT.edge - CHAT.receiptInset, h, index: i,
        label: state.receipt.kind === 'read' ? 'Read' : 'Delivered',
        text: state.receipt.kind === 'read' ? state.receipt.time : '',
      });
      y += h;
    }
  }

  if (state.typing) {
    if (count > 0) y += CHAT.gapBetween;
    items.push({
      key: 'typing', type: 'typing', x: leftEdge + TYPING_BUBBLE.offsetX, y, w: TYPING_BUBBLE.w, h: TYPING_BUBBLE.h, index: count,
      ...(group ? { avatar: state.typing } : {}),
    });
    y += TYPING_BUBBLE.h;
  }
  return { items, byKey: new Map(items.map((it) => [it.key, it])), height: y };
}

const nameOf = (project: Project, id: string) => project.participants.find((p) => p.id === id)?.name ?? '';

/* ---------------------------------------------------- input bar and viewport */

/** Input bar geometry for a keyboard position (0 hidden, 1 open) and field text height. */
export function inputBar(kb: number, lines: number, size: number): { plusX: number; fieldX: number; fieldW: number; top: number; bottom: number; h: number } {
  const margin = INPUT.marginHidden + (INPUT.marginShown - INPUT.marginHidden) * kb;
  const bottomHidden = SCREEN.h - INPUT.bottomHidden;
  const bottomShown = SCREEN.h - KEYBOARD.h - INPUT.bottomShown;
  const bottom = bottomHidden + (bottomShown - bottomHidden) * kb;
  const line = size * TYPE.lineHeight;
  const h = Math.max(INPUT.h, line + 19.7) + Math.max(0, lines - 1) * line;
  const fieldX = margin + INPUT.plusSize + INPUT.gap;
  return { plusX: margin, fieldX, fieldW: SCREEN.w - margin - fieldX, top: bottom - h, bottom, h };
}
/** Width available to typed text, before the send button. */
export const fieldTextWidth = (kb: number): number => {
  const bar = inputBar(kb, 1, 17);
  return bar.fieldW - INPUT.textInset - INPUT.sendW - INPUT.sendInset * 2 - 4;
};

/** Height the chat can use between the header and the input bar. */
export const viewportHeight = (inputTop: number): number => inputTop - CHAT.bottomGap - CHAT.top;
