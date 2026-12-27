import { FileType, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { DYNAMIC_TYPE, type DynamicTypeSize } from '../engine/ios-metrics';
import { FONT_SLOTS, SLOT_IDS, type SlotId } from '../fonts.config';
import type { FaceInfo } from '../fonts/sfnt';
import { photoToAsset } from '../model/storage';
import type { PhoneSettings as Phone } from '../model/types';
import { isClockTime } from '../script/script';
import { errorText, useApp, useFontStatus, useProject } from './context';
import { Button, Dialog, Field, FileButton, Row, Section, Segmented, Switch } from './controls';
import { PanelHead } from './PanelHead';

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, Number.isFinite(n) ? n : low));

export function PhoneSettings() {
  const { store, toast } = useApp();
  const project = useProject();
  const { phone } = project;
  const { status } = phone;
  const set = (patch: Partial<Phone>, key = '') => store.update((p) => ({ ...p, phone: { ...p.phone, ...patch } }), key && `phone:${key}`);
  const setStatus = (patch: Partial<Phone['status']>, key = '') => store.update((p) => ({ ...p, phone: { ...p.phone, status: { ...p.phone.status, ...patch } } }), key && `status:${key}`);
  const background = phone.background ? project.assets[phone.background] : undefined;
  const upload = async (file: File) => {
    try {
      const asset = await photoToAsset(file);
      store.withAsset(asset, (p) => ({ ...p, phone: { ...p.phone, background: asset.id } }));
    } catch (e) { toast(errorText(e), 'error'); }
  };

  return (
    <div className="panel-page">
      <PanelHead title="Phone settings" />
      <Section title="Status bar">
        <div className="pair">
          <Field label="Time" error={isClockTime(status.time) ? undefined : 'Write the time like 9:41.'}><input type="text" value={status.time} onChange={(e) => setStatus({ time: e.target.value }, 'time')} /></Field>
          <Field label="Battery level (%)"><input type="number" min={1} max={100} value={status.battery} onChange={(e) => setStatus({ battery: clamp(e.target.valueAsNumber, 1, 100) }, 'battery')} /></Field>
        </div>
        <Row label="Signal"><Segmented label="Signal bars" value={status.signal} onChange={(signal) => setStatus({ signal })} options={[0, 1, 2, 3, 4].map((v) => ({ value: v, label: String(v) }))} /></Row>
        <Switch label="Wi-Fi" checked={status.wifi} onChange={(wifi) => setStatus({ wifi })} />
        <Switch label="Charging" checked={status.charging} onChange={(charging) => setStatus({ charging })} />
        <Switch label="Show battery percentage" checked={status.showPercent} onChange={(showPercent) => setStatus({ showPercent })} />
      </Section>
      <Section title="Chat">
        <div className="pair">
          <Field label="Unread chats" hint="The number beside the back arrow. 0 hides it."><input type="number" min={0} max={999} value={phone.unread} onChange={(e) => set({ unread: Math.round(clamp(e.target.valueAsNumber, 0, 999)) }, 'unread')} /></Field>
          <Field label="Text size">
            <select value={phone.textSize} onChange={(e) => set({ textSize: e.target.value as DynamicTypeSize })}>
              {Object.entries(DYNAMIC_TYPE).map(([name, pt]) => <option key={name} value={name}>{`${name} (${pt} pt)${name === 'Large' ? ', default' : ''}`}</option>)}
            </select>
          </Field>
        </div>
        <Switch label="Bold Text" checked={phone.bold} onChange={(bold) => set({ bold })} />
        <Row label="Under the last sent message" hint={project.service === 'sms' ? 'Text messages (SMS) do not show this.' : project.group.on && phone.receipt === 'read' ? 'Group chats have no read receipts, so the video shows Delivered.' : undefined}>
          <Segmented label="Receipt" value={phone.receipt} onChange={(receipt) => set({ receipt })} options={[{ value: 'none', label: 'Nothing' }, { value: 'delivered', label: 'Delivered' }, { value: 'read', label: 'Read' }]} />
        </Row>
        <Row label="Conversation background">
          <div className="photo-pick">
            {background && <img src={background.dataUrl} alt="" />}
            <FileButton accept="image/*" icon={<Upload />} onFile={(f) => void upload(f)}>{background ? 'Replace photo' : 'Choose photo'}</FileButton>
            {background && <Button variant="ghost" onClick={() => set({ background: null })}>None</Button>}
          </div>
        </Row>
      </Section>
      <Section title="Device">
        <Row label="Device frame"><Segmented label="Device frame" value={phone.frame} onChange={(frame) => set({ frame })} options={[{ value: 'none', label: 'No frame' }, { value: 'body', label: 'iPhone body' }]} /></Row>
        <Switch label="Show taps" hint="A soft gray dot where a finger touches the screen." checked={phone.showTaps} onChange={(showTaps) => set({ showTaps })} />
      </Section>
      <FontSettings />
    </div>
  );
}

