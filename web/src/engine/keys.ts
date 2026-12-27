import { graphemes, isEmoji } from './text';

export type Plane = 'letters' | 'shift' | 'caps' | 'numbers' | 'symbols' | 'emoji';
export interface KeyStroke {
  /** Key on the plane that is showing: a character, or shift, 123, abc, #+=, emoji, space, return, delete. */
  key: string;
  plane: Plane;
  /** Plane after the key is released. */
  next: Plane;
  /** Character shown in the pop-up. */
  popup: string;
  /** Characters of the message present after this key. */
  typed: number;
  char: string;
}

export const ROWS: Record<'letters' | 'numbers' | 'symbols', string[][]> = {
  letters: ['qwertyuiop'.split(''), 'asdfghjkl'.split(''), 'zxcvbnm'.split('')],
  numbers: ['1234567890'.split(''), ['-', '/', ':', ';', '(', ')', '$', '&', '@', '"'], ['.', ',', '?', '!', "'"]],
  symbols: [['[', ']', '{', '}', '#', '%', '^', '*', '+', '='], ['_', '\\', '|', '~', '<', '>', '€', '£', '¥', '•'], ['.', ',', '?', '!', "'"]],
};
const NUMBERS = new Set(ROWS.numbers.flat());
const SYMBOLS = new Set(ROWS.symbols.flat().filter((c) => !NUMBERS.has(c)));
const SAME_KEY: Record<string, string> = { '’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '.' };

/** The key presses that type `text` on the iOS keyboard, including shift and plane switches. */
export function keystrokes(text: string): KeyStroke[] {
  const list = graphemes(text);
  const out: KeyStroke[] = [];
  const upperAt = (i: number) => i < list.length && /\p{Lu}/u.test(list[i]!);
  let plane: Plane = upperAt(0) ? 'shift' : 'letters';
  const press = (key: string, next: Plane, typed: number, char = '', popup = '') => {
    out.push({ key, plane, next, popup, typed, char });
    plane = next;
  };

  list.forEach((g, i) => {
    const typed = i + 1;
    const next = list[i + 1];
    if (isEmoji(g)) {
      if (plane !== 'emoji') press('emoji', 'emoji', i);
      press(`emoji:${g}`, 'emoji', typed, g);
      if (next !== undefined && !isEmoji(next)) press('abc', upperAt(i + 1) ? 'shift' : 'letters', typed);
      return;
    }
    if (g === ' ' || g === '\n') {
      const sentence = i === 0 || /[.!?\n]/.test(list[i - 1]!);
      press(g === ' ' ? 'space' : 'return', upperAt(i + 1) && (sentence || g === '\n') ? 'shift' : plane === 'caps' ? 'caps' : 'letters', typed, g);
      return;
    }
    const c = SAME_KEY[g] ?? g;
    if (NUMBERS.has(c) || SYMBOLS.has(c)) {
      const want: Plane = SYMBOLS.has(c) ? 'symbols' : 'numbers';
      if (plane !== want) {
        if (want === 'symbols') { if (plane !== 'numbers') press('123', 'numbers', i); press('#+=', 'symbols', i); }
        else press('123', 'numbers', i);
      }
      const letterNext = next !== undefined && /\p{L}/u.test(next);
      // iOS returns to letters by itself after an apostrophe.
      press(c, c === "'" && letterNext ? 'letters' : want, typed, g, c);
      if (letterNext && plane !== 'letters') press('abc', upperAt(i + 1) ? 'shift' : 'letters', typed);
      return;
    }
    const base = g.normalize('NFD')[0]!.toLowerCase();
    const upper = /\p{Lu}/u.test(g);
    if (plane === 'numbers' || plane === 'symbols') press('abc', 'letters', i);
    if (upper && plane === 'letters') press('shift', upperAt(i + 1) ? 'caps' : 'shift', i);
    if (!upper && (plane === 'caps' || plane === 'shift')) press('shift', 'letters', i);
    press(base, plane === 'caps' && next !== undefined ? 'caps' : 'letters', typed, g, g);
  });
  return out;
}
