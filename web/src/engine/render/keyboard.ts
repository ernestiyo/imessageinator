import { KEYBOARD as K, SCREEN } from '../ios-metrics';
import { ROWS, type Plane } from '../keys';
import { weightOf } from '../layout';
import { graphemes, isEmoji } from '../text';
import type { Stroke, TypingSession } from '../timeline';
import type { Draw } from './env';
import { drawIcon, type IconName } from './icons';
import { capBaseline, circle, drawLine, fade, roundRect } from './primitives';

export interface Key { id: string; x: number; y: number; w: number; h: number; label?: string; icon?: IconName }

const rowY = (i: number) => K.firstRowY + i * K.rowPitch;
const inner = SCREEN.w - K.margin * 2;

/** Key rectangles of a plane, relative to the keyboard's top left corner. */
export function keysOf(plane: Exclude<Plane, 'emoji'>): Key[] {
  const letters = plane === 'letters' || plane === 'shift' || plane === 'caps';
  const rows = ROWS[letters ? 'letters' : plane === 'symbols' ? 'symbols' : 'numbers'];
  const upper = plane === 'shift' || plane === 'caps';
  const keys: Key[] = [];
  const show = (id: string) => (letters && upper ? id.toUpperCase() : id);
  rows.forEach((row, r) => {
    const y = rowY(r);
    if (r < 2) {
      const total = row.length * K.keyW + (row.length - 1) * K.keyGap;
      row.forEach((id, i) => keys.push({ id, label: show(id), x: (SCREEN.w - total) / 2 + i * (K.keyW + K.keyGap), y, w: K.keyW, h: K.keyH }));
      return;
    }
    keys.push({
      id: letters ? 'shift' : plane === 'symbols' ? '123' : '#+=', x: K.margin, y, w: K.shiftW, h: K.keyH,
      ...(letters ? { icon: plane === 'caps' ? 'capsLock' as const : plane === 'shift' ? 'shiftFilled' as const : 'shift' as const } : { label: plane === 'symbols' ? '123' : '#+=' }),
    });
    const w = letters ? K.keyW : (inner - 2 * K.shiftW - 29 - (row.length - 1) * K.keyGap) / row.length;
    const total = row.length * w + (row.length - 1) * K.keyGap;
    row.forEach((id, i) => keys.push({ id, label: show(id), x: (SCREEN.w - total) / 2 + i * (w + K.keyGap), y, w, h: K.keyH }));
    keys.push({ id: 'delete', icon: 'delete', x: SCREEN.w - K.margin - K.shiftW, y, w: K.shiftW, h: K.keyH });
  });
  const y = rowY(3);
  const side = K.bottomSideW;
  keys.push(
    { id: letters ? '123' : 'abc', label: letters ? '123' : 'ABC', x: K.margin, y, w: side, h: K.keyH },
    { id: 'space', x: K.margin + side + K.keyGap, y, w: inner - 2 * side - 2 * K.keyGap, h: K.keyH },
    { id: 'return', icon: 'return', x: SCREEN.w - K.margin - side, y, w: side, h: K.keyH },
  );
  return keys;
}

interface Typing { plane: Plane; pressed: Stroke | null; session: TypingSession | null; typed: number }

function typingAt(d: Draw): Typing {
  const { t, scene } = d;
  const { sessions } = scene.timeline;
  const upcoming = sessions.find((s) => t < s.sendAt) ?? sessions[sessions.length - 1] ?? null;
  const resting = upcoming?.strokes[0]?.plane ?? 'shift';
  if (!upcoming || t >= upcoming.sendAt) return { plane: resting === 'emoji' ? 'shift' : resting, pressed: null, session: null, typed: 0 };
  let current: Stroke | null = null;
  for (const s of upcoming.strokes) { if (s.t > t) break; current = s; }
  if (!current) return { plane: resting, pressed: null, session: null, typed: 0 };
  const held = t < current.t + current.hold;
  return { plane: held ? current.plane : current.next, pressed: held ? current : null, session: upcoming, typed: current.typed };
}

