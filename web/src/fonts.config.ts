import type { TrackingMode } from './engine/ios-metrics';

/**
 * The only place that names fonts. The renderer, the font check and the Fonts settings all read it.
 *
 * Each slot tries, in this order:
 *   1. a file the user loaded on this device (Phone settings, Fonts),
 *   2. `sources`, from first to last,
 *   3. `fallback`, which makes the font check show a warning.
 *
 * To use a font file, put it in `web/public/fonts/` and add a source like
 *   { type: 'file', url: 'fonts/MyFont-Regular.woff2', family: 'MyFont', weight: '400', style: 'normal' }
 * The README has a worked example. Never add Apple's fonts to this repository.
 */
export type SlotId = 'text' | 'display' | 'emoji';

export interface SystemSource {
  type: 'system';
  family: string;
  /** Only try this name on Apple devices, where it means San Francisco. */
  appleOnly?: boolean;
  tracking?: TrackingMode;
}
export interface FileSource {
  type: 'file';
  /** Relative to the site root, without a leading slash. */
  url: string;
  family: string;
  /** '400', or a range such as '100 900' for a variable font. */
  weight: string;
  style: 'normal' | 'italic';
  tracking?: TrackingMode;
}
export type FontSource = SystemSource | FileSource;

export interface SlotConfig {
  name: string;
  /** What an iPhone uses here, for messages in the app. */
  expected: string;
  sources: FontSource[];
  fallback: FontSource[];
}

export const FONT_SLOTS: Record<SlotId, SlotConfig> = {
  text: {
    name: 'Text',
    expected: 'SF Pro Text',
    sources: [
      { type: 'system', family: 'SF Pro Text', tracking: 'hig' },
      { type: 'system', family: '-apple-system', appleOnly: true, tracking: 'hig' },
      { type: 'system', family: 'system-ui', appleOnly: true, tracking: 'hig' },
    ],
    fallback: [
      { type: 'system', family: 'SF Pro Display', tracking: 'display' },
      { type: 'system', family: 'Inter' },
      { type: 'system', family: 'Helvetica Neue' },
      { type: 'system', family: 'Segoe UI' },
      { type: 'system', family: 'Roboto' },
      { type: 'system', family: 'sans-serif' },
    ],
  },
  display: {
    name: 'Display',
    expected: 'SF Pro Display',
    sources: [
      { type: 'system', family: 'SF Pro Display', tracking: 'display' },
      { type: 'system', family: '-apple-system', appleOnly: true, tracking: 'hig' },
      { type: 'system', family: 'system-ui', appleOnly: true, tracking: 'hig' },
    ],
    fallback: [
      { type: 'system', family: 'SF Pro Text', tracking: 'hig' },
      { type: 'system', family: 'Inter' },
      { type: 'system', family: 'Helvetica Neue' },
      { type: 'system', family: 'Segoe UI' },
      { type: 'system', family: 'Roboto' },
      { type: 'system', family: 'sans-serif' },
    ],
  },
  emoji: {
    name: 'Emoji',
    expected: 'Apple Color Emoji',
    sources: [{ type: 'system', family: 'Apple Color Emoji' }],
    fallback: [
      { type: 'system', family: 'Segoe UI Emoji' },
      { type: 'system', family: 'Noto Color Emoji' },
      { type: 'system', family: 'sans-serif' },
    ],
  },
};

export const SLOT_IDS: SlotId[] = ['text', 'display', 'emoji'];

/* ------------------------------------------------------------ slideshows */

/** Fonts for the text on slideshow slides. They never change the iPhone slots above. */
export type SlideFontId =
  | 'tiktok-sans' | 'montserrat' | 'poppins' | 'inter' | 'dm-sans' | 'anton' | 'bebas-neue' | 'league-spartan'
  | 'playfair-display' | 'dm-serif-display' | 'caveat';
