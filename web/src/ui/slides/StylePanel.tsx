import { Copy, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { nearestWeight, SLIDE_FONTS, slideFontOf } from '../../fonts.config';
import { duplicatePreset, forgetPreset, presetChoices, savedPresets, withPreset } from '../../slides/preset-library';
import { BUILT_IN, isBuiltIn, presetOf } from '../../slides/presets';
import type { Preset, TextStyle } from '../../slides/types';
import { Button, Field, Row, Section, Segmented, Switch } from '../controls';
import { useSlidesApp, useSlideshow } from './context';

export function StylePanel() {
  const { slides, confirm, toast } = useSlidesApp();
  const project = useSlideshow();
  const preset = presetOf(project);
  const { presets } = project;
  const [forgotten, setForgotten] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const choices = useMemo(() => presetChoices({ presets }, savedPresets()), [presets, forgotten]);

  const duplicate = () => {
    const copy = duplicatePreset(preset, choices);
    slides.update((p) => withPreset(p, copy));
    toast(`“${copy.name}” is yours to change. It is saved in this browser and in the project file.`);
  };
  const remove = async () => {
    if (!(await confirm({ title: `Delete “${preset.name}”?`, body: 'It disappears from this slideshow and from this browser. Project files you saved before still have it.', action: 'Delete preset', destructive: true }))) return;
    slides.update((p) => ({ ...p, presetId: BUILT_IN[0]!.id, presets: p.presets.filter((x) => x.id !== preset.id) }));
    forgetPreset(preset.id);
    setForgotten((n) => n + 1);
  };
  return (
    <div className="panel-page">
      <h2 tabIndex={-1}>Style</h2>
      <Row label="Size"><Segmented label="Size" value={project.size} onChange={(size) => slides.update((p) => ({ ...p, size }))} options={[{ value: '9:16', label: '9:16, full screen' }, { value: '4:5', label: '4:5' }]} /></Row>
      <Row label="Preset">
        <div className="presets" role="radiogroup" aria-label="Preset">
          {choices.map((p) => (
            <label key={p.id} className="preset">
              <input type="radio" name="preset" checked={p.id === preset.id} onChange={() => slides.update((x) => withPreset(x, p))} />
              <span><span className="preset-colors" aria-hidden="true">{p.palette.slice(0, 6).map((c, i) => <i key={i} style={{ background: c }} />)}</span>{p.name}{!isBuiltIn(p.id) && <small>Yours</small>}</span>
            </label>
          ))}
        </div>
      </Row>
      <div className="row-actions">
        <Button icon={<Copy />} onClick={duplicate}>{isBuiltIn(preset.id) ? 'Duplicate and edit' : 'Duplicate'}</Button>
        {!isBuiltIn(preset.id) && <Button variant="ghost" icon={<Trash2 />} onClick={() => void remove()}>Delete preset</Button>}
      </div>
      {isBuiltIn(preset.id)
        ? <p className="hint">Our own presets stay as they are. Duplicate one to change its fonts, colors and text area.</p>
        : <PresetEditor key={preset.id} preset={preset} />}
    </div>
  );
}

function PresetEditor({ preset }: { preset: Preset }) {
  const { slides } = useSlidesApp();
  const [part, setPart] = useState<'cover' | 'body'>('body');
  const set = (patch: Partial<Preset>, field: string) =>
    slides.update((p) => ({ ...p, presets: p.presets.map((x) => (x.id === preset.id ? { ...x, ...patch } : x)) }), `${preset.id}:${field}`);
  const { palette } = preset;
  return (
    <>
      <Field label="Name"><input type="text" value={preset.name} onChange={(e) => set({ name: e.target.value }, 'name')} /></Field>
      <Section title="Text">
        <Segmented label="Text of" value={part} onChange={(v) => setPart(v)} options={[{ value: 'cover', label: 'Covers' }, { value: 'body', label: 'Other slides' }]} />
        <TextFields style={preset[part]} onChange={(patch, field) => set({ [part]: { ...preset[part], ...patch } }, `${part}:${field}`)} />
      </Section>
      <Section title="Backgrounds">
        <Row label="Colors" hint="For color slides, and behind the phone on chat and gift slides.">
          <div className="inline">
            {palette.map((c, i) => (
              <span key={i} className="palette-color">
                <input type="color" aria-label={`Color ${i + 1}`} value={c} onChange={(e) => set({ palette: palette.with(i, e.target.value) }, `palette${i}`)} />
                {palette.length > 1 && <Button variant="ghost" iconOnly icon={<X />} aria-label={`Remove color ${i + 1}`} onClick={() => set({ palette: palette.toSpliced(i, 1) }, '')} />}
              </span>
            ))}
            {palette.length < 12 && <Button icon={<Plus />} onClick={() => set({ palette: [...palette, palette.at(-1)!] }, '')}>Add color</Button>}
          </div>
        </Row>
        <Row label="New covers are"><Segmented label="New covers are" value={preset.coverKind} onChange={(coverKind) => set({ coverKind }, '')} options={[{ value: 'photo', label: 'Photos' }, { value: 'color', label: 'Colors' }]} /></Row>
        <Row label={`Color over photos: ${Math.round(preset.tint.amount * 100)}%`}>
          <div className="inline">
            <input type="color" aria-label="Color over photos" value={preset.tint.color} onChange={(e) => set({ tint: { ...preset.tint, color: e.target.value } }, 'tint')} />
            <input type="range" className="grow" aria-label="Strength of the color over photos" min={0} max={0.8} step={0.01} value={preset.tint.amount} onChange={(e) => set({ tint: { ...preset.tint, amount: Number(e.target.value) } }, 'tint')} />
          </div>
        </Row>
        <Switch label="Shade behind the text on photos" checked={preset.scrim} onChange={(scrim) => set({ scrim }, '')} />
      </Section>
    </>
  );
}

const WEIGHTS: Record<number, string> = { 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' };
const percent = (n: number) => `${Math.round(n * 100)}%`;

function TextFields({ style, onChange }: { style: TextStyle; onChange(patch: Partial<TextStyle>, field: string): void }) {
  const font = slideFontOf(style.font);
  const { band } = style;
  const range = (label: string, value: number, min: number, max: number, step: number, patch: (n: number) => Partial<TextStyle>, field: string) => (
    <Field label={label}><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(patch(Number(e.target.value)), field)} /></Field>
  );
  return (
    <>
      <div className="pair">
        <Field label="Font">
          <select value={style.font} onChange={(e) => { const next = slideFontOf(e.target.value); onChange({ font: next.id, weight: nearestWeight(next, style.weight) }, ''); }}>
            {SLIDE_FONTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </Field>
        <Field label="Weight">
          <select value={style.weight} disabled={font.weights.length === 1} onChange={(e) => onChange({ weight: Number(e.target.value) }, '')}>
            {font.weights.map((w) => <option key={w} value={w}>{WEIGHTS[w]}</option>)}
          </select>
        </Field>
      </div>
      <div className="pair">
        <Row label="Alignment"><Segmented label="Alignment" value={style.align} onChange={(align) => onChange({ align }, '')} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }]} /></Row>
        <Field label="Text color"><input type="color" value={style.color} onChange={(e) => onChange({ color: e.target.value }, 'color')} /></Field>
      </div>
      <Switch label="All capitals" checked={style.caps} onChange={(caps) => onChange({ caps }, '')} />
      <div className="pair">
        {range(`Outline: ${style.outline.width}% of the text size`, style.outline.width, 0, 20, 0.5, (width) => ({ outline: { ...style.outline, width } }), 'outline')}
        <Field label="Outline color"><input type="color" value={style.outline.color} onChange={(e) => onChange({ outline: { ...style.outline, color: e.target.value } }, 'outline-color')} /></Field>
      </div>
      {range(`Shadow: ${percent(style.shadow)}`, style.shadow, 0, 1, 0.05, (shadow) => ({ shadow }), 'shadow')}
      <div className="pair">
        {range(`Largest size: ${style.maxSize}`, style.maxSize, 40, 240, 2, (maxSize) => ({ maxSize, minSize: Math.min(maxSize, style.minSize) }), 'max')}
        {range(`Smallest size: ${style.minSize}`, style.minSize, 30, 160, 2, (minSize) => ({ minSize, maxSize: Math.max(minSize, style.maxSize) }), 'min')}
      </div>
      {range(`Line spacing: ${percent(style.lineHeight)}`, style.lineHeight, 0.9, 1.6, 0.02, (lineHeight) => ({ lineHeight }), 'line')}
      <div className="pair">
        {range(`Text area starts at ${percent(band.top)}`, band.top, 0, 0.9, 0.01, (top) => ({ band: { ...band, top, bottom: Math.max(band.bottom, Math.min(1, top + 0.08)) } }), 'band')}
        {range(`Text area ends at ${percent(band.bottom)}`, band.bottom, 0.08, 1, 0.01, (bottom) => ({ band: { ...band, bottom, top: Math.min(band.top, Math.max(0, bottom - 0.08)) } }), 'band')}
      </div>
      {range(`Side margins: ${percent(band.side)}`, band.side, 0, 0.35, 0.01, (side) => ({ band: { ...band, side } }), 'side')}
      <p className="hint">The text area is for photo slides. On color slides the text is in the middle, on chat and gift slides above the phone.</p>
    </>
  );
}
