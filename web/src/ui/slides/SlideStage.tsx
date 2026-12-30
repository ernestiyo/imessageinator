import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { allSlides } from '../../slides/defaults';
import { slideName, slideNumber } from '../../slides/names';
import { panBy, pictureSpace } from '../../slides/render';
import { SLIDE_PX } from '../../slides/slide-metrics';
import { Button, Switch } from '../controls';
import { useLook, useSelected, useSlidesApp, useSlideshow } from './context';
import { Strip } from './Strip';

/** The left side: the selected slide, and the strip of all slides. */
export function SlideStage() {
  const { select } = useSlidesApp();
  const project = useSlideshow();
  const { slide, ref } = useSelected();
  const [zones, setZones] = useState(false);
  const order = allSlides(project);
  const at = order.findIndex((s) => s.id === slide.id);
  const step = useCallback((by: number) => {
    const next = order[at + by];
    if (next) select(next.id);
  }, [order, at, select]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      // Fields, sliders and radio buttons use the arrow keys themselves.
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  return (
    <div className="stage slide-stage">
      <div className="stage-top">
        <Button variant="ghost" iconOnly icon={<ChevronLeft />} aria-label="Previous slide" disabled={at <= 0} onClick={() => step(-1)} />
        <SlidePreview zones={zones} />
        <Button variant="ghost" iconOnly icon={<ChevronRight />} aria-label="Next slide" disabled={at >= order.length - 1} onClick={() => step(1)} />
      </div>
      <div className="slide-bar">
        <span className="time" aria-live="polite">{ref.in === 'covers' && project.covers.length > 1 ? `${slideName(project, ref)}, slide 1` : `Slide ${slideNumber(ref)}`} of {project.slides.length + 1}</span>
        <Switch label="Show TikTok’s areas" checked={zones} onChange={setZones} />
      </div>
      <Strip />
    </div>
  );
}

function SlidePreview({ zones }: { zones: boolean }) {
  const { slides, view } = useSlidesApp();
  const project = useSlideshow();
  const { slide, ref } = useSelected();
  const look = useLook();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = SLIDE_PX[project.size];
  const [shown, setShown] = useState({ w: 0, h: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const area = canvas.current!.parentElement!;
    const fit = () => {
      const k = Math.min(area.clientWidth / size.w, area.clientHeight / size.h);
      setShown({ w: Math.max(1, Math.floor(size.w * k)), h: Math.max(1, Math.floor(size.h * k)) });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    return () => observer.disconnect();
  }, [size.w, size.h]);

  useEffect(() => {
    const target = canvas.current!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(shown.w * dpr), Math.round(shown.h * dpr)];
    if (!w || !h) return;
    if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
    view.paint(target, ref, zones);
  }, [view, look, project, ref, zones, shown]);

  const image = (slide.kind === 'photo' || slide.kind === 'gift') && slide.picture ? view.env.images.get(slide.picture)?.image : undefined;
  const onMove = (e: PointerEvent) => {
    if (!drag.current || !image) return;
    const k = size.w / shown.w;
    const space = pictureSpace(project, ref, view.env);
    const next = panBy({ w: image.width, h: image.height }, space, slide.view, (e.clientX - drag.current.x) * k, (e.clientY - drag.current.y) * k);
    drag.current = { x: e.clientX, y: e.clientY };
    slides.slide(slide.id, { view: next }, 'view');
  };
  const waiting = slide.kind === 'chat' ? !slide.chat && 'No chat yet' : slide.kind !== 'color' && !(slide.picture && project.assets[slide.picture]) && 'No picture yet';
  return (
    <div className="slide-preview">
      <canvas
        ref={canvas} role="img" aria-label={`Preview of ${slideName(project, ref).toLowerCase()}`} className={image ? 'can-pan' : undefined} style={{ width: shown.w, height: shown.h }}
        onPointerDown={(e) => { if (e.button !== 0 || !image || e.pointerType === 'touch') return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      />
      {waiting && <span className="slide-note">{waiting}</span>}
    </div>
  );
}

