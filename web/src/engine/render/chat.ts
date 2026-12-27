import { participantOf } from '../../model/defaults';
import { easeOut, lerp, pop, spring, clamp01 } from '../ease';
import { CHAT, HEADER, INPUT, KEYBOARD, SCREEN, TYPE } from '../ios-metrics';
import {
  bodySpec, fieldTextWidth, inputBar, smallScale, viewportHeight, weightOf, type ChatLayout, type Item, type Measured,
} from '../layout';
import { graphemes, type AnyCtx } from '../text';
import { keyboardAt, scrollAt, type Timeline, type TypingSession } from '../timeline';
import { TIMING } from '../timing';
import { drawAvatar, drawCluster } from './avatar';
import { bubblePath, drawTapback, drawTypingBubble, sentFill, tapbackCenter, withTapbackNotch } from './bubble';
import { layoutOfStep, type Draw } from './env';
import { drawIcon } from './icons';
import { drawKeyboard } from './keyboard';
import {
  blurBehind, capBaseline, circle, drawBlock, drawCover, drawLine, fade, glass, roundRect, scratch, type GlassStyle,
} from './primitives';

/* ------------------------------------------------------ state at one moment */

interface FieldState { text: string; lines: number; session: TypingSession | null; lastStroke: number }

function typedText(project: Draw['project'], session: TypingSession, t: number): string {
  let n = 0;
  for (const s of session.strokes) { if (s.t > t) break; n = s.typed; }
  return graphemes(project.messages[session.index]!.text).slice(0, n).join('');
}

function fieldAt(d: Draw, t: number): FieldState {
  const session = d.scene.timeline.sessions.find((s) => t >= s.start - 0.5 && t < s.sendAt) ?? null;
  if (!session) return { text: '', lines: 1, session: null, lastStroke: 0 };
  const text = typedText(d.project, session, t);
  const lines = text ? d.env.shaper.wrap(text, bodySpec(d.project), fieldTextWidth(1)).lines.length : 1;
  const lastStroke = session.strokes.reduce((at, s) => (s.t <= t ? s.t : at), session.start);
  return { text, lines: Math.min(INPUT.maxLines, lines), session, lastStroke };
}

/** Field height in lines, eased when the text wraps or the message is sent. */
function fieldLines(d: Draw, t: number, now: FieldState): number {
  const window = 0.22;
  let value = now.lines;
  let later = now.lines;
  const marks = d.scene.timeline.sessions.flatMap((s) => [...s.strokes.map((k) => k.t), s.sendAt]).filter((x) => x <= t && t - x < window);
  for (const at of marks.sort((a, b) => b - a)) {
    const before = fieldAt(d, at - 1e-4).lines;
    if (before !== later) value += (before - later) * (1 - easeOut((t - at) / window));
    later = before;
  }
  return value;
}

export interface ChatFrame {
  keyboard: number;
  field: FieldState;
  lines: number;
  inputTop: number;
  step: number;
  layout: ChatLayout;
  scrollY: number;
  /** Where an item sits on screen, with every running move applied. */
  topOf(item: Item): number;
}

export function chatFrame(d: Draw): ChatFrame {
  const { project, scene, t } = d;
  const tl: Timeline = scene.timeline;
  const keyboard = keyboardAt(tl, t, spring);
  const field = fieldAt(d, t);
  const lines = fieldLines(d, t, field);
  const bar = inputBar(keyboard, lines, bodySpec(project).size);
  let step = 0;
  while (step + 1 < tl.steps.length && tl.steps[step + 1]!.t <= t) step++;
  const layout = layoutOfStep(project, scene, step);

  // Moves are added up, so a change that starts while another is running stays smooth.
  const moves: { from: ChatLayout; to: ChatLayout; left: number }[] = [];
  let to = layout;
  for (let i = step; i > 0 && t - tl.steps[i]!.t < TIMING.move; i--) {
    const from = layoutOfStep(project, scene, i - 1);
    moves.push({ from, to, left: 1 - spring((t - tl.steps[i]!.t) / TIMING.move) });
    to = from;
  }
  const height = moves.reduce((h, m) => h + (m.from.height - m.to.height) * m.left, layout.height);
  const offsetOf = (item: Item) => {
    let y = item.y;
    for (const m of moves) {
      const a = m.from.byKey.get(item.key);
      const b = m.to.byKey.get(item.key);
      if (!a || !b) break;
      y += (a.y - b.y) * m.left;
    }
    return y;
  };

  let scrollY: number;
  if (tl.mode === 'scroll') scrollY = tl.scroll ? scrollAt(tl.scroll, t) : 0;
  else {
    scrollY = Math.max(0, height - viewportHeight(bar.top));
    if (tl.reveal && t > tl.reveal.t) scrollY = lerp(scrollY, tl.reveal.to, spring((t - tl.reveal.t) / tl.reveal.duration));
  }
  return { keyboard, field, lines, inputTop: bar.top, step, layout, scrollY, topOf: (item) => CHAT.top + offsetOf(item) - scrollY };
}

