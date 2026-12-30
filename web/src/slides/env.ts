import { ImageStore } from '../engine/images';
import { createEnv, type Loaded, type RenderEnv } from '../engine/render';
import type { Shaper } from '../engine/text';
import type { SlideFontId } from '../fonts.config';
import type { Project } from '../model/types';
import { allSlides } from './defaults';
import type { SlideShaper } from './text-fit';
import type { SlideshowProject } from './types';

/** What the renderer needs besides the project: decoded pictures and ways to measure text. */
export interface SlideEnv {
  /** By asset id. */
  images: Map<string, Loaded>;
  text(font: SlideFontId): SlideShaper;
  /** For drawing a copied chat with the chat's own renderer. */
  chat(project: Project): RenderEnv;
}

/** Keeps the decoded pictures of a slideshow, and of each chat copied into it, in step with the project. */
export class SlideImages {
  private readonly own = new ImageStore();
  private readonly chats = new Map<Project, ImageStore>();
  get images(): Map<string, Loaded> { return this.own.images; }

  private pending: Promise<unknown> = Promise.resolve();

  /** Loads what is missing. Returns true when something changed. */
  sync(project: SlideshowProject): Promise<boolean> {
    const work = this.load(project);
    this.pending = Promise.allSettled([this.pending, work]);
    return work;
  }
  /** Waits for every load that has started, also those of earlier edits. */
  async settled(): Promise<void> { await this.pending; }

  private async load(project: SlideshowProject): Promise<boolean> {
    const chats = new Set(allSlides(project).flatMap((s) => (s.chat ? [s.chat] : [])));
    for (const chat of this.chats.keys()) if (!chats.has(chat)) this.chats.delete(chat);
    const changed = await Promise.all([this.own.sync({ assets: project.assets, messages: [] }), ...[...chats].map((chat) => this.of(chat).sync(chat))]);
    return changed.includes(true);
  }
  of(chat: Project): ImageStore {
    let store = this.chats.get(chat);
    if (!store) { store = new ImageStore(); this.chats.set(chat, store); }
    return store;
  }
}

export function createSlideEnv(images: SlideImages, chatShaper: Shaper, shaperOf: (font: SlideFontId) => SlideShaper): SlideEnv {
  const texts = new Map<SlideFontId, SlideShaper>();
  const chats = new WeakMap<Project, RenderEnv>();
  return {
    images: images.images,
    text(font) {
      let shaper = texts.get(font);
      if (!shaper) { shaper = shaperOf(font); texts.set(font, shaper); }
      return shaper;
    },
    chat(project) {
      let env = chats.get(project);
      if (!env) { env = createEnv(chatShaper, images.of(project).images); chats.set(project, env); }
      return env;
    },
  };
}
