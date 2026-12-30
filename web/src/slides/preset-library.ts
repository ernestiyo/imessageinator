import { uid } from '../model/defaults';
import { normalizePreset } from './defaults';
import { BUILT_IN, isBuiltIn } from './presets';
import type { Preset, SlideshowProject } from './types';

const KEY = 'wishbox-studio.presets';

/** The user's own presets in this browser. */
export function savedPresets(): Preset[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.map((p) => normalizePreset(p as Partial<Preset>)).filter((p) => !isBuiltIn(p.id)) : [];
  } catch { return []; }
}
const write = (presets: Preset[]) => localStorage.setItem(KEY, JSON.stringify(presets));

/** Adds presets, or updates the ones that are already saved. */
export function rememberPresets(presets: Preset[]): void {
  const own = presets.filter((p) => !isBuiltIn(p.id));
  if (!own.length) return;
  const saved = savedPresets();
  write([...saved.map((p) => own.find((x) => x.id === p.id) ?? p), ...own.filter((p) => !saved.some((x) => x.id === p.id))]);
}
export const forgetPreset = (id: string): void => { try { write(savedPresets().filter((p) => p.id !== id)); } catch { /* It is gone from the slideshow, which is what was asked. */ } };

/** Everything to choose from: ours, those of this slideshow, then the others in this browser. */
export function presetChoices(project: Pick<SlideshowProject, 'presets'>, saved: Preset[]): Preset[] {
  return [...BUILT_IN, ...project.presets, ...saved.filter((p) => !project.presets.some((x) => x.id === p.id))];
}

/** Uses a preset. One of the user's own is copied into the project, so the project file works elsewhere. */
export function withPreset(project: SlideshowProject, preset: Preset): SlideshowProject {
  const own = isBuiltIn(preset.id) || project.presets.some((p) => p.id === preset.id);
  return { ...project, presetId: preset.id, presets: own ? project.presets : [...project.presets, preset] };
}
export function duplicatePreset(preset: Preset, taken: Preset[]): Preset {
  const base = `${preset.name.replace(/ copy( \d+)?$/, '')} copy`;
  let name = base;
  for (let n = 2; taken.some((p) => p.name === name); n++) name = `${base} ${n}`;
  return { ...structuredClone(preset), id: uid('preset'), name };
}
