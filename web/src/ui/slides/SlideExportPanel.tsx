import { ClipboardCopy, Download, FileArchive } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Cancelled, captionText, exportSlide, exportSlides, saveBlob, type SlidesResult } from '../../export';
import { allSlides } from '../../slides/defaults';
import { cleanTags } from '../../slides/script';
import { SLIDE_PX } from '../../slides/slide-metrics';
import type { SlideshowProject } from '../../slides/types';
import { errorText } from '../context';
import { Button, Field, Row, Section, Segmented } from '../controls';
import { useFindings, useSelected, useSlidesApp, useSlideshow } from './context';
import { copyText } from './copy';

type Run = { state: 'idle' } | { state: 'running'; share: number } | { state: 'done'; result: SlidesResult } | { state: 'failed'; message: string };

export function SlideExportPanel() {
  const { slides, view, fonts, confirm, toast, openPanel, exportingRef, skipFontCheck } = useSlidesApp();
  const project = useSlideshow();
  const { slide } = useSelected();
  const warnings = useFindings().filter((f) => f.tone === 'warning').length;
  const [run, setRun] = useState<Run>({ state: 'idle' });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const set = (patch: Partial<SlideshowProject>, key = '') => slides.update((p) => ({ ...p, ...patch }), key);
  const { output } = project;
  const size = SLIDE_PX[project.size];
  const folders = project.covers.length;
  const each = project.slides.length + 1;

  /** Copied chats are drawn with the iPhone fonts of this device, as in the Chat video tool. */
  const phoneFontsOk = async () => {
    if (skipFontCheck || !fonts.missing.length || !allSlides(project).some((s) => s.kind === 'chat' && s.chat)) return true;
    return confirm({ title: 'The chat will not match an iPhone', body: 'This device is missing Apple’s fonts, so letters or emoji in the chat will look different. To fix this, cancel, open Chat video, and load the fonts in Phone settings.', action: 'Export anyway' });
  };
  const start = async () => {
    if (!(await phoneFontsOk())) return;
    const controller = new AbortController();
    abort.current = controller;
    exportingRef.current = true;
    setRun({ state: 'running', share: 0 });
    try {
      const result = await exportSlides(slides.project, view, controller.signal, (share) => setRun({ state: 'running', share }));
      saveBlob(result.blob, result.name);
      setRun({ state: 'done', result });
    } catch (e) {
      setRun(e instanceof Cancelled ? { state: 'idle' } : { state: 'failed', message: errorText(e) });
    } finally { abort.current = null; exportingRef.current = false; }
  };
  const saveOne = async () => {
    if (!(await phoneFontsOk())) return;
    try {
      const { blob, name } = await exportSlide(slides.project, slide.id, view);
      saveBlob(blob, name);
    } catch (e) { toast(errorText(e), 'error'); }
  };

  const running = run.state === 'running';
  return (
    <div className="panel-page">
      <h2 tabIndex={-1}>Export</h2>
      <Section title="Caption">
        <Field label="Caption"><textarea rows={3} value={project.caption} placeholder="What the post says" onChange={(e) => set({ caption: e.target.value }, 'caption')} /></Field>
        <Field label="Hashtags"><input type="text" value={project.hashtags} placeholder="#birthdayideas #giftsforhim" onChange={(e) => set({ hashtags: e.target.value }, 'hashtags')} onBlur={(e) => { const tidy = cleanTags(e.target.value); if (tidy !== e.target.value) set({ hashtags: tidy }, 'hashtags'); }} /></Field>
        <div className="row-actions"><Button icon={<ClipboardCopy />} disabled={!captionText(project)} onClick={() => void copyText(captionText(project), 'The caption and hashtags are copied.', toast)}>Copy caption</Button></div>
      </Section>
      <Section title="Pictures">
        <Row label="Format" hint={output.format === 'png' ? 'PNG files are several times larger. TikTok compresses them again anyway.' : undefined}>
          <Segmented label="Format" value={output.format} onChange={(format) => set({ output: { ...output, format } })} options={[{ value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }]} />
        </Row>
        {output.format === 'jpg' && (
          <Field label={`Quality: ${Math.round(output.quality * 100)}%`}>
            <input type="range" min={0.6} max={1} step={0.01} value={output.quality} onChange={(e) => set({ output: { ...output, quality: Number(e.target.value) } }, 'quality')} />
          </Field>
        )}
      </Section>
      <p className="specs">{folders} {folders === 1 ? 'folder' : 'folders, one per cover,'} with {each} {each === 1 ? 'picture' : 'pictures'}{folders > 1 ? ' each' : ''}, {size.w} × {size.h}, and caption.txt</p>
      {warnings > 0 && <p className="notice">{warnings} {warnings === 1 ? 'point' : 'points'} in the check list. <button type="button" className="link" onClick={() => openPanel('check')}>Show the check list</button></p>}
      {run.state === 'failed' && <p className="notice notice-error" role="alert">The export stopped: {run.message}</p>}
      {run.state === 'done' && <p className="notice" role="status">Saved {run.result.name} ({(run.result.blob.size / 1e6).toFixed(1)} MB). <button type="button" className="link" onClick={() => saveBlob(run.result.blob, run.result.name)}>Save it again</button></p>}
      {running ? (
        <div className="progress">
          <progress max={1} value={run.share} aria-label="Export progress" />
          <span className="time">{Math.round(run.share * 100)}%</span>
          <Button onClick={() => abort.current?.abort()}>Cancel</Button>
        </div>
      ) : <Button variant="primary" className="btn-wide" icon={<FileArchive />} onClick={() => void start()}>Export ZIP</Button>}
      <Button className="btn-wide" icon={<Download />} disabled={running} onClick={() => void saveOne()}>Download this slide</Button>
    </div>
  );
}
