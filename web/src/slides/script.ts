import { makeSlide } from './defaults';
import { isBuiltIn, presetOf } from './presets';
import { withPreset } from './preset-library';
import type { Preset, Slide, SlideKind, SlideshowProject, SlideSize } from './types';

/**
 * Plain-text form of a slideshow. Lines that start with --- begin a slide:
 *
 *   size: 9:16
 *   preset: his-birthday
 *   caption: the small stuff hits hardest
 *   tags: #birthdayideas #giftsforhim
 *   --- cover
 *   5 birthday gifts for him that aren't cologne
 *   --- photo
 *   1. A playlist with one song from every month together
 *   credit: Jane Doe, Pexels
 *   --- gift app
 *   5. A gift he opens on his phone at midnight
 *
 * Each cover is one variant of the first slide. "app" marks a slide that shows BirthdayWishBox. A cover may name its kind,
 * as in "--- cover color"; without one it is what the preset uses for covers.
 */
export interface SlideScriptError { line: number; message: string }
export interface SlideDraft { cover: boolean; kind: SlideKind | null; app: boolean; text: string; credit: string }
export interface ParsedSlideScript {
  size: SlideSize | null; preset: Preset | null; caption: string | null; hashtags: string | null;
  drafts: SlideDraft[]; errors: SlideScriptError[];
}

const KINDS: readonly SlideKind[] = ['photo', 'color', 'chat', 'gift'];
const BLOCK = /^-{3,}\s*(.*)$/;
const CREDIT = /^credit\s*:\s*(.*)$/i;
/** An answer copied from Claude may still have the marks of its code block around it. */
const FENCE = /^```\w*$/;
/** Text lines that would be read as something else get a backslash in front. */
const SPECIAL = /^(?:\\|-{3}|credit\s*:|```)/i;

const slugOf = (name: string): string => name.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase();
/** How a script names a preset: ours by their short name, the user's own by their name as long as it is unique. */
export function presetKey(preset: Preset, choices: Preset[]): string {
  if (isBuiltIn(preset.id)) return preset.id;
  const slug = slugOf(preset.name);
  return slug && findPreset(slug, choices) === preset ? slug : preset.id;
}
function findPreset(text: string, choices: Preset[]): Preset | undefined {
  const value = text.trim();
  return choices.find((p) => p.id === value.toLowerCase()) ?? choices.find((p) => p.id === value) ?? choices.find((p) => slugOf(p.name) === slugOf(value));
}

