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

/**
 * Fonts for the text on slideshow slides, all SIL OFL 1.1. They are a list of their own and never change the iPhone slots
 * above. Files, versions and licences are listed in `web/public/fonts/README.md`. A file is only downloaded when a preset
 * in use needs it. Never add a font here without an open licence (such as Proxima Nova or Canva Sans).
 */
export type SlideFontId =
  | 'tiktok-sans' | 'montserrat' | 'poppins' | 'inter' | 'dm-sans' | 'anton' | 'bebas-neue' | 'league-spartan'
  | 'playfair-display' | 'dm-serif-display' | 'caveat';

export interface SlideFont {
  id: SlideFontId;
  name: string;
  /** Its name inside the app. The prefix keeps it apart from an installed font of the same name, which a chat might use. */
  family: string;
  /** `weight` is one value, or a range for a variable font. */
  files: { url: string; weight: string }[];
  /** Weights to choose from. Any other weight would be faked by the browser. */
  weights: number[];
}

const slideFont = (id: SlideFontId, name: string, weights: number[], files: [file: string, weight: string][]): SlideFont => ({
  id, name, family: `Wishbox ${name}`, weights, files: files.map(([file, weight]) => ({ url: `fonts/slides/${file}.woff2`, weight })),
});

export const SLIDE_FONTS: readonly SlideFont[] = [
  slideFont('tiktok-sans', 'TikTok Sans', [400, 500, 600, 700, 800, 900], [['tiktok-sans-latin-wght-normal', '300 900']]),
  slideFont('montserrat', 'Montserrat', [400, 500, 600, 700, 800, 900], [['montserrat-latin-wght-normal', '100 900']]),
  slideFont('poppins', 'Poppins', [600, 700, 800], [['poppins-latin-600-normal', '600'], ['poppins-latin-700-normal', '700'], ['poppins-latin-800-normal', '800']]),
  slideFont('inter', 'Inter', [400, 500, 600, 700, 800, 900], [['inter-latin-wght-normal', '100 900']]),
  slideFont('dm-sans', 'DM Sans', [400, 500, 600, 700, 800, 900], [['dm-sans-latin-wght-normal', '100 1000']]),
  slideFont('anton', 'Anton', [400], [['anton-latin-400-normal', '400']]),
  slideFont('bebas-neue', 'Bebas Neue', [400], [['bebas-neue-latin-400-normal', '400']]),
  slideFont('league-spartan', 'League Spartan', [400, 500, 600, 700, 800, 900], [['league-spartan-latin-wght-normal', '100 900']]),
  slideFont('playfair-display', 'Playfair Display', [400, 500, 600, 700, 800, 900], [['playfair-display-latin-wght-normal', '400 900']]),
  slideFont('dm-serif-display', 'DM Serif Display', [400], [['dm-serif-display-latin-400-normal', '400']]),
  slideFont('caveat', 'Caveat', [400, 500, 600, 700], [['caveat-latin-wght-normal', '400 700']]),
];

export const slideFontOf = (id: string): SlideFont => SLIDE_FONTS.find((f) => f.id === id) ?? SLIDE_FONTS[0]!;
/** The closest weight the font really has. */
export const nearestWeight = (font: SlideFont, weight: number): number =>
  font.weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best));

/** Emoji on slides come from the device: Apple's on a Mac or iPhone, Segoe UI Emoji on Windows. */
export const SLIDE_EMOJI: string[] = [...FONT_SLOTS.emoji.sources, ...FONT_SLOTS.emoji.fallback].map((s) => s.family);
