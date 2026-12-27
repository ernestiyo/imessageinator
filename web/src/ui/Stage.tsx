import { Download, MessageCircle, Moon, Pause, Play, Settings2, SquareStack, Sun, Video } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { exportPng, fileName, saveBlob } from '../export';
import { errorText, formatTime, useApp, usePlayer, useProject, type Panel } from './context';
import { Button, Segmented } from './controls';

export interface Overlay { url: string; opacity: number; difference: boolean }

export function Rail({ panel }: { panel: Panel }) {
  const { store, openPanel } = useApp();
  const project = useProject();
  const dark = project.appearance === 'dark';
  const sms = project.service === 'sms';
  const toggle = (target: Panel) => openPanel(panel === target ? 'chat' : target);
  return (
    <div className="rail" role="toolbar" aria-label="Phone look" aria-orientation="vertical">
      <button type="button" className="rail-btn" onClick={() => store.update((p) => ({ ...p, appearance: dark ? 'light' : 'dark' }))} aria-label={`Appearance: ${dark ? 'dark' : 'light'}. Switch to ${dark ? 'light' : 'dark'}`}>
        {dark ? <Moon /> : <Sun />}<span>{dark ? 'Dark' : 'Light'}</span>
      </button>
      <button type="button" className="rail-btn" onClick={() => store.update((p) => ({ ...p, service: sms ? 'imessage' : 'sms' }))} aria-label={`Bubble color: ${sms ? 'SMS green' : 'iMessage blue'}. Switch to ${sms ? 'iMessage blue' : 'SMS green'}`}>
        <MessageCircle className={sms ? 'bubble-green' : 'bubble-blue'} /><span>{sms ? 'SMS' : 'iMessage'}</span>
      </button>
      <button type="button" className="rail-btn" aria-pressed={panel === 'phone'} onClick={() => toggle('phone')}><Settings2 /><span>Phone settings</span></button>
      <button type="button" className="rail-btn" aria-pressed={panel === 'compare'} onClick={() => toggle('compare')}><SquareStack /><span>Compare</span></button>
    </div>
  );
}

export function Preview({ overlay }: { overlay: Overlay | null }) {
  const player = usePlayer();
  const project = useProject();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { w, h } = player.shape;

  useEffect(() => {
    const el = box.current!;
    const target = canvas.current!;
    const area = el.parentElement!;
    const fit = () => {
      const rail = area.firstElementChild as HTMLElement;
      const k = Math.min((area.clientWidth - rail.offsetWidth - 16) / w, area.clientHeight / h);
      const cw = Math.max(1, Math.floor(w * k));
      const ch = Math.max(1, Math.floor(h * k));
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      target.style.width = `${cw}px`;
      target.style.height = `${ch}px`;
      el.style.setProperty('--shot-w', `${cw}px`);
      el.style.setProperty('--shot-h', `${ch}px`);
      const pw = Math.round(cw * dpr);
      const ph = Math.round(ch * dpr);
      if (target.width !== pw || target.height !== ph) { target.width = pw; target.height = ph; }
      player.attach(target);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    return () => { observer.disconnect(); player.attach(null); };
  }, [player, w, h]);

  const look = player.view !== 'phone' ? '' : project.phone.frame === 'none' ? 'is-screen' : 'is-clear';
  return (
    <div className="preview" ref={box}>
      <canvas ref={canvas} role="img" aria-label="Preview of the phone screen" className={look} onClick={() => player.toggle()} />
      {overlay && <img className="overlay" src={overlay.url} alt="Reference screenshot" style={{ opacity: overlay.opacity, mixBlendMode: overlay.difference ? 'difference' : 'normal' }} />}
    </div>
  );
}

const SPEEDS = [0.5, 1, 1.5, 2].map((v) => ({ value: v, label: `${v}×` }));

export function Playback({ panel }: { panel: Panel }) {
  const { store, openPanel, toast } = useApp();
  const player = usePlayer();
  const project = useProject();
  const scrubber = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const { duration } = player.timeline;

  // The scrubber moves with every frame, so it is updated directly instead of through React.
  useEffect(() => {
    const show = () => {
      if (scrubber.current) {
        scrubber.current.value = String(player.time);
        scrubber.current.style.setProperty('--at', `${(player.time / (player.timeline.duration || 1)) * 100}%`);
        scrubber.current.setAttribute('aria-valuetext', `${formatTime(player.time)} of ${formatTime(player.timeline.duration)}`);
      }
      if (clock.current) clock.current.textContent = formatTime(player.time);
    };
    show();
    return player.onTick(show);
  }, [player]);

  const savePng = async () => {
    try {
      saveBlob(await exportPng(project, player.env, player.time, player.view), fileName(project, 'png'));
    } catch (e) { toast(errorText(e), 'error'); }
  };

  return (
    <div className="playback">
      <div className="transport">
        <button type="button" className="play" onClick={() => player.toggle()} aria-label={player.playing ? 'Pause' : 'Play'}>{player.playing ? <Pause /> : <Play />}</button>
        <input
          ref={scrubber} className="scrubber" type="range" min={0} max={duration} step={1 / 60} defaultValue={0} aria-label="Position"
          onInput={(e) => { if (player.playing) player.pause(); player.seek(Number(e.currentTarget.value)); }}
        />
        <span className="time"><span ref={clock}>0:00.0</span> / {formatTime(duration)}</span>
      </div>
      <div className="modes">
        <Segmented label="Playback" value={project.playback.mode} onChange={(mode) => { store.update((p) => ({ ...p, playback: { ...p.playback, mode } })); player.seek(0); }}
          options={[{ value: 'type', label: 'Type & send' }, { value: 'scroll', label: 'Scroll through' }]} />
        <Segmented label="Speed" value={project.playback.speed} options={SPEEDS} onChange={(speed) => {
          const share = player.time / (player.timeline.duration || 1);
          store.update((p) => ({ ...p, playback: { ...p.playback, speed } }));
          player.seek(share * player.timeline.duration);
        }} />
      </div>
      <div className="exports">
        <Button icon={<Download />} onClick={() => void savePng()}>Download PNG</Button>
        <Button variant={panel === 'export' ? 'outline' : 'primary'} icon={<Video />} aria-pressed={panel === 'export'} onClick={() => openPanel(panel === 'export' ? 'chat' : 'export')}>Export video</Button>
      </div>
    </div>
  );
}

