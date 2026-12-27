import { Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { outputSize } from '../engine/compose';
import { FRAME_RATES } from '../engine/timing';
import { Cancelled, exportVideo, planExport, saveBlob, type ExportPlan, type ExportResult } from '../export';
import { endingQr } from '../model/defaults';
import type { ExportSettings } from '../model/types';
import { errorText, formatTime, useApp, usePlayer, useProject } from './context';
import { Button, Field, Row, Section, Segmented } from './controls';
import { PanelHead } from './PanelHead';

type Run = { state: 'idle' } | { state: 'running'; share: number; startedAt: number } | { state: 'done'; result: ExportResult; took: number } | { state: 'failed'; message: string };

export function ExportPanel() {
  const { store, fonts, confirm, skipFontCheck, exportingRef } = useApp();
  const player = usePlayer();
  const project = useProject();
  const [run, setRun] = useState<Run>({ state: 'idle' });
  const [plan, setPlan] = useState<ExportPlan | null>(null);
  const abort = useRef<AbortController | null>(null);
  const x = project.export;
  const set = (patch: Partial<ExportSettings>, key = '') => store.update((p) => ({ ...p, export: { ...p.export, ...patch } }), key && `export:${key}`);
  const size = outputSize(project);
  const { duration } = player.timeline;

  useEffect(() => { player.setView('video'); return () => player.setView('phone'); }, [player]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    let current = true;
    void planExport(store.project).then((p) => { if (current) setPlan(p); });
    return () => { current = false; };
  }, [store, size.w, size.h, x.fps]);

  const start = async () => {
    const { missing } = fonts;
    if (missing.length && !skipFontCheck) {
      const names = missing.map((s) => (s.slot === 'emoji' ? 'Apple Color Emoji' : s.slot === 'text' ? 'SF Pro Text' : 'SF Pro Display')).join(' and ');
      const ok = await confirm({ title: 'The video will not match an iPhone', body: `This device is missing ${names}. Letters or emoji will look different from a real iPhone. To fix this, cancel and press Load fonts in the yellow bar.`, action: 'Export anyway' });
      if (!ok) return;
    }
    player.pause();
    const controller = new AbortController();
    abort.current = controller;
    exportingRef.current = true;
    const startedAt = performance.now();
    setRun({ state: 'running', share: 0, startedAt });
    try {
      const result = await exportVideo({ project: store.project, env: player.env, fonts, signal: controller.signal, onProgress: (share) => setRun({ state: 'running', share, startedAt }) });
      saveBlob(result.blob, result.name);
      setRun({ state: 'done', result, took: (performance.now() - startedAt) / 1000 });
    } catch (e) {
      setRun(e instanceof Cancelled ? { state: 'idle' } : { state: 'failed', message: errorText(e) });
    } finally { abort.current = null; exportingRef.current = false; }
  };

  const running = run.state === 'running';
  return (
    <div className="panel-page">
      <PanelHead title="Export video" />
      <fieldset disabled={running}>
        <Section title="Picture">
          <Row label="Size"><Segmented label="Size" value={x.size} onChange={(v) => set({ size: v })} options={[{ value: '9:16', label: '9:16 for TikTok' }, { value: 'original', label: 'Phone shape' }]} /></Row>
          {x.size === '9:16' && (
            <>
              <Field label="Title above the phone" hint="Optional. The phone gets smaller to make room."><input type="text" value={x.title} placeholder="No title" onChange={(e) => set({ title: e.target.value }, 'title')} /></Field>
              <Row label="Around the phone">
                <div className="inline">
                  <Segmented label="Around the phone" value={x.fill.kind} onChange={(kind) => set({ fill: { ...x.fill, kind } })} options={[{ value: 'color', label: 'Color' }, { value: 'blur', label: 'Blurred chat' }]} />
                  {x.fill.kind === 'color' && <input type="color" aria-label="Fill color" value={x.fill.color} onChange={(e) => set({ fill: { kind: 'color', color: e.target.value } }, 'color')} />}
                </div>
              </Row>
            </>
          )}
          <Row label="Frame rate" hint="60 fps moves like a real iPhone screen recording. 30 fps exports faster and makes a smaller file.">
            <Segmented label="Frame rate" value={x.fps} onChange={(fps) => set({ fps })} options={FRAME_RATES.map((f) => ({ value: f, label: `${f} fps` }))} />
          </Row>
        </Section>
        <Section title="Ending">
          {endingQr(project)
            ? <Row label="After Open in Safari"><Segmented label="End screen" value={x.endScreen} onChange={(endScreen) => set({ endScreen })} options={[{ value: 'safari', label: 'Safari loading' }, { value: 'black', label: 'Black screen' }]} /></Row>
            : <p className="hint">This chat has no QR code message, so the video ends on the last message.</p>}
          <Field label="Hold the end (seconds)"><input type="number" min={0} max={30} step={0.5} value={x.endHold} onChange={(e) => { const v = e.target.valueAsNumber; if (Number.isFinite(v)) set({ endHold: Math.min(30, Math.max(0, v)) }, 'hold'); }} /></Field>
        </Section>
      </fieldset>

      <p className="specs">{size.w} × {size.h}, {plan?.fps ?? x.fps} fps, {formatTime(duration)}, no sound</p>
      {plan?.note && <p className="notice">{plan.note}</p>}
      {run.state === 'failed' && <p className="notice notice-error" role="alert">The export stopped: {run.message}</p>}
      {run.state === 'done' && (
        <p className="notice" role="status">Saved {run.result.name} ({(run.result.blob.size / 1e6).toFixed(1)} MB) in {Math.round(run.took)} s. <button type="button" className="link" onClick={() => saveBlob(run.result.blob, run.result.name)}>Save it again</button></p>
      )}
      {running ? (
        <div className="progress">
          <progress max={1} value={run.share} aria-label="Export progress" />
          <span className="time">{Math.round(run.share * 100)}%</span>
          <Button onClick={() => abort.current?.abort()}>Cancel</Button>
        </div>
      ) : <Button variant="primary" className="btn-wide" icon={<Video />} disabled={plan?.method === 'none' || project.messages.length === 0} onClick={() => void start()}>Export MP4</Button>}
    </div>
  );
}
