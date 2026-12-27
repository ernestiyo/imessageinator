import { describe, expect, it } from 'vitest';
import { CHAT, SCREEN } from '../src/engine/ios-metrics';
import { keystrokes } from '../src/engine/keys';
import { bodySpec, inputBar, layoutChat, measureMessages, photoSize, type ChatState } from '../src/engine/layout';
import { approximateShaper, bigEmojiCount, graphemes, isEmoji } from '../src/engine/text';
import { makeParticipant } from '../src/model/defaults';
import type { Project } from '../src/model/types';
import { chat } from './helpers';

const shaper = approximateShaper();
const all = (p: Project, patch: Partial<ChatState> = {}) => layoutChat(p, measureMessages(p, shaper), { count: p.messages.length, typing: null, receipt: null, reactions: p.messages.length, ...patch });
const msgs = (p: Project, patch?: Partial<ChatState>) => all(p, patch).items.filter((i) => i.type === 'msg');

describe('text', () => {
  const spec = { size: 17, weight: 400 };
  it('wraps at words, within the width, and loses nothing', () => {
    const text = 'A much longer message that has to wrap over a few lines so we can check it properly';
    const { lines, width } = shaper.wrap(text, spec, 200);
    expect(lines.length).toBeGreaterThan(2);
    expect(width).toBeLessThanOrEqual(200);
    expect(lines.map((l) => l.text).join(' ')).toBe(text);
  });
  it('breaks one endless word between characters', () => {
    const word = 'a'.repeat(120);
    const { lines, width } = shaper.wrap(word, spec, 200);
    expect(width).toBeLessThanOrEqual(200);
    expect(lines.map((l) => l.text).join('')).toBe(word);
  });
  it('keeps line breaks, also empty lines', () => {
    expect(shaper.wrap('one\n\ntwo', spec, 200).lines.map((l) => l.text)).toEqual(['one', '', 'two']);
  });
  it('never splits an emoji', () => {
    const family = '👩‍👩‍👧';
    const { lines } = shaper.wrap(family.repeat(20), spec, 100);
    expect(lines.every((l) => graphemes(l.text).every((g) => g === family))).toBe(true);
  });
  it('tells emoji from text', () => {
    expect(['😭', '❤️', '🇺🇸', '1️⃣', '👍🏽'].every(isEmoji)).toBe(true);
    expect(['a', '1', '#', '©', '™', '!'].some(isEmoji)).toBe(false);
    expect([bigEmojiCount('😭'), bigEmojiCount('🎁 🎂'), bigEmojiCount('🎉🎉🎉'), bigEmojiCount('🎉🎉🎉🎉'), bigEmojiCount('ok 😭')]).toEqual([1, 2, 3, 0, 0]);
  });
});

describe('bubbles', () => {
  it('sit left for them and right for us, inside the limits', () => {
    const [a, b] = msgs(chat(['hey', `> ${'long words here '.repeat(20)}`]));
    expect(a!.x).toBe(CHAT.edge);
    expect(b!.x + b!.w).toBeCloseTo(SCREEN.w - CHAT.edge);
    expect(b!.w).toBeLessThanOrEqual(CHAT.maxWidth);
  });
  it('have a tail only on the last of a run', () => {
    expect(msgs(chat(['a', 'b', 'c', '> d', '> e', 'f'])).map((i) => i.tail)).toEqual([false, false, true, false, true, true]);
  });
  it('move closer within a run than between people', () => {
    const [a, b, c] = msgs(chat(['a', 'b', '> c']));
    expect(b!.y - a!.y - a!.h).toBeCloseTo(CHAT.gapInGroup);
    expect(c!.y - b!.y - b!.h).toBeCloseTo(CHAT.gapBetween);
  });
  it('start a new run after a date line', () => {
    const p = chat(['a', { text: 'b', dateLine: { on: true, text: 'Today 9:41 AM' } }]);
    expect(msgs(p).map((i) => i.tail)).toEqual([true, true]);
    expect(all(p).items.filter((i) => i.type === 'date')).toHaveLength(1);
  });
  it('have no tail for photos and big emoji', () => {
    expect(msgs(chat([{ kind: 'photo' }, '> 😭'])).map((i) => i.tail)).toEqual([false, false]);
  });
  it('grow with Dynamic Type', () => {
    const p = chat(['hello there']);
    const big: Project = { ...p, phone: { ...p.phone, textSize: 'xxxLarge' } };
    expect(bodySpec(big).size).toBeGreaterThan(bodySpec(p).size);
    expect(msgs(big)[0]!.h).toBeGreaterThan(msgs(p)[0]!.h);
  });
  it('keep a photo inside its limits and in shape', () => {
    for (const [w, h] of [[4000, 3000], [3000, 4000], [1000, 1000], [6000, 500]] as const) {
      const s = photoSize(w, h);
      expect(s.w).toBeLessThanOrEqual(CHAT.maxWidth);
      expect(s.w).toBeGreaterThan(0);
      expect(s.h).toBeGreaterThan(0);
    }
  });
});

describe('group chats', () => {
  const [maya, leo] = [makeParticipant('Maya', 'maya'), makeParticipant('Leo', 'leo')];
  const p: Project = { ...chat(['a', 'b', { text: 'c', from: 'leo' }, '> d']), group: { on: true, name: 'Crew', avatar: null }, participants: [maya, leo] };
  it('name the sender once per run', () => {
    expect(all(p).items.filter((i) => i.type === 'name').map((i) => i.text)).toEqual(['Maya', 'Leo']);
  });
  it('show an avatar beside the last bubble of a run', () => {
    expect(msgs(p).map((i) => i.avatar)).toEqual([undefined, 'maya', 'leo', undefined]);
  });
});

describe('typing on the keyboard', () => {
  const keys = (text: string) => keystrokes(text).map((k) => k.key).join(' ');
  it('uses shift, number and emoji planes like iOS', () => {
    expect(keys('Hi')).toBe('h i');
    expect(keys('ok Leo')).toBe('o k space shift l e o');
    expect(keys('at 9')).toBe('a t space 123 9');
    expect(keys('ok 😭')).toBe('o k space emoji emoji:😭');
  });
  it('grows the text field with each line', () => {
    expect(inputBar(1, 3, 17).h).toBeGreaterThan(inputBar(1, 1, 17).h);
    expect(inputBar(1, 3, 17).bottom).toBe(inputBar(1, 1, 17).bottom);
  });
});
