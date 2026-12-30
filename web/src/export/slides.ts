import { strToU8, zipSync, type Zippable } from 'fflate';
import { createSurface } from '../engine/render/primitives';
import type { SlideFontManager } from '../fonts/slide-fonts';
import { allSlides, findSlide } from '../slides/defaults';
import type { SlideEnv, SlideImages } from '../slides/env';
import { slideName, slideNumber, twoDigits, variantLetter } from '../slides/names';
import { fontsOf } from '../slides/presets';
import { renderSlide } from '../slides/render';
import { cleanTags } from '../slides/script';
import { SLIDE_PX } from '../slides/slide-metrics';
import type { SlideRef, SlideshowProject } from '../slides/types';
import { Cancelled } from './encode';
import { slideshowFileName } from './name';

/** What an export needs of the preview. `env` is read after the fonts have arrived, because they change it. */
export interface SlideSource { readonly env: SlideEnv; readonly images: SlideImages; readonly fonts: SlideFontManager }
export interface SlidesResult { blob: Blob; name: string }

/** The caption as it is posted: text, an empty line, hashtags. */
export const captionText = (project: SlideshowProject): string => [project.caption.trim(), cleanTags(project.hashtags)].filter(Boolean).join('\n\n');

/** caption.txt. When BirthdayWishBox shows, a reminder follows, clearly apart from what is posted. */
export function captionFile(project: SlideshowProject): string {
  const text = captionText(project);
  if (!allSlides(project).some((s) => s.app)) return `${text}\n`;
  return `${text}\n\n\n----- Not part of the caption -----\nThis post shows BirthdayWishBox, which is ours. Before you post it:\n- Turn on TikTok's setting for disclosing commercial content.\n- Check that a slide or the caption says it is ours.\n`;
}

const folderOf = (cover: number) => `hook-${variantLetter(cover)}`;

/** Every picture of the ZIP: one folder per cover, each with that cover and the whole body. */
export function planFiles(project: SlideshowProject): { path: string; ref: SlideRef }[] {
  const { format } = project.output;
  return project.covers.flatMap((_, cover) => [
    { in: 'covers', at: cover } as SlideRef, ...project.slides.map((_s, at): SlideRef => ({ in: 'slides', at })),
  ].map((ref) => ({ path: `${folderOf(cover)}/${twoDigits(slideNumber(ref))}.${format}`, ref })));
}

/** Waits for the fonts and pictures of these slides, and refuses when one of them is missing. */
async function prepare(project: SlideshowProject, refs: SlideRef[], source: SlideSource): Promise<SlideEnv> {
  await source.fonts.ready(fontsOf(project));
  await source.images.sync(project);
  await source.images.settled();
  for (const ref of refs) {
    const slide = project[ref.in][ref.at]!;
    const added = (slide.kind === 'photo' || slide.kind === 'gift') && slide.picture && project.assets[slide.picture];
    if (added && !source.images.images.has(slide.picture!)) throw new Error(`The picture on ${slideName(project, ref).toLowerCase()} could not be opened. Replace it and try again.`);
    if (slide.chat) source.env.chat(slide.chat);
  }
  // Its own list of pictures, so editing during the export cannot change the result.
  return { ...source.env, images: new Map(source.env.images) };
}

async function toImage(project: SlideshowProject, ref: SlideRef, env: SlideEnv): Promise<Blob> {
  const size = SLIDE_PX[project.size];
  const { canvas, ctx } = createSurface(size.w, size.h);
  renderSlide(ctx, project, ref, env);
  const { format, quality } = project.output;
  return new Promise((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be created.'))), format === 'png' ? 'image/png' : 'image/jpeg', quality);
  });
}

/** One slide as a picture, at full size. */
export async function exportSlide(project: SlideshowProject, id: string, source: SlideSource): Promise<SlidesResult> {
  const ref = findSlide(project, id);
  if (!ref) throw new Error('This slide is gone.');
  const blob = await toImage(project, ref, await prepare(project, [ref], source));
  const part = ref.in === 'covers' ? folderOf(ref.at) : twoDigits(slideNumber(ref));
  return { blob, name: slideshowFileName(project, project.output.format, part) };
}

/** The whole slideshow as a ZIP, ready to upload to TikTok or Postiz. */
export async function exportSlides(project: SlideshowProject, source: SlideSource, signal: AbortSignal, onProgress: (share: number) => void): Promise<SlidesResult> {
  const files = planFiles(project);
  const env = await prepare(project, files.map((f) => f.ref), source);
  const done = new Map<string, Uint8Array>();
  const total = project.covers.length + project.slides.length;
  const zip: Zippable = {};
  for (const { path, ref } of files) {
    if (signal.aborted) throw new Cancelled();
    // The body is the same in every folder, so each slide is drawn once.
    const key = `${ref.in}:${ref.at}`;
    let bytes = done.get(key);
    if (!bytes) {
      bytes = new Uint8Array(await (await toImage(project, ref, env)).arrayBuffer());
      done.set(key, bytes);
      onProgress(done.size / total);
    }
    // Pictures are compressed already. Storing them as they are is faster and hardly larger.
    zip[path] = [bytes, { level: 0 }];
  }
  const caption = strToU8(captionFile(project));
  project.covers.forEach((_, cover) => { zip[`${folderOf(cover)}/caption.txt`] = caption; });
  if (signal.aborted) throw new Cancelled();
  return { blob: new Blob([zipSync(zip)], { type: 'application/zip' }), name: slideshowFileName(project, 'zip') };
}
