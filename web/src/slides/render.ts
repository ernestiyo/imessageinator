import { BODY_PAD, drawBody } from '../engine/compose';
import { BODY, SCREEN, SCREEN_PX } from '../engine/ios-metrics';
import { renderFrame, sceneFor } from '../engine/render';
import { fade, roundRect, scratch, type Picture } from '../engine/render/primitives';
import { fontString, prepareText, type AnyCtx } from '../engine/text';
import { wholeChatAt, type Timeline } from '../engine/timeline';
import type { Project } from '../model/types';
import { slideAt } from './defaults';
import type { SlideEnv } from './env';
import { presetOf } from './presets';
import { bandOf, bandRect, PHONE, safeZones, SCRIM, SLIDE_PX, TEXT, type Rect, type Size } from './slide-metrics';
import { fitText, type SlideShaper, type SlideText } from './text-fit';
import type { Preset, Slide, SlideRef, SlideshowProject, SlideSize, TextStyle, View } from './types';

/** Phone with its body, in points. */
const PHONE_PT = { w: SCREEN.w + BODY_PAD * 2, h: SCREEN.h + BODY_PAD * 2 };

export const styleOf = (preset: Preset, ref: SlideRef): TextStyle => (ref.in === 'covers' ? preset.cover : preset.body);

/** The palette color behind a slide. Without a choice, colors take turns, and a cover never has that of the slide after it. */
export function colorOf(preset: Preset, slide: Slide, ref: SlideRef): string {
  const n = preset.palette.length;
  const turn = ref.in === 'slides' ? ref.at + 1 : n - (ref.at % n);
  return preset.palette[(slide.color ?? turn) % n]!;
}
export const hasScrim = (preset: Preset, slide: Slide): boolean =>
  slide.kind === 'photo' && slide.text.trim() !== '' && (slide.scrim === 'style' ? preset.scrim : slide.scrim === 'on');

/** The last layout of each slide, because preview, thumbnail and check list all ask for the same one. */
const layouts = new WeakMap<Slide, { style: TextStyle; size: SlideSize; measure: SlideShaper; text: SlideText }>();

/** Where the text of a slide goes. The check list uses it too, so it judges what is really drawn. */
export function layoutText(project: SlideshowProject, ref: SlideRef, env: SlideEnv): SlideText {
  const slide = slideAt(project, ref)!;
  const style = styleOf(presetOf(project), ref);
  const measure = env.text(style.font);
  const { size } = project;
  const last = layouts.get(slide);
  if (last && last.style === style && last.size === size && last.measure === measure) return last.text;
  const place = slide.kind === 'chat' || slide.kind === 'gift' ? 'top' : 'middle';
  const text = fitText(slide.text, style, bandRect(bandOf(slide.kind, style), SLIDE_PX[size]), place, measure);
  layouts.set(slide, { style, size, measure, text });
  return text;
}

/** The phone below the text, body included. */
export function phoneRect(size: Size, text: SlideText): Rect {
  const top = text.box ? text.box.y + text.box.h + PHONE.gap : PHONE.top * size.h;
  const room = PHONE.bottom * size.h - top;
  const k = Math.min(room / PHONE_PT.h, (PHONE.maxWidth * size.w) / PHONE_PT.w);
  return { x: (size.w - PHONE_PT.w * k) / 2, y: top + (room - PHONE_PT.h * k) / 2, w: PHONE_PT.w * k, h: PHONE_PT.h * k };
}

const framed = new WeakMap<Project, Project>();
/** The chat as it is drawn inside the phone body, with the camera cutout. The same object each time, so its layout is kept. */
function inBody(chat: Project): Project {
  let copy = framed.get(chat);
  if (!copy) { copy = { ...chat, phone: { ...chat.phone, frame: 'body' } }; framed.set(chat, copy); }
  return copy;
}
export const chatTimeline = (chat: Project, env: SlideEnv): Timeline => sceneFor(inBody(chat), env.chat(chat)).timeline;
/** The moment of the chat a slide shows, in seconds. */
export function momentOf(slide: Slide, timeline: Timeline): number {
  return Math.min(slide.moment ?? wholeChatAt(timeline), timeline.duration);
}

/** The part of a picture that fills a space, in the picture's own pixels. */
export function viewRect(image: Size, space: Size, view: View): Rect {
  const k = Math.max(space.w / image.w, space.h / image.h) * view.zoom;
  const w = space.w / k;
  const h = space.h / k;
  return { x: ((image.w - w) * (view.x + 1)) / 2, y: ((image.h - h) * (view.y + 1)) / 2, w, h };
}
/** Moves the picture by a number of slide pixels, as when it is dragged. It stops at its edges. */
export function panBy(image: Size, space: Size, view: View, dx: number, dy: number): View {
  const part = viewRect(image, space, view);
  const scale = part.w / space.w;
  const move = (now: number, by: number, free: number) => (free < 0.5 ? now : Math.max(-1, Math.min(1, now - (2 * by * scale) / free)));
  return { ...view, x: move(view.x, dx, image.w - part.w), y: move(view.y, dy, image.h - part.h) };
}
/** The screen inside a phone drawn at `at`. */
function screenRect(at: Rect): Rect {
  const k = at.w / PHONE_PT.w;
  return { x: at.x + BODY_PAD * k, y: at.y + BODY_PAD * k, w: SCREEN.w * k, h: SCREEN.h * k };
}
/** The space the picture of a slide fills. */
export function pictureSpace(project: SlideshowProject, ref: SlideRef, env: SlideEnv): Size {
  const size = SLIDE_PX[project.size];
  return slideAt(project, ref)?.kind === 'gift' ? screenRect(phoneRect(size, layoutText(project, ref, env))) : size;
}
function drawView(ctx: AnyCtx, image: Picture, view: View, to: Rect): void {
  const from = viewRect({ w: image.width, h: image.height }, to, view);
  ctx.drawImage(image, from.x, from.y, from.w, from.h, to.x, to.y, to.w, to.h);
}