/* ---------------------------------------------------------------- drawing */

export const glassStyle = (d: Draw, field = false): GlassStyle => (d.background
  ? { fill: d.pal.glassFillOnPhoto, edge: d.pal.glassEdgeOnPhoto, shadow: 'rgba(0,0,0,0.06)', blur: 1 }
  : { fill: field ? d.pal.fieldFill : d.pal.glassFill, edge: d.pal.glassEdge, shadow: d.pal.glassShadow });

/** Draws the conversation screen without the status bar. `hidePhoto` leaves a gap while the viewer owns the photo. */
export function drawChat(d: Draw, frame: ChatFrame, hidePhoto: string | null = null): void {
  const { ctx } = d;
  ctx.fillStyle = d.pal.page;
  ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);
  if (d.background) drawCover(ctx, d.background.image, 0, 0, SCREEN.w, SCREEN.h);

  drawItems(d, frame, hidePhoto);
  drawEdges(d, frame);
  if (frame.keyboard > 0.001) drawKeyboard(d, SCREEN.h - KEYBOARD.h * frame.keyboard);
  drawInputBar(d, frame);
  drawFlights(d, frame);
  drawHeader(d);
}

function drawItems(d: Draw, frame: ChatFrame, hidePhoto: string | null): void {
  const { ctx, scene, t, project } = d;
  const tl = scene.timeline;
  const step = tl.steps[frame.step]!;
  const age = t - step.t;

  // The typing bubble fades out under the message that replaces it.
  if (step.cause === 'receive' && age < 0.12 && frame.step > 0) {
    const old = layoutOfStep(project, scene, frame.step - 1).byKey.get('typing');
    if (old) {
      ctx.save();
      ctx.globalAlpha = 1 - age / 0.12;
      drawTypingItem(d, old, CHAT.top + old.y - frame.scrollY);
      ctx.restore();
    }
  }
  for (const item of frame.layout.items) {
    const y = frame.topOf(item);
    if (y > SCREEN.h + 40 || y + item.h < -60) continue;
    if (item.type === 'date') drawDate(d, item, y);
    else if (item.type === 'name') {
      const spec = { size: CHAT.nameSize * smallScale(project), weight: weightOf(project, 400) };
      drawLine(ctx, d.env.shaper.fonts, d.env.shaper.shape(item.text ?? '', spec), item.x, y, spec, secondary(d));
    } else if (item.type === 'receipt') drawReceipt(d, item, y);
    else if (item.type === 'typing') {
      const start = lastStep(tl, frame.step, (s) => s.cause === 'typing');
      const p = pop((t - start) / TIMING.typingPop);
      scaled(ctx, p, clamp01((t - start) / 0.12), item.x, y + item.h, () => drawTypingItem(d, item, y));
    } else {
      const m = scene.measured[item.index]!;
      const arrival = arrivalOf(tl, item.index);
      if (arrival?.cause === 'send' && t - arrival.t < TIMING.sendFlight) continue; // drawn above the input bar
      const since = arrival ? t - arrival.t : Infinity;
      const draw = () => drawMessage(d, m, item, item.x, y, hidePhoto === m.id);
      if (arrival?.cause === 'receive' && since < TIMING.receivePop) {
        scaled(ctx, 0.55 + 0.45 * pop(since / TIMING.receivePop), clamp01(since / 0.1), item.x, y + item.h, draw);
      } else draw();
    }
    if (item.avatar) {
      const size = CHAT.avatarSize;
      drawAvatar(ctx, d.env, participantOf(project, item.avatar), CHAT.avatarX, y + item.h + CHAT.tail.tipY - size, size);
    }
  }
}

function arrivalOf(tl: Timeline, index: number) {
  return tl.steps.find((s) => s.count > index && s.cause !== 'start');
}
function lastStep(tl: Timeline, from: number, match: (s: Timeline['steps'][number]) => boolean): number {
  for (let i = from; i >= 0; i--) if (match(tl.steps[i]!)) return tl.steps[i]!.t;
  return 0;
}

