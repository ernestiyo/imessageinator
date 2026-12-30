import type { Preset, SlideshowProject, TextStyle } from './types';
import { UPPER_BAND } from './slide-metrics';

const text = (patch: Partial<TextStyle> = {}): TextStyle => ({
  font: 'tiktok-sans', weight: 700, color: '#FFFFFF', caps: false, align: 'center',
  outline: { width: 9, color: '#000000' }, shadow: 0, band: { ...UPPER_BAND }, maxSize: 92, minSize: 48, lineHeight: 1.16, ...patch,
});

/** TikTok Sans, white, outline, no extras. */
export const PLAIN: Preset = {
  id: 'plain', name: 'Plain',
  cover: text({ maxSize: 112, minSize: 56 }), body: text(),
  palette: ['#1B1536', '#2F2A4A', '#3A3A3C'], coverKind: 'photo', tint: { color: '#000000', amount: 0 }, scrim: false,
};

export const BUILT_IN: readonly Preset[] = [PLAIN];
export const isBuiltIn = (id: string): boolean => BUILT_IN.some((p) => p.id === id);

/** The preset a slideshow uses. An unknown one, for example from a file edited by hand, becomes Plain. */
export const presetOf = (project: Pick<SlideshowProject, 'presetId' | 'presets'>): Preset =>
  BUILT_IN.find((p) => p.id === project.presetId) ?? project.presets.find((p) => p.id === project.presetId) ?? PLAIN;
