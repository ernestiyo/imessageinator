import { describe, expect, it } from 'vitest';
import { makeMessage, makeParticipant, sampleProject } from '../src/model/defaults';
import type { Message, Project } from '../src/model/types';
import { applyScript, isClockTime, parseScript, toScript } from '../src/script/script';
import { chat } from './helpers';

/** What a script can carry about a message. */
const essence = (p: Project) => p.messages.map(({ from, kind, text, qrLink, time, dateLine, pauseAfter, typing, reaction }) => ({
  from: from === 'me' ? 'me' : p.participants.find((x) => x.id === from)!.name,
  kind, text, qrLink, time, pauseAfter, reaction, date: dateLine.on ? dateLine.text : '', typing: typing.mode === 'fixed' ? typing.seconds : typing.mode,
}));
const roundTrip = (p: Project) => {
  const parsed = parseScript(toScript(p));
  expect(parsed.errors).toEqual([]);
  return applyScript(p, parsed);
};

describe('script', () => {
  it('reads every tag', () => {
    const { drafts, names, errors } = parseScript([
      '--- Today 9:41 AM', 'Maya: are you home yet?? [typing 3s]', 'Me: just walked in [react ❤️] [pause 2s]', 'you: why',
      'Maya: hold on [no typing] [time 9:42] [react haha]', 'Maya: [photo]', 'Maya: [qr https://example.com/g/1?a=b] [react !!]',
    ].join('\n'));
    expect(errors).toEqual([]);
    expect(names).toEqual(['Maya']);
    expect(drafts.map((d) => d.from)).toEqual(['Maya', 'me', 'me', 'Maya', 'Maya', 'Maya']);
    const [a, b, , d, e, f] = drafts.map((x) => x.patch);
    expect(a).toMatchObject({ text: 'are you home yet??', dateLine: { on: true, text: 'Today 9:41 AM' }, typing: { mode: 'fixed', seconds: 3 } });
    expect(b).toMatchObject({ text: 'just walked in', reaction: { kind: 'heart' }, pauseAfter: 2 });
    expect(d).toMatchObject({ text: 'hold on', typing: { mode: 'off' }, time: '9:42', reaction: { kind: 'haha' } });
    expect(e).toMatchObject({ kind: 'photo' });
    expect(f).toMatchObject({ kind: 'qr', qrLink: 'https://example.com/g/1?a=b', reaction: { kind: 'exclaim' } });
  });

  it('survives a round trip: sample chat', () => {
    const p = sampleProject();
    expect(essence(roundTrip(p))).toEqual(essence(p));
  });
  it('survives a round trip: awkward text and every option', () => {
    const texts = ['a: b: c', 'array[0] and [brackets]', 'the tag [pause 2s] as text', 'back\\slash \\n', 'two\nlines', '[photo]', '--- not a date', 'https://example.com/x?y=1', 'emoji 👩‍👩‍👧 end'];
    const extras: Partial<Message>[] = [
      { pauseAfter: 0.5 }, { typing: { mode: 'off', seconds: 2 } }, { typing: { mode: 'fixed', seconds: 1.5 } }, { reaction: { kind: 'question' } },
      { reaction: { kind: 'emoji', emoji: '🎉' } }, { time: '9:42' }, { dateLine: { on: true, text: 'Yesterday 8:00 PM' } },
    ];
    const p = chat([...texts.map((text) => ({ text })), ...extras.map((e) => ({ text: 'x', ...e }))]);
    expect(essence(roundTrip(p))).toEqual(essence(p));
    expect(toScript(roundTrip(p))).toBe(toScript(p));
  });
  it('survives a round trip: group chat, with the same people', () => {
    const [a, b] = [makeParticipant('Maya'), makeParticipant('Leo Ruiz')];
    const p: Project = { ...sampleProject(), group: { on: true, name: 'Crew', avatar: null }, participants: [a, b], messages: [makeMessage({ from: a.id, text: 'hi' }), makeMessage({ from: b.id, text: 'yo' }), makeMessage({ text: 'hey' })] };
    const back = roundTrip(p);
    expect(essence(back)).toEqual(essence(p));
    expect(back.participants).toEqual([a, b]);
  });

  it('reports each problem with its line', () => {
    const { errors, drafts } = parseScript(['Maya: ok', 'no colon here', 'Me:', 'Maya: hi [pause soon]', '', 'Maya: [qr not-a-link]', 'Maya: look [photo]', 'Maya: x [react wow]', 'Maya: x [time 25:00]', '---', '--- Today'].join('\n'));
    expect(errors.map((e) => e.line)).toEqual([2, 3, 4, 6, 7, 8, 9, 10, 11]);
    expect(drafts).toHaveLength(1);
  });

  it('renames the contact in a one-to-one chat', () => {
    const p = chat(['hi']);
    const next = applyScript(p, parseScript('Sam: hey\nMe: hi'));
    expect(next.participants.map((x) => x.name)).toEqual(['Sam']);
    expect(next.group.on).toBe(false);
  });
  it('turns into a group chat with two names', () => {
    const next = applyScript(chat(['hi']), parseScript('Maya: hey\nLeo: yo'));
    expect(next.group.on).toBe(true);
    expect(next.participants.map((x) => x.name)).toEqual(['Maya', 'Leo']);
  });
  it('keeps photos that were already added', () => {
    const p = chat([{ kind: 'photo', photo: 'a1' }, { kind: 'qr', qrSource: 'upload', photo: 'a2', qrLink: 'https://x.example/1' }]);
    expect(roundTrip(p).messages.map((m) => m.photo)).toEqual(['a1', 'a2']);
  });
  it('knows a clock time', () => {
    expect(['9:41', '21:05', '9:41 AM'].every(isClockTime)).toBe(true);
    expect(['941', '9:60', '24:00', ''].some(isClockTime)).toBe(false);
  });
});
