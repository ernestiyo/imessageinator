import { describe, expect, it } from 'vitest';
import { SCREEN } from '../src/engine/ios-metrics';
import { baseTime, compileTimeline, frameCount, scrollAt, typingSeconds, type QrPart, type Timeline } from '../src/engine/timeline';
import { TIMING } from '../src/engine/timing';
import { makeMessage } from '../src/model/defaults';
import { chat, long, QR } from './helpers';

const type = { mode: 'type', speed: 1 } as const;
const scroll = { mode: 'scroll', speed: 1 } as const;
const arrivals = (tl: Timeline) => tl.steps.filter((s) => s.cause === 'receive' || s.cause === 'send');

describe('timeline: determinism', () => {
  const project = chat(['hey', '> Just walked in, why? I had a long day', 'look at this', QR]);
  it('gives the same result for the same seed', () => {
    expect(compileTimeline(project)).toEqual(compileTimeline(structuredClone(project)));
  });
  it('types with another rhythm for another seed', () => {
    const other = compileTimeline({ ...project, seed: 43 });
    expect(other.sessions[0]!.strokes.map((s) => s.t)).not.toEqual(compileTimeline(project).sessions[0]!.strokes.map((s) => s.t));
  });
  it('keeps the rhythm of a message when an earlier message changes', () => {
    const gaps = (tl: Timeline) => tl.sessions[0]!.strokes.map((s, i, all) => +(s.t - all[Math.max(0, i - 1)]!.t).toFixed(6));
    const edited = chat(['hey there, how are you doing', '> Just walked in, why? I had a long day', 'look at this', QR]);
    expect(gaps(compileTimeline(edited))).toEqual(gaps(compileTimeline(project)));
  });
});

describe('timeline: Type & send', () => {
  it('types at a human speed, for many seeds', () => {
    const text = '> so I came home and there was a box on the table with my name on it and nobody around';
    const rates = Array.from({ length: 40 }, (_, seed) => {
      const s = compileTimeline({ ...chat([text]), seed }).sessions[0]!;
      return s.strokes.filter((k) => k.char).length / (s.strokes.at(-1)!.t - s.start);
    });
    const mean = rates.reduce((a, b) => a + b) / rates.length;
    expect(mean).toBeGreaterThan(7.5);
    expect(mean).toBeLessThan(10);
    expect(Math.min(...rates)).toBeGreaterThan(6);
    expect(Math.max(...rates)).toBeLessThan(11);
  });
  it('types every character, in order, before sending', () => {
    const { sessions } = compileTimeline(chat(['> Hi Leo! 3 cakes 🎂 ok?']));
    const { strokes, sendAt } = sessions[0]!;
    expect(strokes.map((s) => s.char).join('')).toBe('Hi Leo! 3 cakes 🎂 ok?');
    strokes.slice(1).forEach((s, i) => expect(s.t).toBeGreaterThan(strokes[i]!.t));
    expect(sendAt).toBeGreaterThan(strokes.at(-1)!.t);
  });
  it('shows typing dots for a time that grows with the message, up to a limit', () => {
    const m = (text: string, typing = makeMessage().typing) => makeMessage({ from: 'maya', text, typing });
    expect(typingSeconds(m('hey'))).toBeCloseTo(TIMING.incoming.typingBase + 3 * TIMING.incoming.typingPerChar);
    expect(typingSeconds(m('x'.repeat(500)))).toBe(TIMING.incoming.typingMax);
    expect(typingSeconds(m('hey', { mode: 'fixed', seconds: 2.5 }))).toBe(2.5);
    expect(typingSeconds(m('hey', { mode: 'off', seconds: 2.5 }))).toBe(0);
  });
  it('adds the pause after a message', () => {
    const gap = (pauseAfter: number) => {
      const [a, b] = arrivals(compileTimeline(chat([{ text: 'one', pauseAfter }, 'two'])));
      return b!.t - a!.t;
    };
    expect(gap(4) - gap(0)).toBeCloseTo(4);
  });
  it('changes the clock when a message with a time arrives', () => {
    const tl = compileTimeline(chat(['one', { text: 'two', time: '9:42' }]));
    expect(tl.clock).toEqual([{ t: 0, text: '9:41' }, { t: arrivals(tl)[1]!.t, text: '9:42' }]);
  });
  it('shows receipts as iMessage does: read in a chat with one person, never for SMS or as read in a group', () => {
    const p = chat(['hi', '> hey', 'ok']);
    const kinds = (patch: object) => compileTimeline({ ...p, phone: { ...p.phone, receipt: 'read' }, ...patch }).steps.flatMap((s) => (s.receipt ? [s.receipt.kind] : []));
    expect(kinds({})).toContain('read');
    expect(new Set(kinds({ group: { ...p.group, on: true } }))).toEqual(new Set(['delivered']));
    expect(kinds({ service: 'sms' })).toEqual([]);
  });
  it('never goes back in time', () => {
    const tl = compileTimeline(chat([...long(12), { text: 'x', reaction: { kind: 'heart' } }, '> ok', '> and again', QR]));
    for (const list of [tl.steps, tl.taps, tl.keyboard, tl.clock]) list.slice(1).forEach((e, i) => expect(e.t).toBeGreaterThanOrEqual(list[i]!.t));
  });
});

