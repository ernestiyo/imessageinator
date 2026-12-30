import { endingQr } from '../model/defaults';
import type { Message, Project } from '../model/types';
import { CHAT, INPUT, MENU, SCREEN } from './ios-metrics';
import { keystrokes, type KeyStroke } from './keys';
import {
  bodySize, inputBar, layoutChat, measureMessages, viewportHeight, type ChatState, type Item, type Measured,
} from './layout';
import { createRng, mixSeed, type Rng } from './prng';
import { approximateShaper, graphemes, type Shaper } from './text';
import { TIME_GRID, TIMING } from './timing';
import { lerp } from './ease';

export interface Step extends ChatState { t: number; cause: 'start' | 'typing' | 'receive' | 'send' | 'receipt' | 'reaction' }
export interface Stroke extends KeyStroke { t: number; hold: number }
export interface TypingSession { index: number; start: number; sendAt: number; strokes: Stroke[] }
export interface Tap { t: number; hold: number; x: number; y: number }
export interface Scroll { t: number; distance: number; duration: number; peak: number; ramp: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface QrPart {
  id: string;
  link: string;
  tapAt: number;
  viewerStart: number; viewerEnd: number;
  pressStart: number; highlightAt: number;
  menuStart: number; menuEnd: number;
  menuTapAt: number;
  safariStart: number; safariEnd: number;
  /** Photo on the chat screen, the photo in the viewer, the code inside it, and the menu. */
  from: Rect; photo: Rect; code: Rect; menu: Rect;
}

/**
 * Everything that happens, as plain data. Event times are in base seconds (speed 1×).
 * `duration` is the real length after speed is applied, a whole number of frames at 30 and 60 fps.
 * Convert a real time with `baseTime`.
 */
export interface Timeline {
  seed: number;
  mode: Project['playback']['mode'];
  speed: number;
  duration: number;
  baseDuration: number;
  steps: Step[];
  sessions: TypingSession[];
  keyboard: { t: number; open: boolean }[];
  clock: { t: number; text: string }[];
  scroll: Scroll | null;
  reveal: { t: number; duration: number; to: number } | null;
  taps: Tap[];
  qr: QrPart | null;
}

/** The moment (real seconds) at which the whole chat shows, before any QR code part. */
export const wholeChatAt = (tl: Timeline): number => Math.max(0, ((tl.qr?.tapAt ?? tl.baseDuration) - 0.3) / tl.speed);

export const baseTime = (tl: Timeline, t: number): number => Math.min(tl.baseDuration, Math.max(0, t * tl.speed));
export const frameCount = (tl: Timeline, fps: number): number => Math.round(tl.duration * fps);

/** Seconds the typing indicator shows before an incoming message. */
export function typingSeconds(m: Message): number {
  if (m.typing.mode === 'off') return 0;
  if (m.typing.mode === 'fixed') return Math.max(0, m.typing.seconds);
  const chars = m.kind === 'text' ? graphemes(m.text).length : 0;
  const { typingBase, typingPerChar, typingMax } = TIMING.incoming;
  return Math.min(typingMax, typingBase + typingPerChar * chars);
}

/** Constant-speed scroll with linear speed ramps at both ends. */
export function planScroll(t: number, distance: number): Scroll {
  const { speed, ease } = TIMING.scroll;
  if (distance >= speed * ease) return { t, distance, peak: speed, ramp: ease, duration: distance / speed + ease };
  const ramp = Math.sqrt((distance * ease) / speed);
  return { t, distance, peak: (speed * ramp) / ease, ramp, duration: ramp * 2 };
}
export function scrollAt(s: Scroll, t: number): number {
  const x = t - s.t;
  if (x <= 0 || s.distance <= 0) return 0;
  if (x >= s.duration) return s.distance;
  const half = (s.peak * s.ramp) / 2;
  if (x < s.ramp) return (s.peak * x * x) / (2 * s.ramp);
  if (x > s.duration - s.ramp) { const r = s.duration - x; return s.distance - (s.peak * r * r) / (2 * s.ramp); }
  return half + s.peak * (x - s.ramp);
}

function typeOut(text: string, start: number, rng: Rng): { strokes: Stroke[]; end: number } {
  const T = TIMING.typing;
  const strokes: Stroke[] = [];
  let t = start;
  let prev = '';
  for (const k of keystrokes(text)) {
    let gap: number;
    if (k.key === 'emoji') gap = T.emojiSwitch * rng.range(0.85, 1.15);
    else if (k.key.startsWith('emoji:')) gap = T.emojiPick * rng.range(0.8, 1.2);
    else if (!k.char) gap = T.modifier * rng.range(0.8, 1.2);
    else {
      gap = T.interval * rng.range(1 - T.jitter, 1 + T.jitter);
      if (prev === ' ') {
        gap *= T.afterSpace;
        if (rng.chance(T.hesitationChance)) gap += rng.range(T.hesitation[0], T.hesitation[1]);
      } else if (/[.,!?;:]/.test(prev)) gap *= T.afterPunctuation;
    }
    if (strokes.length) t += gap;
    const last = strokes[strokes.length - 1];
    if (last) last.hold = Math.min(T.popup, (t - last.t) * 0.85);
    strokes.push({ ...k, t, hold: T.popup });
    if (k.char) prev = k.char;
  }
  return { strokes, end: t };
}

/** Scroll that shows the whole QR photo: the end of the chat when that works, else the photo at the bottom. */
function scrollForQr(item: Item, height: number, view: number): number {
  const end = Math.max(0, height - view);
  return end <= item.y ? end : Math.max(0, item.y + item.h - view);
}

export interface CompileOptions { shaper?: Shaper; measured?: Measured[] }

/** Turns a project into a Timeline. Pure: the same project and font metrics always give the same result. */
export function compileTimeline(project: Project, options: CompileOptions = {}): Timeline {
  const shaper = options.shaper ?? approximateShaper();
  const measured = options.measured ?? measureMessages(project, shaper);
  const { messages, playback, phone } = project;
  const size = bodySize(project);
  const rng = createRng(project.seed);
  const taps: Tap[] = [];
  const sessions: TypingSession[] = [];
  const keyboard: Timeline['keyboard'] = [];
  const clock: Timeline['clock'] = [{ t: 0, text: phone.status.time }];
  const receipts = project.service === 'imessage' && phone.receipt !== 'none';
  // iMessage has no read receipts in group chats.
  const read = phone.receipt === 'read' && !project.group.on;
  const jitter = (r: number) => rng.range(-r, r);

  type Change = { t: number; cause: Step['cause']; apply(s: ChatState): ChatState };
  const changes: Change[] = [];
  let state: ChatState = { count: 0, typing: null, receipt: null, reactions: 0 };
  let steps: Step[] = [];
  let scroll: Scroll | null = null;
  let reveal: Timeline['reveal'] = null;
  let t = 0;

  const view = viewportHeight(inputBar(0, 1, size).top);
  const qrMessage = endingQr(project);

  if (playback.mode === 'scroll') {
    let lastMine: Message | null = null;
    for (const m of messages) {
      if (m.from === 'me') lastMine = m;
      if (m.time.trim()) clock[0] = { t: 0, text: m.time.trim() };
    }
    state = {
      count: messages.length, typing: null, reactions: messages.length,
      receipt: receipts && lastMine
        ? { id: lastMine.id, kind: read ? 'read' : 'delivered', time: clock[0]!.text } : null,
    };
    steps = [{ ...state, t: 0, cause: 'start' }];
    const layout = layoutChat(project, measured, state);
    const qrItem = qrMessage ? layout.byKey.get(qrMessage.id) : undefined;
    const distance = qrItem ? scrollForQr(qrItem, layout.height, view) : Math.max(0, layout.height - view);
    if (distance > 0) {
      scroll = planScroll(TIMING.scroll.holdTop, distance);
      t = scroll.t + scroll.duration + TIMING.scroll.holdQr;
    } else {
      t = TIMING.scroll.holdFits;
    }
  } else {
    let open = false;
    t = TIMING.lead;
    messages.forEach((m, i) => {
      const last = i === messages.length - 1;
      let arrived: number;
      if (m.from !== 'me') {
        if (open) { keyboard.push({ t, open: false }); open = false; t += TIMING.typing.keyboardSlide; }
        const typing = typingSeconds(m);
        if (receipts && read) {
          const at = t;
          changes.push({ t, cause: 'receipt', apply: (s) => (s.receipt && s.receipt.kind !== 'read' ? { ...s, receipt: { ...s.receipt, kind: 'read', time: clockAt(clock, at) } } : s) });
        }
        if (typing > 0) {
          changes.push({ t, cause: 'typing', apply: (s) => ({ ...s, typing: m.from }) });
          t += typing;
        }
        arrived = t;
        changes.push({ t, cause: 'receive', apply: (s) => ({ ...s, typing: null, count: i + 1 }) });
        t += TIMING.receivePop + TIMING.incoming.afterArrive;
      } else {
        if (m.kind === 'text') {
          const T = TIMING.typing;
          if (!open) {
            const bar = inputBar(0, 1, size);
            taps.push({ t, hold: T.fieldTap, x: bar.fieldX + bar.fieldW * 0.42 + jitter(18), y: bar.top + bar.h / 2 + jitter(3) });
            keyboard.push({ t: t + T.fieldTap, open: true });
            open = true;
            t += T.fieldTap + T.keyboardSlide + T.afterKeyboard;
          } else {
            t += T.betweenOwn - TIMING.betweenMessages;
          }
          const { strokes, end } = typeOut(m.text, t, createRng(mixSeed(project.seed, `${i}:${m.text}`)));
          const start = t;
          t = end + T.beforeSend;
          sessions.push({ index: i, start, sendAt: t, strokes });
          const bar = inputBar(1, 1, size);
          taps.push({
            t: t - 0.09, hold: 0.12,
            x: bar.fieldX + bar.fieldW - INPUT.sendInset - INPUT.sendW / 2 + jitter(2), y: bar.bottom - INPUT.h / 2 + jitter(2),
          });
        } else {
          t += TIMING.photoSend;
        }
        arrived = t;
        changes.push({ t, cause: 'send', apply: (s) => ({ ...s, count: i + 1, receipt: null }) });
        if (receipts) {
          const at = t + TIMING.delivered;
          changes.push({
            t: at, cause: 'receipt',
            apply: (s) => (s.count > 0 && lastMineIndex(messages, s.count) === i && !s.receipt
              ? { ...s, receipt: { id: m.id, kind: 'delivered', time: '' } } : s),
          });
          if (read) {
            changes.push({
              t: at + 1.2, cause: 'receipt',
              apply: (s) => (s.receipt?.id === m.id && s.receipt.kind !== 'read'
                ? { ...s, receipt: { ...s.receipt, kind: 'read', time: clockAt(clock, at + 1.2) } } : s),
            });
          }
        }
        t += TIMING.typing.afterSend;
      }
      if (m.time.trim()) clock.push({ t: arrived, text: m.time.trim() });
      if (m.reaction) {
        const at = arrived + TIMING.reactionDelay;
        changes.push({ t: at, cause: 'reaction', apply: (s) => ({ ...s, reactions: Math.max(s.reactions, i + 1) }) });
        t = Math.max(t, at + TIMING.reactionAfter);
      }
      t += m.pauseAfter + (last ? 0 : TIMING.betweenMessages);
    });
    if (open && qrMessage) { keyboard.push({ t, open: false }); t += TIMING.typing.keyboardSlide; }

    steps = [{ ...state, t: 0, cause: 'start' }];
    changes.map((c, order) => ({ c, order })).sort((a, b) => a.c.t - b.c.t || a.order - b.order).forEach(({ c }) => {
      const next = c.apply(state);
      if (next === state) return;
      state = next;
      steps.push({ ...state, t: c.t, cause: c.cause });
    });
  }

  /* The QR part. Its lengths come only from TIMING.qr, whatever the chat or mode. */
  let qr: QrPart | null = null;
  if (qrMessage) {
    const layout = layoutChat(project, measured, state);
    const item = layout.byKey.get(qrMessage.id)!;
    let scrollY = Math.max(0, layout.height - view);
    if (scroll || playback.mode === 'scroll') scrollY = scroll?.distance ?? 0;
    else if (scrollY > item.y) {
      const to = scrollForQr(item, layout.height, view);
      reveal = { t, duration: TIMING.qr.bringIntoView, to };
      t += TIMING.qr.bringIntoView;
      scrollY = to;
    }
    const from: Rect = { x: item.x, y: CHAT.top + item.y - scrollY, w: item.w, h: item.h };
    qr = planQr(project, qrMessage, from, t);
    const Q = TIMING.qr;
    taps.push(
      { t: qr.tapAt, hold: Q.tap, x: from.x + from.w * 0.52 + jitter(12), y: from.y + from.h * 0.55 + jitter(12) },
      { t: qr.pressStart, hold: Q.longPress + 0.12, x: qr.code.x + qr.code.w / 2 + jitter(14), y: qr.code.y + qr.code.h * 0.56 + jitter(10) },
      { t: qr.menuTapAt, hold: Q.menuTap, x: qr.menu.x + qr.menu.w * 0.45 + jitter(16), y: qr.menu.y + MENU.titleH + MENU.rowsTop + MENU.rowH / 2 + jitter(3) },
    );
    t = qr.safariEnd;
  }

  t += Math.max(0, project.export.endHold);
  const speed = playback.speed > 0 ? playback.speed : 1;
  const duration = Math.max(1, Math.ceil(t / speed / TIME_GRID - 1e-6)) * TIME_GRID;
  return {
    seed: project.seed, mode: playback.mode, speed, duration, baseDuration: duration * speed,
    steps, sessions, keyboard, clock, scroll, reveal,
    taps: taps.sort((a, b) => a.t - b.t), qr,
  };
}

function planQr(project: Project, message: Message, from: Rect, start: number): QrPart {
  const Q = TIMING.qr;
  const tapAt = start + Q.pause;
  const viewerStart = tapAt + Q.tap;
  const viewerEnd = viewerStart + Q.viewerOpen;
  const pressStart = viewerEnd + Q.holdViewer;
  const menuStart = pressStart + Q.longPress;
  const menuEnd = menuStart + Q.menuOpen;
  const menuTapAt = menuEnd + Q.holdMenu;
  const safariStart = menuTapAt + Q.menuTap;

  const asset = message.qrSource === 'upload' && message.photo ? project.assets[message.photo] : undefined;
  const ratio = asset ? asset.w / asset.h : 1;
  const w = Math.min(SCREEN.w, SCREEN.h * ratio);
  const h = w / ratio;
  const photo: Rect = { x: (SCREEN.w - w) / 2, y: (SCREEN.h - h) / 2, w, h };
  // Our own QR images have a quiet zone of 4 modules. An upload in which no code was found gets the middle too.
  const side = Math.min(w, h) * (asset ? 0.8 : 0.78);
  const found = asset?.code;
  const code: Rect = found
    ? { x: photo.x + found.x * w, y: photo.y + found.y * h, w: found.w * w, h: found.h * h }
    : { x: SCREEN.w / 2 - side / 2, y: SCREEN.h / 2 - side / 2, w: side, h: side };
  const menuH = MENU.titleH + MENU.rowsTop + MENU.rowH * MENU_ROWS.length + MENU.rowsBottom;
  const below = code.y + code.h * 0.62;
  const menu: Rect = { x: (SCREEN.w - MENU.w) / 2, y: Math.min(below, SCREEN.h - menuH - 40), w: MENU.w, h: menuH };
  return {
    id: message.id, link: message.qrLink, tapAt, viewerStart, viewerEnd, pressStart,
    highlightAt: pressStart + Q.highlightAt, menuStart, menuEnd, menuTapAt, safariStart, safariEnd: safariStart + Q.safariOpen,
    from, photo, code, menu,
  };
}

export const MENU_ROWS = ['Open in Safari', 'Add to Reading List', 'Copy Link', 'Share…'] as const;

export function clockAt(clock: Timeline['clock'], t: number): string {
  let text = clock[0]?.text ?? '';
  for (const c of clock) if (c.t <= t) text = c.text;
  return text;
}

function lastMineIndex(messages: Message[], count: number): number {
  for (let i = Math.min(count, messages.length) - 1; i >= 0; i--) if (messages[i]!.from === 'me') return i;
  return -1;
}

/** 0 hidden, 1 open, at base time t. */
export function keyboardAt(tl: Timeline, t: number, ease: (p: number) => number): number {
  let value = 0;
  for (const k of tl.keyboard) {
    if (k.t > t) break;
    value = lerp(value, k.open ? 1 : 0, ease((t - k.t) / TIMING.typing.keyboardSlide));
  }
  return value;
}
