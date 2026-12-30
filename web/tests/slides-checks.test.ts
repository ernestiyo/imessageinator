import { describe, expect, it } from 'vitest';
import { approximateShaper } from '../src/engine/text';
import type { Asset } from '../src/model/types';
import { checkSlideshow, type CheckId, type Finding } from '../src/slides/checks';
import { makeSlide, sampleSlideshow } from '../src/slides/defaults';
import { createSlideEnv, SlideImages } from '../src/slides/env';
import { slideName, variantLetter } from '../src/slides/names';
import { duplicatePreset, withPreset } from '../src/slides/preset-library';
import { BUILT_IN } from '../src/slides/presets';
import { layoutText } from '../src/slides/render';
import { discloses, wordCount } from '../src/slides/rules';
import { approximateSlideShaper } from '../src/slides/text-fit';
import type { Slide, SlideshowProject } from '../src/slides/types';
import { chat } from './helpers';

const env = createSlideEnv(new SlideImages(), approximateShaper(), () => approximateSlideShaper(approximateShaper()));
const check = (p: SlideshowProject): Finding[] => checkSlideshow(p, (ref) => layoutText(p, ref, env));
const finding = (p: SlideshowProject, id: CheckId) => check(p).find((f) => f.id === id);
const names = (p: SlideshowProject, id: CheckId) => finding(p, id)?.slides.map((ref) => slideName(p, ref));

const asset = (id: string, dataUrl = `data:,${id}`): Asset => ({ id, name: id, mime: 'image/png', dataUrl, w: 1, h: 1 });
/** One cover and six slides that follow every rule. BirthdayWishBox does not show. */
function good(change: (slides: Slide[], covers: Slide[]) => void = () => undefined, patch: Partial<SlideshowProject> = {}): SlideshowProject {
  const photo = (id: string, text: string) => makeSlide({ text, picture: id, credit: 'Jane, Pexels' });
  const covers = [photo('p0', 'What he asked for')];
  const slides = [photo('p1', 'one'), photo('p2', 'two'), photo('p3', 'three'), makeSlide({ kind: 'color', text: 'four' }), photo('p5', 'five'), photo('p6', 'six')];
  change(slides, covers);
  return { ...sampleSlideshow(), caption: 'save this', covers, slides, assets: Object.fromEntries([0, 1, 2, 3, 5, 6].map((n) => [`p${n}`, asset(`p${n}`)])), ...patch };
}
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