describe('timeline: Scroll through', () => {
  it('starts complete, holds, scrolls at reading speed, then holds before the end', () => {
    const tl = compileTimeline(chat([...long(30), QR], { playback: scroll }));
    expect(tl.steps).toHaveLength(1);
    expect(tl.steps[0]!.count).toBe(31);
    const s = tl.scroll!;
    expect(s.t).toBe(TIMING.scroll.holdTop);
    const middle = s.t + s.duration / 2;
    expect(scrollAt(s, middle + 0.5) - scrollAt(s, middle - 0.5)).toBeCloseTo(TIMING.scroll.speed);
    expect(scrollAt(s, 0)).toBe(0);
    expect(scrollAt(s, s.t + s.duration)).toBeCloseTo(s.distance);
    expect(tl.qr!.tapAt).toBeCloseTo(s.t + s.duration + TIMING.scroll.holdQr + TIMING.qr.pause);
  });
  it('eases smoothly: speed never jumps', () => {
    const s = compileTimeline(chat([...long(30), QR], { playback: scroll })).scroll!;
    const step = 1 / 60;
    let before = 0;
    for (let t = 0; t < s.t + s.duration + 0.2; t += step) {
      const speed = (scrollAt(s, t + step) - scrollAt(s, t)) / step;
      expect(Math.abs(speed - before)).toBeLessThan((TIMING.scroll.speed / TIMING.scroll.ease) * step * 1.6);
      before = speed;
    }
  });
  it('does not scroll a chat that fits', () => {
    const tl = compileTimeline(chat(['hi', '> hey'], { playback: scroll }));
    expect(tl.scroll).toBeNull();
    expect(tl.duration).toBeCloseTo(TIMING.scroll.holdFits + 1.5, 1);
  });
});

describe('timeline: the QR part', () => {
  const parts = (q: QrPart) => [q.viewerStart - q.tapAt, q.viewerEnd - q.viewerStart, q.pressStart - q.viewerEnd, q.menuStart - q.pressStart, q.menuEnd - q.menuStart, q.menuTapAt - q.menuEnd, q.safariStart - q.menuTapAt, q.safariEnd - q.safariStart];
  it('is never shortened, whatever the chat or mode', () => {
    const Q = TIMING.qr;
    const expected = [Q.tap, Q.viewerOpen, Q.holdViewer, Q.longPress, Q.menuOpen, Q.holdMenu, Q.menuTap, Q.safariOpen];
    for (const playback of [type, scroll]) {
      for (const lines of [[QR], ['hi', QR], [...long(60), QR]]) {
        parts(compileTimeline(chat(lines, { playback })).qr!).forEach((v, i) => expect(v).toBeCloseTo(expected[i]!, 6));
      }
    }
  });
  it('uses the last QR message and brings it into view when text follows', () => {
    const tl = compileTimeline(chat([{ ...QR, qrLink: 'https://a.example/1' }, ...long(3), { ...QR, qrLink: 'https://b.example/2' }, ...long(20)]));
    expect(tl.qr!.link).toBe('https://b.example/2');
    expect(tl.reveal).not.toBeNull();
    expect(tl.qr!.from.y).toBeGreaterThan(0);
    expect(tl.qr!.from.y + tl.qr!.from.h).toBeLessThan(SCREEN.h);
  });
  it('ends after the hold when there is no QR message', () => {
    const project = chat(['hi']);
    const at = (endHold: number) => compileTimeline({ ...project, export: { ...project.export, endHold } }).duration;
    expect(compileTimeline(project).qr).toBeNull();
    expect(at(3) - at(1)).toBeCloseTo(2, 5);
  });
});

describe('timeline: speed', () => {
  it('scales the whole video and changes nothing else', () => {
    const lines = ['hey', '> what is it', QR];
    const one = compileTimeline(chat(lines, { playback: { mode: 'type', speed: 1 } }));
    for (const speed of [0.5, 1.5, 2]) {
      const other = compileTimeline(chat(lines, { playback: { mode: 'type', speed } }));
      expect(other.steps).toEqual(one.steps);
      expect(Math.abs(other.duration - one.duration / speed)).toBeLessThanOrEqual(1 / 30 + 1e-9);
      expect(baseTime(other, 1)).toBeCloseTo(speed);
    }
  });
  it('is a whole number of frames at 60 and 30 fps', () => {
    for (let seed = 0; seed < 25; seed++) {
      const tl = compileTimeline({ ...chat(['hey', '> what is it', QR], { playback: { mode: 'type', speed: 1.5 } }), seed });
      expect(frameCount(tl, 60) / 60).toBeCloseTo(tl.duration, 9);
      expect(frameCount(tl, 30) / 30).toBeCloseTo(tl.duration, 9);
    }
  });
});