export function drawKeyboard(d: Draw, top: number): void {
  const { ctx, pal, project } = d;
  const state = typingAt(d);
  ctx.save();
  ctx.translate(0, top);
  ctx.save();
  ctx.shadowColor = pal.glassShadow;
  ctx.shadowBlur = 10 * SCREEN.scale;
  ctx.fillStyle = pal.keyboard;
  roundRect(ctx, 0, 0, SCREEN.w, K.h + K.radius * 2, K.radius);
  ctx.fill();
  ctx.restore();

  if (state.plane === 'emoji') {
    drawEmojiPlane(d, state);
    ctx.restore();
    return;
  }
  drawSuggestions(d, state);
  const { shaper } = d.env;
  const letterPlane = state.plane === 'letters' || state.plane === 'shift' || state.plane === 'caps';
  const keys = keysOf(state.plane);
  let popup: Key | null = null;
  for (const key of keys) {
    const down = state.pressed?.key === key.id;
    const special = !key.label || key.label.length > 1;
    if (down && !special) popup = key;
    ctx.fillStyle = pal.keyShadow;
    roundRect(ctx, key.x, key.y + 0.8, key.w, key.h, K.keyRadius);
    ctx.fill();
    ctx.fillStyle = pal.key;
    roundRect(ctx, key.x, key.y, key.w, key.h, K.keyRadius);
    ctx.fill();
    if (down && special) {
      ctx.fillStyle = d.pal.keyText === '#FFFFFF' ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.10)';
      ctx.fill();
    }
    const cx = key.x + key.w / 2;
    const cy = key.y + key.h / 2;
    if (key.icon) drawIcon(ctx, key.icon, cx, cy, pal.keyText);
    else if (key.label) {
      const long = key.label.length > 1;
      const spec = { size: long ? K.labelSize : letterPlane && state.plane !== 'letters' ? K.letterSize - 2 : K.letterSize, weight: weightOf(project, 400) };
      const line = shaper.shape(key.label, spec);
      const lower = letterPlane && state.plane === 'letters';
      drawLine(ctx, shaper.fonts, line, cx - line.width / 2, capBaseline(cy, spec.size) - (lower ? 1.6 : 0), spec, pal.keyText);
    }
  }
  drawIcon(ctx, 'smiley', K.emojiX, K.iconRowY, fade(pal.keyText, state.pressed?.key === 'emoji' ? 0.45 : 0.88));
  drawIcon(ctx, 'micLarge', K.micX, K.iconRowY, fade(pal.keyText, 0.88));
  if (popup && state.pressed) drawPopup(d, popup, state.pressed.popup || popup.label!);
  ctx.restore();
}

/** The enlarged letter over a pressed key. */
function drawPopup(d: Draw, key: Key, text: string): void {
  const { ctx, pal } = d;
  const { shaper } = d.env;
  const { w, h, lift, radius, size } = K.popup;
  const cx = key.x + key.w / 2;
  const x = Math.max(4, Math.min(SCREEN.w - 4 - w, cx - w / 2));
  const y = key.y - lift - h;
  const b = key.y + key.h;
  const r = K.keyRadius;
  const shoulder = y + h - 8;
  const waist = key.y + 6;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.20)';
  ctx.shadowBlur = 9 * SCREEN.scale;
  ctx.shadowOffsetY = 2 * SCREEN.scale;
  ctx.fillStyle = pal.keyPopup;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.lineTo(x + w, shoulder - 6);
  ctx.bezierCurveTo(x + w, shoulder + 6, key.x + key.w, waist - 10, key.x + key.w, waist + 4);
  ctx.lineTo(key.x + key.w, b - r);
  ctx.arcTo(key.x + key.w, b, key.x, b, r);
  ctx.arcTo(key.x, b, key.x, key.y, r);
  ctx.lineTo(key.x, waist + 4);
  ctx.bezierCurveTo(key.x, waist - 10, x, shoulder + 6, x, shoulder - 6);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const spec = { size, weight: weightOf(d.project, 400) };
  const line = shaper.shape(text, spec);
  const lower = text !== text.toUpperCase();
  drawLine(ctx, shaper.fonts, line, x + w / 2 - line.width / 2, capBaseline(y + h / 2, size) - (lower ? 2.5 : 0), spec, pal.keyText);
}

const COMMON = ('the to and you for that have with this just know like what your about would there think going really because '
  + 'birthday happy present gift surprise tomorrow tonight today someone something thanks thank thought please people party right '
  + 'maybe never want wait where when home here good great love miss open phone photo scan code send sending seriously actually')
  .split(' ');

