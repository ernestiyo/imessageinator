import type { SlideRef, SlideshowProject } from './types';

/** 0 is "a", 25 is "z", 26 is "aa". Used for the variants of the cover and their folders. */
export function variantLetter(index: number): string {
  let n = index;
  let out = '';
  do { out = String.fromCharCode(97 + (n % 26)) + out; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return out;
}
/** The number viewers would give a slide. The cover is slide 1. */
export const slideNumber = (ref: SlideRef): number => (ref.in === 'covers' ? 1 : ref.at + 2);
export const twoDigits = (n: number): string => String(n).padStart(2, '0');

export function slideName(project: SlideshowProject, ref: SlideRef): string {
  if (ref.in === 'slides') return `Slide ${slideNumber(ref)}`;
  return project.covers.length > 1 ? `Cover ${variantLetter(ref.at).toUpperCase()}` : 'Cover';
}
