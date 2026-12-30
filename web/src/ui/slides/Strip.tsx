import { ArrowLeft, ArrowRight, Copy, Plus, Trash2 } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { makeSlide } from '../../slides/defaults';
import { slideName, slideNumber } from '../../slides/names';
import { presetOf } from '../../slides/presets';
import { SLIDE_PX } from '../../slides/slide-metrics';
import type { Preset, Slide, SlideRef, SlideSize } from '../../slides/types';
import { Button } from '../controls';
import { useLook, useSelected, useSlidesApp, useSlideshow } from './context';
import type { SlideView } from './view';

const THUMB_H = 96;

/** All slides, covers first, with the tools to add, copy, delete and move them. */
export function Strip() {
  const { slides, view, select, openPanel } = useSlidesApp();
  const project = useSlideshow();
  const { slide, ref } = useSelected();
  useLook();
  const box = useRef<HTMLDivElement>(null);
  const preset = presetOf(project);
  const list = project[ref.in];
  const name = slideName(project, ref).toLowerCase();

  // Keep the selected slide in view, without scrolling the page.
  useEffect(() => {
    const strip = box.current!;
    const thumb = strip.querySelector<HTMLElement>('[aria-current]');
    if (!thumb) return;
    const [a, b] = [strip.getBoundingClientRect(), thumb.getBoundingClientRect()];
    if (b.left < a.left + 8) strip.scrollLeft -= a.left + 8 - b.left;
    else if (b.right > a.right - 8) strip.scrollLeft += b.right - a.right + 8;
    if (strip.contains(document.activeElement) && document.activeElement !== thumb) thumb.focus({ preventScroll: true });
  }, [slide.id, project]);

  const insert = (where: SlideRef['in'], at: number, added: Slide) => {
    slides.update((p) => ({ ...p, [where]: p[where].toSpliced(at, 0, added) }));
    select(added.id);
    openPanel('slides', false);
  };
  const move = (where: SlideRef['in'], from: number, to: number) => {
    if (from === to || to < 0 || to >= project[where].length) return;
    slides.update((p) => { const next = [...p[where]]; const [item] = next.splice(from, 1); next.splice(to, 0, item!); return { ...p, [where]: next }; });
  };
  const remove = () => {
    const after = list[ref.at + 1] ?? list[ref.at - 1] ?? project.covers.at(-1)!;
    slides.update((p) => ({ ...p, [ref.in]: p[ref.in].toSpliced(ref.at, 1) }));
    select(after.id);
  };
  const lastCover = ref.in === 'covers' && project.covers.length === 1;

  const thumbs = (where: SlideRef['in']) => project[where].map((s, at) => (
    <Thumb key={s.id} view={view} loads={view.loads} slide={s} where={where} at={at} total={project[where].length} preset={preset} size={project.size} selected={s.id === slide.id}
      name={slideName(project, { in: where, at })} label={where === 'covers' ? slideName(project, { in: where, at }) : String(slideNumber({ in: where, at }))}
      onSelect={() => select(s.id)} onMove={(to) => move(where, at, to)} />
  ));
  return (
    <div className="strip">
      <div className="thumbs" ref={box}>
        <ol aria-label="Covers">{thumbs('covers')}</ol>
        <ol aria-label="Slides">{thumbs('slides')}</ol>
      </div>
      <div className="strip-tools">
        <Button icon={<Plus />} onClick={() => insert('slides', ref.in === 'slides' ? ref.at + 1 : 0, makeSlide({ kind: 'photo' }))}>Add slide</Button>
        <Button icon={<Plus />} onClick={() => insert('covers', ref.in === 'covers' ? ref.at + 1 : project.covers.length, makeSlide({ kind: preset.coverKind }))}>Add cover</Button>
        <span className="strip-icons">
          <Button variant="ghost" iconOnly icon={<ArrowLeft />} aria-label={`Move ${name} left`} disabled={ref.at === 0} onClick={() => move(ref.in, ref.at, ref.at - 1)} />
          <Button variant="ghost" iconOnly icon={<ArrowRight />} aria-label={`Move ${name} right`} disabled={ref.at === list.length - 1} onClick={() => move(ref.in, ref.at, ref.at + 1)} />
          <Button variant="ghost" iconOnly icon={<Copy />} aria-label={`Duplicate ${name}`} onClick={() => insert(ref.in, ref.at + 1, { ...slide, id: makeSlide().id })} />
          <Button variant="ghost" iconOnly icon={<Trash2 />} aria-label={`Delete ${name}`} disabled={lastCover} onClick={remove} />
        </span>
      </div>
    </div>
  );
}

interface ThumbProps {
  view: SlideView; loads: number; slide: Slide; where: SlideRef['in']; at: number; total: number; preset: Preset; size: SlideSize; selected: boolean;
  name: string; label: string; onSelect(): void; onMove(to: number): void;
}
/** Redrawn only when this slide, the preset, or a picture or font has changed. */
const Thumb = memo(function Thumb({ view, loads, slide, where, at, preset, size, selected, name, label, onSelect, onMove }: ThumbProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const item = useRef<HTMLLIElement>(null);
  const start = useRef<{ x: number; moved: boolean } | null>(null);
  const [drag, setDrag] = useState<{ dx: number; to: number } | null>(null);
  const width = Math.round((THUMB_H * SLIDE_PX[size].w) / SLIDE_PX[size].h);
  useEffect(() => { view.paint(canvas.current!, { in: where, at }); }, [view, loads, slide, where, at, preset, size]);

  const targetAt = (x: number): number => [...item.current!.parentElement!.children].reduce((to, el, i) => {
    const r = el.getBoundingClientRect();
    return i !== at && x > r.left + r.width / 2 ? to + 1 : to;
  }, 0);
  const end = () => { start.current = null; setDrag(null); };
  return (
    <li ref={item} className={drag ? 'is-dragged' : undefined} style={drag ? { transform: `translateX(${drag.dx}px)` } : undefined}>
      <button
        type="button" className="thumb" aria-current={selected || undefined} aria-label={`${name}${slide.text.trim() ? `: ${slide.text.trim()}` : ''}`}
        onClick={onSelect}
        // On touch screens a drag scrolls the strip. The arrow buttons move slides there.
        onPointerDown={(e) => { if (e.button === 0 && e.pointerType !== 'touch') start.current = { x: e.clientX, moved: false }; }}
        onPointerMove={(e) => {
          const from = start.current;
          if (!from) return;
          const dx = e.clientX - from.x;
          if (!from.moved && Math.abs(dx) < 6) return;
          if (!from.moved) { from.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
          setDrag({ dx, to: targetAt(e.clientX) });
        }}
        onPointerUp={() => { if (drag) onMove(drag.to); end(); }}
        onPointerCancel={end}
      >
        <canvas ref={canvas} width={width * 2} height={THUMB_H * 2} style={{ width, height: THUMB_H }} aria-hidden="true" />
        <span className={where === 'covers' ? 'thumb-cover' : undefined}>{label}</span>
      </button>
    </li>
  );
}, (a, b) => a.view === b.view && a.loads === b.loads && a.slide === b.slide && a.where === b.where && a.at === b.at && a.total === b.total && a.preset === b.preset && a.size === b.size && a.selected === b.selected && a.label === b.label);