/**
 * Draws one slide at its full size (1080 pixels wide). Preview, thumbnails, single pictures and the ZIP all call this
 * function, and the result depends only on the project, so they always match.
 */
export function renderSlide(ctx: AnyCtx, project: SlideshowProject, ref: SlideRef, env: SlideEnv): void {
  const slide = slideAt(project, ref);
  if (!slide) return;
  const preset = presetOf(project);
  const size = SLIDE_PX[project.size];
  const text = layoutText(project, ref, env);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = colorOf(preset, slide, ref);
  ctx.fillRect(0, 0, size.w, size.h);

  const picture = slide.picture ? env.images.get(slide.picture)?.image : undefined;
  if (slide.kind === 'photo') {
    if (picture) drawView(ctx, picture, slide.view, { x: 0, y: 0, ...size });
    if (picture && preset.tint.amount > 0) {
      // Multiplying keeps dark parts dark, so the color warms the photo instead of covering it like fog.
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = preset.tint.amount;
      ctx.fillStyle = preset.tint.color;
      ctx.fillRect(0, 0, size.w, size.h);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (hasScrim(preset, slide)) drawScrim(ctx, size, text.band);
  } else if (slide.kind !== 'color') drawPhone(ctx, slide, phoneRect(size, text), picture, env);
  drawText(ctx, text, styleOf(preset, ref), env.text(styleOf(preset, ref).font));
  ctx.restore();
}

function drawPhone(ctx: AnyCtx, slide: Slide, at: Rect, picture: Picture | undefined, env: SlideEnv): void {
  const k = at.w / PHONE_PT.w;
  drawBody(ctx, at.x, at.y, k);
  const screen = screenRect(at);
  ctx.save();
  roundRect(ctx, screen.x, screen.y, screen.w, screen.h, BODY.screenRadius * k);
  ctx.clip();
  ctx.fillStyle = '#F2F2F7';
  ctx.fillRect(screen.x, screen.y, screen.w, screen.h);
  if (slide.kind === 'chat' && slide.chat) {
    const surface = scratch('slide-chat', SCREEN_PX.w, SCREEN_PX.h);
    renderFrame(surface.ctx, inBody(slide.chat), momentOf(slide, chatTimeline(slide.chat, env)), env.chat(slide.chat));
    ctx.drawImage(surface.canvas, screen.x, screen.y, screen.w, screen.h);
  } else if (slide.kind === 'gift' && picture) drawView(ctx, picture, slide.view, screen);
  ctx.restore();
}

function drawScrim(ctx: AnyCtx, size: Size, band: Rect): void {
  const top = band.y - SCRIM.fade * size.h;
  const bottom = band.y + band.h + SCRIM.fade * size.h;
  const shade = ctx.createLinearGradient(0, top, 0, bottom);
  // An S curve on both sides, so no edge shows.
  const edge = (band.y - top) / (bottom - top);
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    const alpha = SCRIM.strength * p * p * (3 - 2 * p);
    shade.addColorStop(edge * p, `rgba(0,0,0,${alpha})`);
    shade.addColorStop(1 - edge * p, `rgba(0,0,0,${alpha})`);
  }
  ctx.fillStyle = shade;
  ctx.fillRect(0, top, size.w, bottom - top);
}

/** Outline first, then letters, then emoji, so an outline never covers a letter next to it. */
function drawText(ctx: AnyCtx, text: SlideText, style: TextStyle, { shaper }: SlideShaper): void {
  const { spec, outline } = text;
  const each = (emoji: boolean, draw: (part: string, x: number, y: number) => void) => {
    for (const { line, x, baseline } of text.lines) {
      let at = x;
      for (const run of line.runs) {
        if (run.emoji === emoji) { ctx.font = fontString(shaper.fonts, spec, emoji); draw(run.text, at, baseline); }
        at += run.width;
      }
    }
  };
  const shadow = (on: boolean) => {
    ctx.shadowColor = on ? `rgba(0,0,0,${style.shadow})` : 'rgba(0,0,0,0)';
    ctx.shadowBlur = on ? spec.size * TEXT.shadowBlur : 0;
    ctx.shadowOffsetY = on ? spec.size * TEXT.shadowDrop : 0;
  };
  const shaded = style.shadow > 0;
  prepareText(ctx);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (outline > 0) {
    shadow(shaded);
    ctx.lineJoin = 'round';
    ctx.lineWidth = outline * 2;
    ctx.strokeStyle = style.outline.color;
    each(false, (part, x, y) => ctx.strokeText(part, x, y));
  }
  shadow(shaded && outline === 0);
  ctx.fillStyle = style.color;
  each(false, (part, x, y) => ctx.fillText(part, x, y));
  shadow(shaded);
  each(true, (part, x, y) => ctx.fillText(part, x, y));
  shadow(false);
}

/** Shows where TikTok draws its own text and buttons. Only for the preview, never part of a slide. */
export function drawSafeZones(ctx: AnyCtx, size: Size): void {
  ctx.save();
  for (const { rect } of safeZones(size)) {
    ctx.fillStyle = fade('#FF2D55', 0.28);
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = '#FF2D55';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 12]);
    ctx.strokeRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4);
  }
  ctx.restore();
}
