import { FilePlus2, MessageCircle, RotateCcw, Upload } from 'lucide-react';
import { photoToAsset, pruneAssets } from '../../model/storage';
import { blankSlideshow } from '../../slides/defaults';
import { slideName } from '../../slides/names';
import { presetOf } from '../../slides/presets';
import { chatTimeline, momentOf } from '../../slides/render';
import { RULES, wordCount } from '../../slides/rules';
import type { Slide, SlideKind } from '../../slides/types';
import { errorText, formatTime, useFontStatus } from '../context';
import { Button, Field, FileButton, Row, Segmented, Switch } from '../controls';
import { useLook, useSelected, useSlidesApp, useSlideshow } from './context';

const KINDS: { value: SlideKind; label: string }[] = [{ value: 'photo', label: 'Photo' }, { value: 'color', label: 'Color' }, { value: 'chat', label: 'Chat' }, { value: 'gift', label: 'Gift' }];

/** Settings of the selected slide. */
export function SlidesPanel() {
  const { slides, confirm, select } = useSlidesApp();
  const project = useSlideshow();
  const { slide, ref } = useSelected();
  const set = (patch: Partial<Slide>, field = '') => slides.slide(slide.id, patch, field);
  const words = wordCount(slide.text);
  const limit = ref.in === 'covers' ? RULES.coverWords : RULES.slideWords;

  const startNew = async () => {
    if (!(await confirm({ title: 'Start a new slideshow?', body: 'This clears the slides, the caption and the hashtags. Size and style stay. You can undo it.', action: 'Start new slideshow' }))) return;
    const { size, presetId, presets, output } = slides.project;
    const fresh = { ...blankSlideshow(), size, presetId, presets, output };
    slides.update(() => ({ ...fresh, covers: fresh.covers.map((s) => ({ ...s, kind: presetOf(fresh).coverKind })) }));
    select(fresh.covers[0]!.id);
  };

  return (
    <div className="panel-page">
      <header className="panel-head">
        <h2 tabIndex={-1}>{slideName(project, ref)}</h2>
        <Button variant="ghost" icon={<FilePlus2 />} onClick={() => void startNew()}>New slideshow</Button>
      </header>
      <Row label="Kind"><Segmented label="Kind" value={slide.kind} onChange={(kind) => set({ kind })} options={KINDS} /></Row>
      <Field label="Text" hint={<span className={words > limit ? 'over' : undefined}>{words} {words === 1 ? 'word' : 'words'}. Aim for {limit} at most. Enter starts a new line.</span>}>
        <textarea key={slide.id} rows={3} value={slide.text} onChange={(e) => set({ text: e.target.value }, 'text')} />
      </Field>
      {slide.kind === 'photo' && <PictureFields slide={slide} what="photo" />}
      {slide.kind === 'gift' && <PictureFields slide={slide} what="phone screenshot" />}
      {slide.kind === 'chat' && <ChatFields slide={slide} />}
      {slide.kind === 'photo' && (
        <Row label="Shade behind the text" hint="Keeps white text readable on a light photo.">
          <Segmented label="Shade behind the text" value={slide.scrim} onChange={(scrim) => set({ scrim })} options={[{ value: 'style', label: 'As in the style' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
        </Row>
      )}
      {(slide.kind !== 'photo' || !slide.picture) && <ColorField slide={slide} />}
      <Switch label="Shows BirthdayWishBox" hint="Then the check list looks for words that say it is ours." checked={slide.app} onChange={(app) => set({ app })} />
    </div>
  );
}

function PictureFields({ slide, what }: { slide: Slide; what: string }) {
  const { slides, toast } = useSlidesApp();
  const project = useSlideshow();
  const asset = slide.picture ? project.assets[slide.picture] : undefined;
  const { view } = slide;
  const setView = (patch: Partial<Slide['view']>) => slides.slide(slide.id, { view: { ...view, ...patch } }, 'view');
  const upload = async (file: File) => {
    try { slides.picture(slide.id, await photoToAsset(file)); } catch (e) { toast(errorText(e), 'error'); }
  };
  const moved = view.x !== 0 || view.y !== 0 || view.zoom !== 1;
  return (
    <>
      <Row label={what === 'photo' ? 'Photo' : 'Phone screenshot'} hint={asset ? undefined : what === 'photo' ? 'Use photos from Pexels, Unsplash or our own. Never from Pinterest.' : 'A screenshot of a gift, taken on a phone.'}>
        <div className="photo-pick">
          {asset && <img src={asset.dataUrl} alt="" />}
          <FileButton accept="image/*" icon={<Upload />} label={asset ? `Replace ${what}` : `Choose ${what}`} onFile={(f) => void upload(f)}>{asset ? 'Replace' : `Choose ${what}`}</FileButton>
          {asset && <Button variant="ghost" onClick={() => slides.slide(slide.id, { picture: null })}>Remove</Button>}
        </div>
      </Row>
      {asset && (
        <div className="view-fields">
          <Field label={`Zoom: ${Math.round(view.zoom * 100)}%`}><input type="range" min={1} max={4} step={0.01} value={view.zoom} onChange={(e) => setView({ zoom: Number(e.target.value) })} /></Field>
          <Field label="Left and right"><input type="range" min={-1} max={1} step={0.01} value={view.x} onChange={(e) => setView({ x: Number(e.target.value) })} /></Field>
          <Field label="Up and down"><input type="range" min={-1} max={1} step={0.01} value={view.y} onChange={(e) => setView({ y: Number(e.target.value) })} /></Field>
          <div className="row-actions">
            <Button variant="ghost" icon={<RotateCcw />} disabled={!moved} onClick={() => setView({ x: 0, y: 0, zoom: 1 })}>Reset position</Button>
            <span className="hint">You can also drag the picture in the preview.</span>
          </div>
        </div>
      )}
      <Field label="Photo credit" hint="Who made it and where it is from. It is not shown on the slide.">
        <input type="text" value={slide.credit} placeholder="Jane Doe, Pexels" onChange={(e) => slides.slide(slide.id, { credit: e.target.value }, 'credit')} />
      </Field>
    </>
  );
}

function ChatFields({ slide }: { slide: Slide }) {
  const { slides, chat, view, skipFontCheck } = useSlidesApp();
  useLook();
  const fonts = useFontStatus();
  const copy = slide.chat;
  const timeline = copy ? chatTimeline(copy, view.env) : null;
  const who = copy ? (copy.group.on ? copy.group.name : copy.participants[0]?.name) || 'someone' : '';
  return (
    <>
      <Row label="Chat" hint={copy ? 'This is a copy. Later changes in Chat video do not change it.' : 'Copies the chat that is open in Chat video, with its pictures.'}>
        <div className="row-actions">
          <Button icon={<MessageCircle />} onClick={() => slides.slide(slide.id, { chat: pruneAssets(chat.project), moment: null })}>Use the current chat</Button>
          {copy && <span>With {who}, {copy.messages.length} {copy.messages.length === 1 ? 'message' : 'messages'}</span>}
        </div>
      </Row>
      {timeline && (
        <Field label={`Moment: ${formatTime(momentOf(slide, timeline))}`}>
          <input type="range" min={0} max={timeline.duration} step={0.05} value={momentOf(slide, timeline)} onChange={(e) => slides.slide(slide.id, { moment: Number(e.target.value) }, 'moment')} />
        </Field>
      )}
      {timeline && <div className="row-actions"><Button variant="ghost" icon={<RotateCcw />} disabled={slide.moment === null} onClick={() => slides.slide(slide.id, { moment: null })}>Show the whole chat</Button></div>}
      {fonts.ready && !skipFontCheck && fonts.missing.length > 0 && <p className="notice">This device is missing Apple’s fonts, so the chat does not match an iPhone yet. Load them in Chat video, Phone settings.</p>}
    </>
  );
}

function ColorField({ slide }: { slide: Slide }) {
  const { slides } = useSlidesApp();
  const { palette } = presetOf(useSlideshow());
  const now = slide.color === null ? -1 : slide.color % palette.length;
  return (
    <Row label="Background" hint="In turn: each slide takes the next color of the style.">
      <div className="swatches" role="radiogroup" aria-label="Background">
        {[-1, ...palette.keys()].map((i) => (
          <label key={i} className="swatch" title={i < 0 ? 'In turn' : `Color ${i + 1}`}>
            <input type="radio" name={`color-${slide.id}`} checked={i === now} aria-label={i < 0 ? 'In turn' : `Color ${i + 1}`} onChange={() => slides.slide(slide.id, { color: i < 0 ? null : i })} />
            <span style={{ background: i < 0 ? `linear-gradient(135deg, ${palette.concat(palette[0]!).join(', ')})` : palette[i] }} />
          </label>
        ))}
      </div>
    </Row>
  );
}