function scaled(ctx: AnyCtx, scale: number, alpha: number, x: number, y: number, draw: () => void): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

const secondary = (d: Draw) => (d.background ? fade(d.ink, 0.86) : d.pal.secondary);

function drawTypingItem(d: Draw, item: Item, y: number): void {
  const fill = d.background ? d.pal.receivedOnPhoto : d.pal.received;
  drawTypingBubble(d.ctx, item.x, y, d.t, fill, d.pal.dotLow, d.pal.dotHigh);
}

function drawDate(d: Draw, item: Item, y: number): void {
  const { shaper } = d.env;
  const size = CHAT.dateSize * smallScale(d.project);
  const regular = { size, weight: weightOf(d.project, 400) };
  const strong = { size, weight: weightOf(d.project, 600) };
  const lineH = item.label ? item.h / 2 : item.h;
  let base = y + lineH / 2 + (size * TYPE.capHeight) / 2;
  if (item.label) {
    const line = shaper.shape(item.label, regular);
    drawLine(d.ctx, shaper.fonts, line, (SCREEN.w - line.width) / 2, base, regular, secondary(d));
    base += lineH;
  }
  // "Today 9:41 AM": the day is semibold and the time regular.
  const m = /^(.*?)(\s*\d{1,2}:\d{2}.*)$/.exec(item.text ?? '');
  const day = shaper.shape(m ? m[1]! : item.text ?? '', strong);
  const time = shaper.shape(m ? m[2]! : '', regular);
  const x = (SCREEN.w - day.width - time.width) / 2;
  drawLine(d.ctx, shaper.fonts, day, x, base, strong, secondary(d));
  drawLine(d.ctx, shaper.fonts, time, x + day.width, base, regular, secondary(d));
}

function drawReceipt(d: Draw, item: Item, y: number): void {
  const { shaper } = d.env;
  const { t, scene } = d;
  const tl = scene.timeline;
  const size = CHAT.receiptSize * smallScale(d.project);
  const strong = { size, weight: weightOf(d.project, CHAT.receiptWeight) };
  const regular = { size, weight: weightOf(d.project, 400) };
  const label = shaper.shape(item.label ?? '', strong);
  const time = shaper.shape(item.text ? ` ${item.text}` : '', regular);
  const since = tl.steps.find((s) => s.receipt && `receipt:${s.receipt.id}` === item.key && s.cause === 'receipt');
  const x = item.w - label.width - time.width;
  const base = y + CHAT.receiptCenter * smallScale(d.project) + (size * TYPE.capHeight) / 2;
  d.ctx.save();
  if (since) d.ctx.globalAlpha *= clamp01((t - since.t) / 0.2);
  drawLine(d.ctx, shaper.fonts, label, x, base, strong, secondary(d));
  drawLine(d.ctx, shaper.fonts, time, x + label.width, base, regular, secondary(d));
  d.ctx.restore();
}

function drawMessage(d: Draw, m: Measured, item: Item, x: number, y: number, hidden = false): void {
  const { ctx, env, project, t, scene, pal } = d;
  const reactionAt = item.reaction ? scene.timeline.steps.find((s) => s.reactions > item.index)?.t ?? 0 : 0;
  const reactionScale = item.reaction ? (reactionAt === 0 ? 1 : pop((t - reactionAt) / TIMING.reactionPop)) : 0;
  const center = item.reaction ? tapbackCenter(x, y, m.w, m.mine) : null;

  if (m.kind === 'emoji') {
    const spec = { size: (m.h - CHAT.bigEmojiPadY * 2) * 0.93, weight: 400 };
    const list = graphemes(m.msg.text.trim()).filter((g) => g.trim());
    const cell = m.h - CHAT.bigEmojiPadY * 2;
    list.forEach((g, i) => {
      const line = env.shaper.shape(g, spec);
      const cx = x + CHAT.bigEmojiInset + cell / 2 + i * cell * CHAT.bigEmojiPitch;
      drawLine(ctx, env.shaper.fonts, line, cx - line.width / 2, y + m.h / 2 + spec.size * 0.36, spec, d.ink);
    });
  } else {
    withTapbackNotch(ctx, center, reactionScale, () => {
      if (m.kind === 'photo') { if (!hidden) drawPhoto(d, m, x, y, m.w, m.h, CHAT.photoRadius); return; }
      ctx.fillStyle = m.mine
        ? d.background ? (project.service === 'sms' ? pal.sentGreen[1] : pal.sentOnPhoto) : sentFill(ctx, project.service === 'sms' ? pal.sentGreen : pal.sentBlue)
        : d.background ? pal.receivedOnPhoto : pal.received;
      ctx.beginPath();
      bubblePath(ctx, x, y, m.w, m.h, item.tail ? (m.mine ? 'right' : 'left') : 'none');
      ctx.fill();
    });
    if (m.block) {
      const color = m.mine ? pal.sentText : d.background ? pal.receivedTextOnPhoto : pal.receivedText;
      drawBlock(ctx, env.shaper.fonts, m.block, x + CHAT.padX, y + CHAT.padY, bodySpec(project), color);
    }
  }
  if (center && m.msg.reaction) {
    // A tapback on their message is ours, so it takes our bubble colour.
    const own = project.service === 'sms' ? pal.sentGreen[1] : d.background ? pal.sentOnPhoto : pal.sentBlue[1];
    drawTapback(ctx, env.shaper, m.msg.reaction, center, reactionScale, m.mine ? pal.received : own, !m.mine);
  }
}

