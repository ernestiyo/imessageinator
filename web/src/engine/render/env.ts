import type { Project } from '../../model/types';
import { layoutChat, measureMessages, type ChatLayout, type Measured } from '../layout';
import { palette, type Palette } from '../ios-metrics';
import type { AnyCtx, Shaper } from '../text';
import { compileTimeline, type Timeline } from '../timeline';
import type { Picture } from './primitives';

/** A decoded image with the average brightness of its middle, used to pick text colours on photos. */
export interface Loaded { image: Picture; luma: number }

/** Computed once per project. Plain data except for the layout cache, so it can be sent to a worker. */
export interface Scene { timeline: Timeline; measured: Measured[]; layouts: Map<number, ChatLayout> }

export interface RenderEnv {
  shaper: Shaper;
  /** By asset id, and `qr:<message id>` for generated QR codes. */
  images: Map<string, Loaded>;
  scenes: WeakMap<Project, Scene>;
}

export const createEnv = (shaper: Shaper, images: Map<string, Loaded> = new Map()): RenderEnv => ({
  shaper, images, scenes: new WeakMap(),
});

export function sceneFor(project: Project, env: RenderEnv): Scene {
  let scene = env.scenes.get(project);
  if (!scene) {
    const measured = measureMessages(project, env.shaper);
    scene = { measured, timeline: compileTimeline(project, { shaper: env.shaper, measured }), layouts: new Map() };
    env.scenes.set(project, scene);
  }
  return scene;
}

export function layoutOfStep(project: Project, scene: Scene, index: number): ChatLayout {
  let layout = scene.layouts.get(index);
  if (!layout) {
    layout = layoutChat(project, scene.measured, scene.timeline.steps[index]!);
    if (scene.layouts.size > 24) scene.layouts.clear();
    scene.layouts.set(index, layout);
  }
  return layout;
}

/** Shared drawing context for one frame. */
export interface Draw {
  ctx: AnyCtx;
  project: Project;
  env: RenderEnv;
  scene: Scene;
  /** Base time in seconds. */
  t: number;
  pal: Palette;
  background: Loaded | null;
  /** Text and icons on top of the page or the background photo. */
  ink: string;
  darkChrome: boolean;
}

export function createDraw(ctx: AnyCtx, project: Project, env: RenderEnv, t: number): Draw {
  const background = project.phone.background ? env.images.get(project.phone.background) ?? null : null;
  const darkChrome = background ? background.luma < 0.62 : project.appearance === 'dark';
  return {
    ctx, project, env, scene: sceneFor(project, env), t, background, darkChrome,
    pal: palette(background ? (darkChrome ? 'dark' : 'light') : project.appearance),
    ink: darkChrome ? '#FFFFFF' : '#000000',
  };
}
