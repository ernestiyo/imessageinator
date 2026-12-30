import { ClipboardCopy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { claudeInstructions } from '../../slides/claude-instructions';
import { presetChoices, savedPresets } from '../../slides/preset-library';
import { applySlideScript, parseSlideScript, toSlideScript } from '../../slides/script';
import { Button } from '../controls';
import { ScriptEditor } from '../ScriptEditor';
import { copyText } from './copy';
import { useSlidesApp, useSlideshow } from './context';

const HELP = `size: 9:16
preset: his-birthday
caption: save this for his birthday week
tags: #birthdayideas #giftsforhim
--- cover
What he asked for vs what he got
--- photo
1. A playlist, one song per month
credit: Jane Doe, Pexels
--- color
Which one would make him cry?
--- gift app
4. A gift on his phone. I made it!`;

export function SlideScriptPanel() {
  const { slides, openPanel, toast } = useSlidesApp();
  const project = useSlideshow();
  const choices = useMemo(() => presetChoices(project, savedPresets()), [project]);
  const current = useMemo(() => toSlideScript(project, choices), [project, choices]);
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? current;
  const parsed = useMemo(() => parseSlideScript(text, choices), [text, choices]);
  const covers = parsed.drafts.filter((d) => d.cover).length;
  const body = parsed.drafts.length - covers;

  const apply = () => {
    slides.update((p) => applySlideScript(p, parsed));
    setDraft(null);
    openPanel('slides');
    toast(`Slideshow replaced: ${covers} ${covers === 1 ? 'cover' : 'covers'} and ${body} ${body === 1 ? 'slide' : 'slides'}. Undo brings the old one back.`);
  };
  const copy = () => copyText(claudeInstructions(project, choices), 'The instructions are copied. Paste them into Claude, fill in the topic, and paste the answer here.', toast);

  return (
    <div className="panel-page">
      <h2 tabIndex={-1}>Script</h2>
      <p className="lead">Write or paste the whole slideshow. A line that starts with --- begins a slide.</p>
      <ScriptEditor text={text} errors={parsed.errors} onChange={setDraft} />
      <div className="row-actions">
        <Button variant="primary" disabled={parsed.errors.length > 0 || covers === 0 || draft === null || draft === current} onClick={apply}>Replace slideshow</Button>
        {draft !== null && draft !== current && <Button variant="ghost" onClick={() => setDraft(null)}>Discard changes</Button>}
        <Button icon={<ClipboardCopy />} onClick={() => void copy()}>Copy instructions for Claude</Button>
      </div>
      <details>
        <summary>What you can write</summary>
        <pre className="example">{HELP}</pre>
        <ul className="hint">
          <li><code>--- cover</code> is one variant of the first slide. All covers share the slides below them.</li>
          <li><code>--- photo</code>, <code>--- color</code>, <code>--- chat</code> and <code>--- gift</code> are the other slides. The text goes on the lines below.</li>
          <li><code>app</code> after the kind marks a slide that shows BirthdayWishBox.</li>
          <li><code>credit: Jane Doe, Pexels</code> on its own line says who made the photo.</li>
          <li>Pictures and chats you already added keep their place, first to first.</li>
        </ul>
      </details>
    </div>
  );
}