function FontSettings() {
  const { confirm } = useApp();
  const fonts = useFontStatus();
  const [busy, setBusy] = useState<SlotId | null>(null);
  const [errors, setErrors] = useState<Partial<Record<SlotId, string>>>({});
  const [faces, setFaces] = useState<{ slot: SlotId; file: File; faces: FaceInfo[] } | null>(null);

  const add = async (slot: SlotId, file: File, face?: number) => {
    setBusy(slot);
    setErrors((e) => ({ ...e, [slot]: undefined }));
    const result = await fonts.addFile(slot, file, face);
    setBusy(null);
    if (result.ok) return;
    if ('faces' in result) setFaces({ slot, file, faces: result.faces });
    else setErrors((e) => ({ ...e, [slot]: result.error }));
  };
  const remove = async (slot: SlotId) => {
    if (await confirm({ title: `Remove the ${FONT_SLOTS[slot].name} font?`, body: 'It is deleted from this browser only. The original file on your device stays.', action: 'Remove font', destructive: true })) await fonts.removeFiles(slot);
  };

  return (
    <Section title="Fonts" id="fonts">
      <p className="hint">An iPhone uses SF Pro and Apple Color Emoji. Load the files you have on this device. They stay in this browser, are never uploaded, and are never part of a saved project.</p>
      {SLOT_IDS.map((slot) => {
        const s = fonts.status[slot];
        const color = slot === 'emoji';
        return (
          <div className="font-slot" key={slot}>
            <div className="font-head">
              <strong>{FONT_SLOTS[slot].name}</strong>
              <span className={`badge ${s.ok ? 'badge-ok' : 'badge-warn'}`}>{s.ok ? (s.source === 'loaded' ? 'Loaded file' : s.source === 'file' ? 'From this site' : 'On this device') : fonts.ready ? 'Missing' : 'Checking'}</span>
            </div>
            <p className="font-source">Now using {s.label}</p>
            {s.files.length > 0 && <ul className="font-files">{s.files.map((f) => <li key={f.id}>{f.faceName || f.fileName}{color ? '' : ` · weight ${f.weight.replace(' ', ' to ')}`}</li>)}</ul>}
            {s.note && <p className="hint">{s.note}</p>}
            {errors[slot] && <p className="field-error" role="alert">{errors[slot]}</p>}
            <div className="row-actions">
              <FileButton accept=".otf,.ttf,.ttc,.woff,.woff2" multiple={!color} icon={<FileType />} disabled={busy !== null} onFile={(f) => void add(slot, f)} label={`Load a font file for ${FONT_SLOTS[slot].name}`}>{busy === slot ? 'Loading…' : 'Load file'}</FileButton>
              {s.files.length > 0 && <Button variant="danger" icon={<Trash2 />} onClick={() => void remove(slot)}>Remove</Button>}
            </div>
          </div>
        );
      })}
      <p className="hint">Text covers sizes under 20 pt, Display covers 20 pt and up. For each, load Regular, Medium, Semibold and Bold. One variable SF Pro file in Text also covers Display, but the separate files match an iPhone more closely.</p>
      {faces && (
        <Dialog title="Choose a font" onClose={() => setFaces(null)}>
          <p>{faces.file.name} holds several fonts.</p>
          <div className="face-list">
            {faces.faces.map((f) => <Button key={f.index} onClick={() => { const pick = faces; setFaces(null); void add(pick.slot, pick.file, f.index); }}>{f.name}</Button>)}
          </div>
          <div className="dialog-actions"><Button variant="ghost" onClick={() => setFaces(null)}>Cancel</Button></div>
        </Dialog>
      )}
    </Section>
  );
}
