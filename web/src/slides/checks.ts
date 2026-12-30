import { allSlides } from './defaults';
import { slideNumber } from './names';
import { discloses, RULES, wordCount } from './rules';
import { safeZones, SLIDE_PX, type Rect } from './slide-metrics';
import type { SlideText } from './text-fit';
import type { Slide, SlideRef, SlideshowProject } from './types';

export type CheckId =
  | 'count' | 'cover-words' | 'cover-app' | 'slide-words' | 'total-words' | 'no-fit' | 'safe-zone' | 'app-early' | 'not-disclosed'
  | 'commercial' | 'no-credit' | 'same-picture' | 'no-picture' | 'no-chat';

/** Something to look at. Never a reason to stop an export. */
export interface Finding {
  id: CheckId;
  tone: 'warning' | 'reminder';
  message: string;
  /** The slides it is about. Empty when it is about the whole slideshow. */
  slides: SlideRef[];
}

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const max = (list: number[]) => Math.max(0, ...list);

/** Compares a slideshow with the playbook. `layout` tells where the text of a slide really lands. */
export function checkSlideshow(project: SlideshowProject, layout: (ref: SlideRef) => SlideText): Finding[] {
  const found: Finding[] = [];
  const warn = (id: CheckId, message: string, slides: SlideRef[] = []) => found.push({ id, tone: 'warning', message, slides });
  const remind = (id: CheckId, message: string, slides: SlideRef[] = []) => found.push({ id, tone: 'reminder', message, slides });
  const covers = project.covers.map((slide, at) => ({ slide, ref: { in: 'covers', at } as SlideRef }));
  const body = project.slides.map((slide, at) => ({ slide, ref: { in: 'slides', at } as SlideRef }));
  const all = [...covers, ...body];
  const which = (list: typeof all, test: (slide: Slide, ref: SlideRef) => boolean) => list.filter((x) => test(x.slide, x.ref)).map((x) => x.ref);
  const words = (x: { slide: Slide }) => wordCount(x.slide.text);

  const count = body.length + 1;
  if (count < RULES.minSlides || count > RULES.maxSlides) warn('count', `There ${count === 1 ? 'is 1 slide' : `are ${count} slides`}, cover included. Aim for ${RULES.minSlides} to ${RULES.maxSlides}.`);

  const longCovers = which(covers, (s) => wordCount(s.text) > RULES.coverWords);
  if (longCovers.length) warn('cover-words', `A cover should have ${RULES.coverWords} words at most.`, longCovers);
  const appCovers = which(covers, (s) => s.app);
  if (appCovers.length) warn('cover-app', 'A cover should not show BirthdayWishBox.', appCovers);
  const longSlides = which(body, (s) => wordCount(s.text) > RULES.slideWords);
  if (longSlides.length) warn('slide-words', `A slide should have ${RULES.slideWords} words at most.`, longSlides);
  // A viewer sees one cover, so the longest one counts.
  const total = max(covers.map(words)) + body.reduce((n, x) => n + words(x), 0);
  if (total > RULES.totalWords) warn('total-words', `All slides together have ${total} words. Aim for ${RULES.totalWords} at most.`);

  const placed = all.map((x) => ({ ...x, text: layout(x.ref) }));
  const cut = placed.filter((x) => !x.text.fits).map((x) => x.ref);
  if (cut.length) warn('no-fit', 'The text does not fit, even at the smallest size. Shorten it.', cut);
  const zones = safeZones(SLIDE_PX[project.size]);
  const covered = placed.filter(({ text }) => text.box && zones.some((z) => overlap(z.rect, text.box!))).map((x) => x.ref);
  if (covered.length) warn('safe-zone', 'The text reaches into the area where TikTok shows its caption, buttons and icons. Move the text area in Style.', covered);

  const app = which(body, (s) => s.app);
  const early = app.filter((ref) => slideNumber(ref) < RULES.appFrom);
  if (early.length) warn('app-early', `BirthdayWishBox should not show before slide ${RULES.appFrom}.`, early);
  if (app.length || appCovers.length) {
    // Said on one cover only, it would be missing from the posts with the other covers.
    const said = discloses(project.caption) || body.some((x) => discloses(x.slide.text)) || covers.every((x) => discloses(x.slide.text));
    if (!said) warn('not-disclosed', 'Nothing says that BirthdayWishBox is ours. Add words such as “I made”, “my site” or “this one’s ours” to a slide or the caption.', [...appCovers, ...app]);
    remind('commercial', 'When you post this, turn on TikTok’s setting for disclosing commercial content.');
  }

  const empty = which(all, (s) => (s.kind === 'photo' || s.kind === 'gift') && !(s.picture && project.assets[s.picture]));
  if (empty.length) warn('no-picture', 'There is no picture yet.', empty);
  const silent = which(all, (s) => s.kind === 'chat' && !s.chat);
  if (silent.length) warn('no-chat', 'There is no chat yet.', silent);
  for (const slides of repeated(project)) warn('same-picture', 'The same picture is used more than once.', slides);
  const uncredited = which(all, (s) => s.kind === 'photo' && !s.credit.trim());
  if (uncredited.length) remind('no-credit', 'Add who made the photo. Photos come from Pexels, Unsplash or our own, never from Pinterest.', uncredited);
  return found;
}

/** Slides that share a picture within one post. Two covers may share one, because no viewer sees both. */
function repeated(project: SlideshowProject): SlideRef[][] {
  const groups = new Map<string, SlideRef[]>();
  allSlides(project).forEach((slide, i) => {
    const asset = (slide.kind === 'photo' || slide.kind === 'gift') && slide.picture ? project.assets[slide.picture] : undefined;
    if (!asset) return;
    const ref: SlideRef = i < project.covers.length ? { in: 'covers', at: i } : { in: 'slides', at: i - project.covers.length };
    // The same file added twice counts too.
    const key = asset.dataUrl || asset.id;
    groups.set(key, [...(groups.get(key) ?? []), ref]);
  });
  return [...groups.values()].filter((refs) => refs.length > 1 && refs.some((r) => r.in === 'slides'));
}
