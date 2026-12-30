import { describe, expect, it } from 'vitest';
import type { Asset } from '../src/model/types';
import { claudeInstructions, EXAMPLE } from '../src/slides/claude-instructions';
import { blankSlideshow, makeSlide, sampleSlideshow } from '../src/slides/defaults';
import { duplicatePreset, withPreset } from '../src/slides/preset-library';
import { BUILT_IN } from '../src/slides/presets';
import { discloses, wordCount } from '../src/slides/rules';
import { applySlideScript, cleanTags, parseSlideScript, toSlideScript } from '../src/slides/script';
import type { Slide, SlideshowProject } from '../src/slides/types';
import { chat } from './helpers';

const ALL = [...BUILT_IN];
/** The example of the brief, word for word. */
const BRIEF = `size: 9:16
preset: his-birthday
caption: the small stuff hits hardest, save this for his birthday week
tags: #boyfriendbirthday #birthdayideas #giftsforhim
--- cover
5 birthday gifts for him that aren't cologne
--- cover
What he asked for vs what he got
--- photo
1. A playlist with one song from every month together
--- color
Who's the bigger drama queen? No "both".
--- gift app
5. A gift he opens on his phone at midnight
--- chat
ok but where do I even put a letter like this??
--- photo
Save this for the week before`;

const apply = (p: SlideshowProject, text: string) => applySlideScript(p, parseSlideScript(text, ALL));
const short = (s: Slide) => [s.kind, s.app, s.text];

describe('a slideshow script', () => {
  it('reads the example of the brief', () => {
    const script = parseSlideScript(BRIEF, ALL);
    expect(script.errors).toEqual([]);
    const p = applySlideScript(blankSlideshow(), script);
    expect(p).toMatchObject({ size: '9:16', presetId: 'his-birthday', caption: 'the small stuff hits hardest, save this for his birthday week', hashtags: '#boyfriendbirthday #birthdayideas #giftsforhim' });
    expect(p.covers.map(short)).toEqual([['photo', false, "5 birthday gifts for him that aren't cologne"], ['photo', false, 'What he asked for vs what he got']]);
    expect(p.slides.map(short)).toEqual([
      ['photo', false, '1. A playlist with one song from every month together'], ['color', false, 'Who\'s the bigger drama queen? No "both".'],
      ['gift', true, '5. A gift he opens on his phone at midnight'], ['chat', false, 'ok but where do I even put a letter like this??'], ['photo', false, 'Save this for the week before'],
    ]);
  });
  it('writes the same text back', () => {
    expect(toSlideScript(apply(blankSlideshow(), BRIEF), ALL)).toBe(BRIEF);
  });
  it('survives the round trip with everything it can hold', () => {
    const own = duplicatePreset({ ...BUILT_IN[1]!, name: 'Loud & proud' }, ALL);
    const p: SlideshowProject = {
      ...withPreset(blankSlideshow(), own), size: '4:5', caption: 'first line\nsecond \\n line', hashtags: '#a #b',
      covers: [makeSlide({ text: 'one\ntwo' }), makeSlide({ kind: 'color', text: 'on color', app: true }), makeSlide({ kind: 'chat', text: '' })],
      slides: [
        makeSlide({ text: 'with a gap\n\nbelow', credit: 'Jane Doe, Pexels' }),
        makeSlide({ kind: 'color', text: '--- not a slide\ncredit: not a credit\n\\ a backslash\n```' }),
        makeSlide({ kind: 'gift', app: true, text: 'emoji 🎂 and “quotes”' }), makeSlide({ kind: 'chat' }),
      ],
    };
    const choices = [...ALL, own];
    const text = toSlideScript(p, choices);
    expect(text).toContain('preset: loud-proud-copy');
    const script = parseSlideScript(text, choices);
    expect(script.errors).toEqual([]);
    // Applied to the slideshow it came from, nothing changes at all.
    expect(applySlideScript(p, script)).toEqual(p);
    // Applied to an empty one, everything a script can carry arrives.
    const fresh = applySlideScript(blankSlideshow(), script);
    expect(toSlideScript(fresh, choices)).toBe(text);
    expect(fresh.presets).toEqual([own]);
  });
  it('keeps pictures and chats that are already placed, matched in order', () => {
    const asset = (id: string): Asset => ({ id, name: id, mime: 'image/png', dataUrl: 'data:,', w: 1, h: 1 });
    const talk = chat(['hi']);
    const old: SlideshowProject = {
      ...blankSlideshow(), assets: { c: asset('c'), one: asset('one'), two: asset('two'), g: asset('g') },
      covers: [makeSlide({ picture: 'c' })],
      slides: [
        makeSlide({ picture: 'one', view: { x: 1, y: 0, zoom: 2 }, credit: 'Ana, Pexels' }), makeSlide({ kind: 'gift', picture: 'g' }),
        makeSlide({ picture: 'two', credit: 'Ben, Unsplash' }), makeSlide({ kind: 'chat', chat: talk, moment: 1.5 }),
      ],
    };
    const p = apply(old, '--- cover\nA\n--- cover\nB\n--- chat\nc\n--- photo\n1\n--- photo\n2\ncredit: Cleo, Pexels\n--- photo\n3\n--- gift app\ng');
    expect(p.covers.map((s) => s.picture)).toEqual(['c', null]);
    expect(p.slides.map((s) => s.picture)).toEqual([null, 'one', 'two', null, 'g']);
    expect(p.slides[0]).toMatchObject({ text: 'c', chat: talk, moment: 1.5 });
    expect(p.slides[1]).toMatchObject({ text: '1', view: { x: 1, y: 0, zoom: 2 }, credit: 'Ana, Pexels' });
    expect(p.slides[2]!.credit).toBe('Cleo, Pexels');
    // A script without settings leaves them alone.
    expect([p.size, p.presetId, p.caption]).toEqual([old.size, old.presetId, old.caption]);
  });
  it('gives covers the kind of the preset, unless the script names one', () => {
    expect(apply(blankSlideshow(), 'preset: questions\n--- cover\nhi').covers[0]!.kind).toBe('color');
    expect(apply(blankSlideshow(), 'preset: questions\n--- cover photo\nhi').covers[0]!.kind).toBe('photo');
  });
  it('accepts an answer with the marks of a code block, and Windows line ends', () => {
    const script = parseSlideScript(`\`\`\`text\n${BRIEF}\n\`\`\`\n`.replace(/\n/g, '\r\n'), ALL);
    expect(script.errors).toEqual([]);
    expect(script.drafts.at(-1)!.text).toBe('Save this for the week before');
  });
  it('says what is wrong, line by line', () => {
    const { errors } = parseSlideScript('size: square\npreset: nope\nhello\n--- cover\nhi\n---\nx\n--- video\ny\n--- app', ALL);
    expect(errors.map((e) => e.line)).toEqual([1, 2, 3, 6, 8, 10]);
    expect(errors[1]!.message).toContain('his-birthday, bestie, questions, plain');
    expect(errors[4]!.message).toContain('"video"');
    expect(parseSlideScript('--- photo\nhi', ALL).errors).toMatchObject([{ line: 2, message: expect.stringContaining('at least one cover') as string }]);
    expect(parseSlideScript('', ALL).errors).toEqual([]);
  });
  it('tidies hashtags', () => {
    expect(cleanTags(' birthday, #gifts  ##forhim ')).toBe('#birthday #gifts #forhim');
    expect(cleanTags(' # ')).toBe('');
  });
});