/** Three predictions above the keyboard. Display only: the literal word, the word being typed, and a common one. */
export function suggestions(full: string, typed: number): string[] {
  const all = graphemes(full);
  const done = all.slice(0, typed).join('');
  if (!done.trim()) return ['I', 'The', 'I’m'];
  const partial = /[\p{L}\p{N}'’]+$/u.exec(done)?.[0] ?? '';
  const rest = all.slice(typed).join('');
  if (!partial) {
    const next = /^\s*([\p{L}\p{N}'’]+)/u.exec(rest)?.[1];
    return [...new Set([next ?? 'I', 'the', 'and', 'to'])].slice(0, 3);
  }
  const word = partial + (/^[\p{L}\p{N}'’]+/u.exec(rest)?.[0] ?? '');
  const low = partial.toLowerCase();
  const match = (w: string) => (/^\p{Lu}/u.test(partial) ? w[0]!.toUpperCase() + w.slice(1) : w);
  const others = COMMON.filter((w) => w.startsWith(low) && w !== low && w !== word.toLowerCase()).map(match);
  const pool = [...(word !== partial ? [word] : []), ...others, `${partial}s`, `${partial}ing`];
  return [`“${partial}”`, pool[0]!, pool[1]!];
}

function drawSuggestions(d: Draw, state: Typing): void {
  const { ctx, pal, project, env } = d;
  const words = suggestions(state.session ? project.messages[state.session.index]!.text : '', state.typed);
  const spec = { size: K.suggestionsSize, weight: weightOf(project, 400) };
  const w = SCREEN.w / 3;
  words.forEach((word, i) => {
    const line = env.shaper.shape(word, spec);
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * w + 6, 0, w - 12, K.firstRowY);
    ctx.clip();
    drawLine(ctx, env.shaper.fonts, line, Math.max(i * w + 8, i * w + w / 2 - line.width / 2), capBaseline(K.suggestionsCenterY, spec.size), spec, pal.keyText);
    ctx.restore();
  });
  ctx.fillStyle = pal.keySeparator;
  for (const x of [w, w * 2]) ctx.fillRect(x - 0.5, K.suggestionsCenterY - K.separatorH / 2, 1, K.separatorH);
}

const EMOJI = '😂❤️🥹😭🎉🥳🎂🎁😍🙏😘🔥😅💕😊👀🤣✨💀😉🫶👍🙈😱🤍😩🎈💖🤯😎🥰😆🤔🙌👏😏💗😢🤗🫠'; // 40 common picks
const CATEGORY_ICONS = 9;

function drawEmojiPlane(d: Draw, state: Typing): void {
  const { ctx, pal, env, project } = d;
  const count = K.emojiCols * K.emojiRows;
  const grid = graphemes(EMOJI).slice(0, count);
  const wanted = state.session ? graphemes(project.messages[state.session.index]!.text).filter(isEmoji) : [];
  // Emoji from the message take fixed places in the grid when they are not there already.
  for (const e of new Set(wanted)) if (!grid.includes(e)) grid[((e.codePointAt(0) ?? 0) * 7) % count] = e;

  ctx.fillStyle = d.darkChrome ? 'rgba(255,255,255,0.10)' : 'rgba(118,118,128,0.12)';
  roundRect(ctx, 14, 12, SCREEN.w - 28, 36, 18);
  ctx.fill();
  const hint = { size: 17, weight: weightOf(project, 400) };
  drawLine(ctx, env.shaper.fonts, env.shaper.shape('Search Emoji', hint), 44, capBaseline(30, 17), hint, pal.placeholder);
  ctx.strokeStyle = pal.placeholder;
  ctx.lineWidth = 1.8;
  circle(ctx, 30, 29, 5.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(34, 33);
  ctx.lineTo(37.4, 36.4);
  ctx.stroke();

  const pitchX = (SCREEN.w - 16) / K.emojiCols;
  const spec = { size: K.emojiSize, weight: 400 };
  grid.forEach((e, i) => {
    const cx = 8 + pitchX * ((i % K.emojiCols) + 0.5);
    const cy = K.emojiTop + K.emojiPitchY * (Math.floor(i / K.emojiCols) + 0.5);
    if (state.pressed?.key === `emoji:${e}`) {
      ctx.fillStyle = d.darkChrome ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.10)';
      roundRect(ctx, cx - pitchX / 2 + 2, cy - K.emojiPitchY / 2, pitchX - 4, K.emojiPitchY, 9);
      ctx.fill();
    }
    const line = env.shaper.shape(e, spec);
    drawLine(ctx, env.shaper.fonts, line, cx - line.width / 2, cy + spec.size * 0.36, spec, pal.keyText);
  });

  const y = K.iconRowY;
  const label = { size: K.labelSize, weight: weightOf(project, 400) };
  const abc = env.shaper.shape('ABC', label);
  drawLine(ctx, env.shaper.fonts, abc, K.emojiX - abc.width / 2, capBaseline(y, label.size), label, fade(pal.keyText, state.pressed?.key === 'abc' ? 0.45 : 0.88));
  for (let i = 0; i < CATEGORY_ICONS; i++) {
    const x = 92 + i * 27;
    ctx.fillStyle = fade(pal.keyText, i === 0 ? 0.85 : 0.32);
    circle(ctx, x, y, i === 0 ? 4.6 : 3.4);
    ctx.fill();
  }
  drawIcon(ctx, 'delete', K.micX, y, fade(pal.keyText, 0.88));
}