/** "a, #b  c" becomes "#a #b #c". */
export const cleanTags = (text: string): string =>
  text.split(/[\s,]+/).map((t) => t.replace(/^#+/, '')).filter(Boolean).map((t) => `#${t}`).join(' ');

const escapeLine = (text: string) => text.trim().replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n');
const unescapeLine = (text: string) => text.replace(/\\(\\|n)/g, (_, c: string) => (c === 'n' ? '\n' : c));

export function parseSlideScript(source: string, choices: Preset[]): ParsedSlideScript {
  const out: ParsedSlideScript = { size: null, preset: null, caption: null, hashtags: null, drafts: [], errors: [] };
  const lines = source.split(/\r?\n/);
  let block: { draft: SlideDraft; text: string[] } | null = null;
  const finish = () => {
    if (!block) return;
    block.draft.text = block.text.join('\n').replace(/^\n+|\n+$/g, '');
    out.drafts.push(block.draft);
    block = null;
  };

  lines.forEach((raw, index) => {
    const line = index + 1;
    const fail = (message: string) => { out.errors.push({ line, message }); };
    const text = raw.trim();
    if (FENCE.test(text)) return;
    const start = BLOCK.exec(text);
    if (start) {
      finish();
      const words = start[1]!.toLowerCase().split(/\s+/).filter(Boolean);
      const draft: SlideDraft = { cover: false, kind: null, app: false, text: '', credit: '' };
      for (const word of words) {
        const kind = KINDS.find((k) => k === word);
        if (word === 'cover') draft.cover = true;
        else if (word === 'app') draft.app = true;
        else if (kind && !draft.kind) draft.kind = kind;
        else { fail(`"${word}" is not known here. Write --- cover, photo, color, chat or gift, and "app" after it if the slide shows BirthdayWishBox.`); break; }
      }
      if (!draft.cover && !draft.kind && !out.errors.some((e) => e.line === line)) fail('Say what the slide is: --- cover, --- photo, --- color, --- chat or --- gift.');
      block = { draft, text: [] };
      return;
    }
    if (block) {
      const credit = CREDIT.exec(text);
      if (credit) block.draft.credit = credit[1]!.trim();
      else block.text.push(text.startsWith('\\') ? text.slice(1) : text);
      return;
    }
    if (!text) return;
    const setting = /^([a-z]+)\s*:\s*(.*)$/i.exec(text);
    const value = setting?.[2]?.trim() ?? '';
    switch (setting?.[1]?.toLowerCase()) {
      case 'size':
        if (value === '9:16' || value === '4:5') out.size = value;
        else fail('The size is 9:16 or 4:5.');
        break;
      case 'preset': {
        const preset = value ? findPreset(value, choices) : undefined;
        if (preset) out.preset = preset;
        else fail(`There is no preset "${value}". You can use ${choices.map((p) => presetKey(p, choices)).join(', ')}.`);
        break;
      }
      case 'caption': out.caption = unescapeLine(value); break;
      case 'tags': out.hashtags = cleanTags(value); break;
      default: fail('Start with size, preset, caption or tags, or begin a slide with a line such as "--- photo".');
    }
  });
  finish();
  if (source.trim() && !out.drafts.some((d) => d.cover) && !out.errors.length) out.errors.push({ line: lines.length, message: 'Add at least one cover: a line "--- cover" with the hook below it.' });
  return out;
}

/** Takes slides out of the old slideshow one after the other, separately for each kind. */
function taker(slides: Slide[]): (kind: SlideKind) => Slide | undefined {
  const left = [...slides];
  return (kind) => {
    const at = left.findIndex((s) => s.kind === kind);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  };
}

/**
 * Replaces the slides. What text cannot carry stays, matched in order: the first photo block keeps the first photo with
 * its pan, zoom and credit, the first chat block the first chat, and so on. A setting the script leaves out does not change.
 */
export function applySlideScript(project: SlideshowProject, script: ParsedSlideScript): SlideshowProject {
  const base = script.preset ? withPreset(project, script.preset) : project;
  const { coverKind } = presetOf(base);
  const old = { cover: taker(project.covers), body: taker(project.slides) };
  const make = (d: SlideDraft): Slide => {
    const kind = d.kind ?? coverKind;
    const kept = (d.cover ? old.cover : old.body)(kind);
    return { ...(kept ?? makeSlide({ kind })), text: d.text, app: d.app, credit: d.credit || (kept?.credit ?? '') };
  };
  return {
    ...base,
    size: script.size ?? base.size, caption: script.caption ?? base.caption, hashtags: script.hashtags ?? base.hashtags,
    covers: script.drafts.filter((d) => d.cover).map(make), slides: script.drafts.filter((d) => !d.cover).map(make),
  };
}

export function toSlideScript(project: SlideshowProject, choices: Preset[]): string {
  const preset = presetOf(project);
  const lines = [`size: ${project.size}`, `preset: ${presetKey(choices.find((p) => p.id === preset.id) ?? preset, choices)}`];
  if (project.caption.trim()) lines.push(`caption: ${escapeLine(project.caption)}`);
  if (cleanTags(project.hashtags)) lines.push(`tags: ${cleanTags(project.hashtags)}`);
  const write = (slide: Slide, cover: boolean) => {
    const kind = cover && slide.kind === preset.coverKind ? '' : slide.kind;
    lines.push(['---', cover ? 'cover' : '', kind, slide.app ? 'app' : ''].filter(Boolean).join(' '));
    const text = slide.text.split(/\r?\n/).map((l) => l.trim()).join('\n').replace(/^\n+|\n+$/g, '');
    if (text) lines.push(...text.split('\n').map((l) => (SPECIAL.test(l) ? `\\${l}` : l)));
    if (slide.credit.trim()) lines.push(`credit: ${slide.credit.trim().replace(/\s+/g, ' ')}`);
  };
  project.covers.forEach((s) => write(s, true));
  project.slides.forEach((s) => write(s, false));
  return lines.join('\n');
}