/** The picture of a photo or QR message, or a placeholder while none is set. */
export function drawPhoto(d: Draw, m: Measured, x: number, y: number, w: number, h: number, radius: number): void {
  const { ctx, env } = d;
  const key = m.msg.kind === 'qr' && m.msg.qrSource === 'generated' ? `qr:${m.id}` : m.msg.photo;
  const loaded = key ? env.images.get(key) : undefined;
  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  if (loaded) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawCover(ctx, loaded.image, x, y, w, h);
  } else {
    ctx.fillStyle = d.pal.received;
    ctx.fillRect(x, y, w, h);
    drawIcon(ctx, 'photo', x + w / 2, y + h / 2, d.pal.secondary, 1.4);
  }
  ctx.restore();
}

/** Messages on their way from the input field to the chat. */
function drawFlights(d: Draw, frame: ChatFrame): void {
  const { ctx, scene, t, project } = d;
  const tl = scene.timeline;
  for (const item of frame.layout.items) {
    if (item.type !== 'msg') continue;
    const arrival = arrivalOf(tl, item.index);
    if (arrival?.cause !== 'send') continue;
    const age = t - arrival.t;
    if (age < 0 || age >= TIMING.sendFlight) continue;
    const m = scene.measured[item.index]!;
    const p = spring(age / TIMING.sendFlight);
    const endY = frame.topOf(item);
    const bar = inputBar(frame.keyboard, 1, bodySpec(project).size);
    const startX = bar.fieldX + INPUT.textInset - CHAT.padX;
    const x = lerp(startX, item.x, p);
    const y = lerp(bar.bottom - m.h, endY, p);
    ctx.save();
    ctx.globalAlpha = clamp01(age / 0.07);
    if (m.kind === 'text') drawMessage(d, m, { ...item, reaction: false }, x, y);
    else scaled(ctx, lerp(0.35, 1, p), 1, item.x + m.w, y + m.h, () => drawMessage(d, m, { ...item, reaction: false }, item.x, y));
    ctx.restore();
  }
}

/* -------------------------------------------------- header and input edges */

/** iOS 26 scroll edges: content blurs and fades under the header and the input bar. */
function drawEdges(d: Draw, frame: ChatFrame): void {
  const { ctx } = d;
  const strength = d.background ? 0.34 : 0.86;
  const base = d.background ? (d.darkChrome ? '#000000' : '#FFFFFF') : d.pal.page;
  if (frame.scrollY > 0.5) softEdge(ctx, 0, HEADER.fadeBottom, base, strength * clamp01(frame.scrollY / 24), 'top');
  const contentBottom = CHAT.top + frame.layout.height - frame.scrollY;
  if (contentBottom > frame.inputTop) softEdge(ctx, frame.inputTop - 14, SCREEN.h - (frame.inputTop - 14), base, strength, 'bottom');
}

