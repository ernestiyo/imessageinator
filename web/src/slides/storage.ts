import { AssetShelf, withoutData } from '../model/shelf';
import { projectFromFile } from '../model/storage';
import type { Asset, Project } from '../model/types';
import { normalizeSlideshow, picturesOf, pruneSlideshow } from './defaults';
import { rememberPresets } from './preset-library';
import type { Slide, SlideshowProject } from './types';

const KEY = 'wishbox-studio.slideshow';
const shelf = new AssetShelf('slideAssets');

type Fill = (assets: Record<string, Asset>) => Record<string, Asset>;
/** Applies a change to every set of pictures in a slideshow: its own, and those of the copied chats. */
function mapPictures(project: SlideshowProject, change: Fill): SlideshowProject {
  const inSlide = (s: Slide): Slide => (s.chat ? { ...s, chat: { ...s.chat, assets: change(s.chat.assets) } } : s);
  return { ...project, covers: project.covers.map(inSlide), slides: project.slides.map(inSlide), assets: change(project.assets) };
}

async function save(project: SlideshowProject): Promise<void> {
  const clean = pruneSlideshow(project);
  const pictures = picturesOf(clean);
  await shelf.put(Object.values(pictures));
  localStorage.setItem(KEY, JSON.stringify(mapPictures(clean, withoutData)));
  rememberPresets(clean.presets);
  await shelf.keepOnly(new Set(Object.keys(pictures)));
}

let queue: Promise<void> = Promise.resolve();
/** Like the chat's autosave, with its own key and its own store. Saves wait for each other, so an older one never lands last. */
export function autosaveSlideshow(project: SlideshowProject): Promise<void> {
  queue = queue.catch(() => undefined).then(() => save(project));
  return queue;
}

export async function loadSlideshow(): Promise<SlideshowProject | null> {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const project = normalizeSlideshow(JSON.parse(raw));
    return mapPictures(project, (await shelf.load()).fill);
  } catch {
    return null;
  }
}

/** A single JSON file with the pictures inside. */
export const slideshowToFile = (project: SlideshowProject): Blob =>
  new Blob([JSON.stringify(pruneSlideshow(project), null, 1)], { type: 'application/json' });

export type Opened = { tool: 'chat'; project: Project } | { tool: 'slideshow'; project: SlideshowProject };

/** Opens a project file of either tool. */
export async function openStudioFile(file: Blob): Promise<Opened> {
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('This file is not valid JSON.'); }
  const app = (data as { app?: unknown } | null)?.app;
  if (app === 'wishbox-slideshow') return { tool: 'slideshow', project: normalizeSlideshow(data) };
  if (app === 'imessageinator') return { tool: 'chat', project: await projectFromFile(file) };
  throw new Error('This file is not a Wishbox Studio project.');
}
