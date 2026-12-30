import type { SlideFontId } from '../fonts.config';
import { UPPER_BAND } from './slide-metrics';
import type { Preset, SlideshowProject, TextStyle } from './types';

const text = (patch: Partial<TextStyle> = {}): TextStyle => ({
  font: 'tiktok-sans', weight: 700, color: '#FFFFFF', caps: false, align: 'center',
  outline: { width: 9, color: '#000000' }, shadow: 0, band: { ...UPPER_BAND }, maxSize: 92, minSize: 48, lineHeight: 1.16, ...patch,
});

/** TikTok Sans, white, outline, no extras. */
export const PLAIN: Preset = {
  id: 'plain', name: 'Plain',
  cover: text({ maxSize: 112, minSize: 56 }), body: text(),
  palette: ['#1B1536', '#3A3A3C', '#2A4858'], coverKind: 'photo', tint: { color: '#000000', amount: 0 }, scrim: false,
};

const thin = { width: 4.5, color: '#1C0F14' };
export const BUILT_IN: readonly Preset[] = [
  {
    // Candlelight on a dark evening: warm shade over the photos, a soft shadow instead of a hard outline.
    id: 'his-birthday', name: 'His birthday ideas',
    cover: text({ font: 'playfair-display', weight: 800, outline: thin, shadow: 0.6, maxSize: 128, minSize: 62, lineHeight: 1.12 }),
    body: text({ outline: thin, shadow: 0.55, maxSize: 90 }),
    palette: ['#2B1626', '#4A2230', '#5C3324', '#1F2740'], coverKind: 'photo', tint: { color: '#8A4B22', amount: 0.32 }, scrim: true,
  },
  {
    id: 'bestie', name: 'Bestie',
    cover: text({ font: 'anton', weight: 400, color: '#FFE83B', caps: true, outline: { width: 7, color: '#1B1536' }, maxSize: 172, minSize: 72, lineHeight: 1.14 }),
    body: text({ weight: 800, outline: { width: 10, color: '#1B1536' }, maxSize: 98 }),
    palette: ['#FF3D8B', '#7A3CFF', '#FF7A1A', '#00A3A3', '#2F6BFF'], coverKind: 'photo', tint: { color: '#FFFFFF', amount: 0 }, scrim: false,
  },
  {
    // Our own six colors. White text has a contrast of at least 4.5 on each, and neighbors differ clearly.
    id: 'questions', name: 'Questions',
    cover: text({ weight: 900, outline: { width: 0, color: '#000000' }, maxSize: 132, minSize: 64, lineHeight: 1.12 }),
    body: text({ weight: 800, outline: { width: 0, color: '#000000' }, maxSize: 112, minSize: 52 }),
    palette: ['#D81E4A', '#0A66D0', '#B84A00', '#A3228F', '#0B7A53', '#6A35D9'], coverKind: 'color', tint: { color: '#000000', amount: 0.15 }, scrim: true,
  },
  PLAIN,
];
export const isBuiltIn = (id: string): boolean => BUILT_IN.some((p) => p.id === id);

/** The preset a slideshow uses. An unknown one, for example from a file edited by hand, becomes Plain. */
export const presetOf = (project: Pick<SlideshowProject, 'presetId' | 'presets'>): Preset =>
  BUILT_IN.find((p) => p.id === project.presetId) ?? project.presets.find((p) => p.id === project.presetId) ?? PLAIN;

/** Fonts needed to draw this slideshow. */
export function fontsOf(project: SlideshowProject): SlideFontId[] {
  const { cover, body } = presetOf(project);
  return [...new Set([cover.font, body.font])];
}
