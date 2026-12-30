/**
 * Every measurement of a slideshow slide. Sizes are pixels of the finished picture, which is 1080 wide in both formats.
 * Shares count from the top left of the slide, so one rule serves 9:16 and 4:5.
 *
 * Each value names its source:
 *   [BRIEF]            asked for in the SLIDE-1 brief.
 *   own choice         a matter of taste, nothing to check.
 *   estimate, verify   a best guess of TikTok's screen. Check it with a screenshot of a posted slideshow on a real phone,
 *                      then replace the comment with the name of that screenshot.
 */
import type { SlideKind, SlideSize, TextStyle } from './types';

export interface Size { w: number; h: number }
export interface Rect { x: number; y: number; w: number; h: number }
type Band = TextStyle['band'];

export const SLIDE_PX: Record<SlideSize, Size> = {
  '9:16': { w: 1080, h: 1920 }, // [BRIEF]
  '4:5': { w: 1080, h: 1350 }, // [BRIEF]
};

/** What TikTok draws on top of a post. Text stays out of both areas. */
export const SAFE = {
  caption: { top: 0.8 }, // [BRIEF] the lowest 20 percent: account name, caption, dots and buttons; estimate, verify
  icons: { left: 0.87, top: 0.42 }, // profile picture, like, comment, save and share on the right; estimate, verify
} as const;

export function safeZones(size: Size): { name: string; rect: Rect }[] {
  const captionTop = SAFE.caption.top * size.h;
  const iconsTop = SAFE.icons.top * size.h;
  return [
    { name: 'Caption and buttons', rect: { x: 0, y: captionTop, w: size.w, h: size.h - captionTop } },
    { name: 'Icons', rect: { x: SAFE.icons.left * size.w, y: iconsTop, w: size.w * (1 - SAFE.icons.left), h: captionTop - iconsTop } },
  ];
}

/** Default place of the text on a photo: the upper part [BRIEF], below TikTok's tabs and search (estimate, verify). */
export const UPPER_BAND: Band = { top: 0.1, bottom: 0.4, side: 0.08 };
/** Text on a color slide: the middle [BRIEF], with side margins that clear the icons. */
export const MIDDLE_BAND: Band = { top: 0.2, bottom: 0.74, side: 0.14 };
/** Text above a phone. Lower than TikTok's tabs, short enough to leave room for the phone. own choice */
export const PHONE_BAND: Band = { top: 0.08, bottom: 0.27, side: 0.08 };

/** The phone on chat and gift slides, below the text. */
export const PHONE = {
  gap: 44, // between the text and the phone; own choice
  bottom: 0.88, // the phone ends here, so TikTok's caption covers little more than the message field; estimate, verify
  top: 0.08, // where the phone starts on a slide without text; own choice
  maxWidth: 0.74, // keeps the phone clear of the icons; estimate, verify
} as const;

export const TEXT = {
  sizeStep: 2, // the text gets smaller in steps of this many pixels; own choice
  shadowBlur: 0.28, // share of the text size; own choice
  shadowDrop: 0.05, // same
} as const;

/** The dark shade behind the text of a photo slide. own choice */
export const SCRIM = { strength: 0.5, fade: 0.14 } as const;

/** Where the text of a slide may go. */
export function bandOf(kind: SlideKind, style: TextStyle): Band {
  if (kind === 'photo') return style.band;
  return kind === 'color' ? MIDDLE_BAND : PHONE_BAND;
}
export const bandRect = (band: Band, size: Size): Rect => ({
  x: band.side * size.w, y: band.top * size.h, w: size.w * (1 - band.side * 2), h: size.h * (band.bottom - band.top),
});