function softEdge(ctx: AnyCtx, y: number, h: number, color: string, strength: number, side: 'top' | 'bottom'): void {
  const s = SCREEN.scale;
  const layer = scratch('edge', SCREEN.w * s, SCREEN.h * s);
  const c = layer.ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'copy';
  c.drawImage(ctx.canvas, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.setTransform(s, 0, 0, s, 0, 0);
  blurBehind(c, 0, y, SCREEN.w, h, 1);
  const mask = c.createLinearGradient(0, y, 0, y + h);
  const at = (p: number) => (side === 'top' ? p : 1 - p);
  mask.addColorStop(at(0), 'rgba(0,0,0,1)');
  mask.addColorStop(at(0.55), 'rgba(0,0,0,0.75)');
  mask.addColorStop(at(1), 'rgba(0,0,0,0)');
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = mask;
  c.fillRect(0, y, SCREEN.w, h);
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer.canvas, 0, y * s, SCREEN.w * s, h * s, 0, y, SCREEN.w, h);

  const veil = ctx.createLinearGradient(0, y, 0, y + h);
  veil.addColorStop(at(0), fade(color, strength));
  veil.addColorStop(at(0.45), fade(color, strength * 0.7));
  veil.addColorStop(at(1), fade(color, 0));
  ctx.fillStyle = veil;
  ctx.fillRect(0, y, SCREEN.w, h);
}

function drawHeader(d: Draw): void {
  const { ctx, project, env, ink } = d;
  const { shaper } = env;
  const style = glassStyle(d);
  const cy = HEADER.buttonCenterY;
  const size = HEADER.buttonSize;

  // Back button, wider when it carries the unread count.
  const unread = project.phone.unread > 0 ? String(Math.min(project.phone.unread, 999)) : '';
  const countSpec = { size: HEADER.unreadSize, weight: weightOf(project, 400) };
  const count = shaper.shape(unread, countSpec);
  const backW = unread ? HEADER.unreadPad * 2 + 9 + HEADER.unreadGap + count.width : size;
  glass(ctx, HEADER.buttonMargin, cy - size / 2, backW, size, size / 2, style);
  drawIcon(ctx, 'chevronLeft', HEADER.buttonMargin + (unread ? HEADER.unreadPad + 4.4 : size / 2 - 1.6), cy, ink);
  if (unread) drawLine(ctx, shaper.fonts, count, HEADER.buttonMargin + HEADER.unreadPad + 9 + HEADER.unreadGap, capBaseline(cy, countSpec.size), countSpec, ink);

  // Video call button
  const vx = SCREEN.w - HEADER.buttonMargin - size;
  glass(ctx, vx, cy - size / 2, size, size, size / 2, style);
  drawIcon(ctx, 'video', vx + size / 2, cy, ink);

  // Name pill, with the avatar overlapping its top
  const group = project.group.on;
  const contact = project.participants[0]!;
  const spec = { size: HEADER.nameSize, weight: weightOf(project, HEADER.nameWeight) };
  let name = shaper.shape((group ? project.group.name : contact.name) || ' ', spec);
  if (name.width > HEADER.maxNameWidth) {
    const list = graphemes(name.text);
    while (list.length > 1 && name.width > HEADER.maxNameWidth) { list.pop(); name = shaper.shape(`${list.join('').trimEnd()}…`, spec); }
  }
  const pillW = HEADER.pillPadLeft + name.width + HEADER.pillChevronGap + 3.6 + HEADER.pillPadRight;
  const px = (SCREEN.w - pillW) / 2;
  glass(ctx, px, HEADER.pillTop, pillW, HEADER.pillH, HEADER.pillH / 2, style);
  const pc = HEADER.pillTop + HEADER.pillH / 2;
  drawLine(ctx, shaper.fonts, name, px + HEADER.pillPadLeft, capBaseline(pc, spec.size), spec, ink);
  drawIcon(ctx, 'chevronSmall', px + HEADER.pillPadLeft + name.width + HEADER.pillChevronGap + 1.8, pc, d.background ? fade(ink, 0.6) : d.pal.tertiary);
  const ax = (SCREEN.w - HEADER.avatarSize) / 2;
  if (group && !project.group.avatar) {
    drawCluster(ctx, env, project.participants, ax, HEADER.avatarTop, HEADER.avatarSize, d.darkChrome ? '#3A3A3D' : '#F1F1F3');
  } else drawAvatar(ctx, env, group ? project.group : contact, ax, HEADER.avatarTop, HEADER.avatarSize);
}