describe('the check list', () => {
  it('is empty when a slideshow follows the playbook', () => {
    expect(check(good())).toEqual([]);
  });
  it('wants 6 to 8 slides, cover included', () => {
    expect(finding(good((s) => { s.length = 5; }), 'count')).toBeUndefined();
    expect(finding(good((s) => { s.length = 4; }), 'count')!.message).toContain('5 slides');
    expect(finding(good((s) => { s.push(makeSlide({ kind: 'color' })); }), 'count')).toBeUndefined();
    expect(finding(good((s) => { s.push(makeSlide({ kind: 'color' }), makeSlide({ kind: 'color' })); }), 'count')!.message).toContain('9 slides');
  });
  it('wants covers of 8 words at most, without the app', () => {
    expect(finding(good((_, c) => { c[0]!.text = words(8); }), 'cover-words')).toBeUndefined();
    const p = good((_, c) => { c.push(makeSlide({ kind: 'color', text: words(9) }), makeSlide({ kind: 'color', text: 'I made it', app: true })); });
    expect(names(p, 'cover-words')).toEqual(['Cover B']);
    expect(names(p, 'cover-app')).toEqual(['Cover C']);
  });
  it('wants 10 words a slide and 50 in all, counting the longest cover once', () => {
    expect(finding(good((s) => { s[0]!.text = words(10); }), 'slide-words')).toBeUndefined();
    expect(names(good((s) => { s[1]!.text = words(11); }), 'slide-words')).toEqual(['Slide 3']);
    const full = (cover: number) => good((s, c) => { s.forEach((x, i) => { x.text = words(i < 5 ? 8 : 4); }); c[0]!.text = words(cover); c.push(makeSlide({ kind: 'color', text: 'short' })); });
    expect(finding(full(6), 'total-words')).toBeUndefined();
    expect(finding(full(7), 'total-words')!.message).toContain('51 words');
  });
  it('sees text that does not fit', () => {
    expect(names(good((s) => { s[2]!.text = 'far too long '.repeat(60); }), 'no-fit')).toEqual(['Slide 4']);
  });
  it('sees text under TikTok’s own text and buttons', () => {
    const move = (band: { top: number; bottom: number; side: number }) => {
      const copy = duplicatePreset(BUILT_IN[3]!, [...BUILT_IN]);
      return withPreset(good((s) => { s[0]!.text = 'long enough to fill the whole width of the text area '.repeat(3); }), { ...copy, body: { ...copy.body, band } });
    };
    expect(finding(move({ top: 0.1, bottom: 0.4, side: 0.08 }), 'safe-zone')).toBeUndefined();
    expect(names(move({ top: 0.75, bottom: 0.98, side: 0.08 }), 'safe-zone')).toContain('Slide 2');
    expect(names(move({ top: 0.45, bottom: 0.7, side: 0.02 }), 'safe-zone')).toEqual(['Slide 2']);
  });
  it('wants the app on slide 5 or later', () => {
    const at = (n: number) => good((s) => { s[n - 2]!.app = true; }, { caption: 'full disclosure: I made this' });
    expect(finding(at(5), 'app-early')).toBeUndefined();
    expect(names(at(4), 'app-early')).toEqual(['Slide 4']);
  });
  it('wants us to say that the app is ours, and reminds of TikTok’s setting', () => {
    const app = (change: Parameters<typeof good>[0] = () => undefined, caption = 'save this') => good((s, c) => { s[4]!.app = true; change(s, c); }, { caption });
    expect(names(app(), 'not-disclosed')).toEqual(['Slide 6']);
    expect(finding(app(undefined, 'This one’s ours, by the way'), 'not-disclosed')).toBeUndefined();
    expect(finding(app((s) => { s[5]!.text = 'FULL DISCLOSURE: mine'; }), 'not-disclosed')).toBeUndefined();
    // On one of two covers, only half of the viewers would read it.
    expect(finding(app((_, c) => { c[0]!.text = 'I made this'; c.push(makeSlide({ text: 'other hook' })); }), 'not-disclosed')).toBeDefined();
    expect(finding(app(undefined, 'I made this'), 'commercial')).toMatchObject({ tone: 'reminder' });
    expect(finding(good(), 'commercial')).toBeUndefined();
  });
  it('asks who made each photo', () => {
    const p = good((s) => { s[1]!.credit = ' '; s[3]!.credit = ''; });
    expect(names(p, 'no-credit')).toEqual(['Slide 3']);
    expect(finding(p, 'no-credit')).toMatchObject({ tone: 'reminder', message: expect.stringContaining('never from Pinterest') as string });
  });
  it('sees a picture that is used twice in one post, also when the file was added twice', () => {
    expect(names(good((s) => { s[1]!.picture = 'p1'; }), 'same-picture')).toEqual(['Slide 2', 'Slide 3']);
    const twice = good();
    twice.assets.p2 = asset('p2', twice.assets.p1!.dataUrl);
    expect(names(twice, 'same-picture')).toEqual(['Slide 2', 'Slide 3']);
    expect(names(good((s) => { s[1]!.picture = 'p0'; }), 'same-picture')).toEqual(['Cover', 'Slide 3']);
    // Two covers are never in the same post.
    expect(finding(good((_, c) => { c.push({ ...c[0]!, id: 'other', text: 'other hook' }); }), 'same-picture')).toBeUndefined();
  });
  it('sees slides that still need a picture or a chat', () => {
    const p = good((s) => { s[0]!.picture = null; s[1]!.kind = 'gift'; s[1]!.picture = 'gone'; s[2]!.kind = 'chat'; });
    expect(names(p, 'no-picture')).toEqual(['Slide 2', 'Slide 3']);
    expect(names(p, 'no-chat')).toEqual(['Slide 4']);
    p.slides[2]!.chat = chat(['hi']);
    expect(finding(p, 'no-chat')).toBeUndefined();
  });
  it('only asks for pictures and credits in the first slideshow people see', () => {
    expect(check(sampleSlideshow()).map((f) => f.id).sort()).toEqual(['commercial', 'no-credit', 'no-picture']);
  });
});

describe('helpers of the check list', () => {
  it('count words like a reader', () => {
    expect(['', '  ', 'one', '1. A playlist', 'yes – no 🎂', 'don’t stop\nnow'].map(wordCount)).toEqual([0, 0, 1, 3, 2, 3]);
  });
  it('recognize the phrases, with any apostrophe, and only as whole words', () => {
    expect(['I MADE it', 'so i built this', 'link to my site!', 'This one\'s ours', 'Made with BirthdayWishBox.', 'we made it'].every(discloses)).toBe(true);
    expect(['Mimi madeleines', 'my sites', 'disclosure', ''].some(discloses)).toBe(false);
  });
  it('name slides and variants', () => {
    expect([0, 1, 25, 26, 27].map(variantLetter)).toEqual(['a', 'b', 'z', 'aa', 'ab']);
    const p = sampleSlideshow();
    expect([slideName(p, { in: 'covers', at: 1 }), slideName(p, { in: 'slides', at: 0 }), slideName({ ...p, covers: [p.covers[0]!] }, { in: 'covers', at: 0 })]).toEqual(['Cover B', 'Slide 2', 'Cover']);
  });
});
