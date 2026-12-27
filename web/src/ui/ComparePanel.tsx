import { ImageUp, Trash2 } from 'lucide-react';
import { useApp } from './context';
import { Button, Field, FileButton, Switch } from './controls';
import { PanelHead } from './PanelHead';
import type { Overlay } from './Stage';

export function ComparePanel({ overlay, onChange }: { overlay: Overlay | null; onChange(o: Overlay | null): void }) {
  const { toast } = useApp();
  const load = async (file: File) => {
    const url = URL.createObjectURL(file);
    try { await createImageBitmap(file); } catch { URL.revokeObjectURL(url); toast(`${file.name} could not be opened. Use a PNG or JPEG screenshot.`, 'error'); return; }
    if (overlay) URL.revokeObjectURL(overlay.url);
    onChange({ opacity: 0.5, difference: false, ...overlay, url });
  };
  return (
    <div className="panel-page">
      <PanelHead title="Compare with an iPhone" />
      <p className="lead">Load a screenshot from a real iPhone. It lies over the preview, so differences in position, size and color stand out. Move the playback slider to the matching moment.</p>
      <div className="row-actions">
        <FileButton accept="image/*" icon={<ImageUp />} onFile={(f) => void load(f)}>{overlay ? 'Replace screenshot' : 'Load screenshot'}</FileButton>
        {overlay && <Button variant="ghost" icon={<Trash2 />} onClick={() => { URL.revokeObjectURL(overlay.url); onChange(null); }}>Remove</Button>}
      </div>
      {overlay && (
        <>
          <Field label={`Screenshot opacity: ${Math.round(overlay.opacity * 100)}%`}>
            <input type="range" min={0} max={1} step={0.01} value={overlay.opacity} onChange={(e) => onChange({ ...overlay, opacity: Number(e.target.value) })} />
          </Field>
          <Switch label="Show the difference" hint="Black means identical. Set opacity to 100% for exact results." checked={overlay.difference} onChange={(difference) => onChange({ ...overlay, difference, opacity: difference ? 1 : 0.5 })} />
        </>
      )}
      <p className="hint">The best match is an iPhone 17 Pro screenshot (1206 × 2622) with Display Zoom off and the default text size. The screenshot stays in this tab and is not saved.</p>
    </div>
  );
}