function drawInputBar(d: Draw, frame: ChatFrame): void {
  const { ctx, project, env, ink, pal, t } = d;
  const { shaper } = env;
  const spec = bodySpec(project);
  const bar = inputBar(frame.keyboard, frame.lines, spec.size);
  const plusY = bar.bottom - INPUT.plusSize / 2;
  glass(ctx, bar.plusX, plusY - INPUT.plusSize / 2, INPUT.plusSize, INPUT.plusSize, INPUT.plusSize / 2, glassStyle(d));
  drawIcon(ctx, 'plus', bar.plusX + INPUT.plusSize / 2, plusY, ink);
  glass(ctx, bar.fieldX, bar.top, bar.fieldW, bar.h, INPUT.radius, glassStyle(d, true));

  const lineH = spec.size * TYPE.lineHeight;
  const padY = (Math.max(INPUT.h, lineH + 19.7) - lineH) / 2;
  const textX = bar.fieldX + INPUT.textInset;
  const { field } = frame;
  const right = bar.fieldX + bar.fieldW;

  if (field.text) {
    const block = shaper.wrap(field.text, spec, fieldTextWidth(1));
    const overflow = Math.max(0, block.lines.length - INPUT.maxLines);
    ctx.save();
    roundRect(ctx, bar.fieldX, bar.top, bar.fieldW, bar.h, INPUT.radius);
    ctx.clip();
    const top = bar.bottom - padY - (block.lines.length - overflow) * lineH - overflow * lineH;
    drawBlock(ctx, shaper.fonts, block, textX, top, spec, ink);
    ctx.restore();
    // wrap() trims the line end, so a space just typed is measured here.
    const lastLine = block.lines[block.lines.length - 1]!;
    const trailing = /\s$/.test(field.text) ? shaper.shape('\u00a0', spec).width : 0;
    drawCursor(d, textX + lastLine.width + trailing + 1, bar.bottom - padY - lineH, lineH, field.lastStroke);
    ctx.fillStyle = project.service === 'sms' ? pal.sentGreen[1] : pal.tint;
    roundRect(ctx, right - INPUT.sendInset - INPUT.sendW, bar.bottom - INPUT.sendInset - INPUT.sendH, INPUT.sendW, INPUT.sendH, INPUT.sendH / 2);
    ctx.fill();
    drawIcon(ctx, 'arrowUp', right - INPUT.sendInset - INPUT.sendW / 2, bar.bottom - INPUT.sendInset - INPUT.sendH / 2, '#FFFFFF');
    return;
  }
  const hint = d.background ? fade(ink, 0.45) : pal.placeholder;
  const placeholder = shaper.shape(project.service === 'sms' ? 'Text Message • SMS' : 'iMessage', { ...spec, weight: weightOf(project, 400) });
  drawLine(ctx, shaper.fonts, placeholder, textX, bar.bottom - padY - lineH + spec.size * TYPE.ascent, spec, hint);
  drawIcon(ctx, 'mic', right - INPUT.micFromRight, bar.bottom - INPUT.h / 2, hint);
  if (frame.keyboard > 0.6) drawCursor(d, textX - INPUT.cursorW, bar.bottom - padY - lineH, lineH, t);
}

function drawCursor(d: Draw, x: number, y: number, h: number, lastStroke: number): void {
  // Solid while typing, then blinking about once a second.
  const idle = d.t - lastStroke;
  const alpha = idle < 0.5 ? 1 : clamp01(0.5 + Math.cos((idle - 0.5) * Math.PI * 2) * 1.6);
  d.ctx.save();
  d.ctx.globalAlpha *= alpha;
  d.ctx.fillStyle = d.project.service === 'sms' ? d.pal.sentGreen[1] : d.pal.tint;
  roundRect(d.ctx, x, y - 0.5, INPUT.cursorW, h + 1, 1);
  d.ctx.fill();
  d.ctx.restore();
}

export function drawTouch(ctx: AnyCtx, x: number, y: number, age: number, hold: number, dark: boolean, colors: { light: string; dark: string; r: number }): void {
  const fadeIn = clamp01((age + 0.1) / 0.1);
  const fadeOut = 1 - clamp01((age - hold) / 0.2);
  const press = age < hold ? 1 : 1 + 0.25 * clamp01((age - hold) / 0.2);
  ctx.save();
  ctx.globalAlpha *= Math.min(fadeIn, fadeOut);
  const r = colors.r * press * (1.15 - 0.15 * fadeIn);
  ctx.fillStyle = dark ? colors.dark : colors.light;
  circle(ctx, x, y, r);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.7)';
  circle(ctx, x, y, r - 0.6);
  ctx.stroke();
  ctx.restore();
}