describe('the instructions for Claude', () => {
  const project = { ...sampleSlideshow(), size: '4:5', presetId: 'bestie' } as const;
  const text = claudeInstructions(project, ALL);
  it('name the size and preset of this slideshow, and the rules', () => {
    expect(text).toContain('size: 4:5\npreset: bestie\n');
    for (const part of ['6 to 8 slides', 'At most 8 words', 'At most 10 words', 'at most 50 words', 'slide 5 at the earliest', 'Never suggest Pinterest', '"I made"', '[replace this with your topic]']) expect(text).toContain(part);
  });
  it('show an example that opens and follows the rules itself', () => {
    const script = parseSlideScript(EXAMPLE, ALL);
    expect(script.errors).toEqual([]);
    const covers = script.drafts.filter((d) => d.cover);
    const body = script.drafts.filter((d) => !d.cover);
    expect(covers.every((c) => wordCount(c.text) <= 8 && !c.app)).toBe(true);
    expect(body.every((s) => wordCount(s.text) <= 10)).toBe(true);
    expect(Math.max(...covers.map((c) => wordCount(c.text))) + body.reduce((n, s) => n + wordCount(s.text), 0)).toBeLessThanOrEqual(50);
    expect(body.findIndex((s) => s.app) + 2).toBeGreaterThanOrEqual(5);
    expect(body.some((s) => discloses(s.text))).toBe(true);
    expect(body.length + 1).toBeGreaterThanOrEqual(6);
    expect(body.length + 1).toBeLessThanOrEqual(8);
  });
});
