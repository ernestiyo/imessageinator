import { presetOf } from './presets';
import { DISCLOSURES, RULES } from './rules';
import { presetKey } from './script';
import type { Preset, SlideshowProject } from './types';

/** An example that follows every rule below. A unit test checks that it does. */
export const EXAMPLE = `size: 9:16
preset: his-birthday
caption: the small stuff hits hardest, save this for his birthday week
tags: #boyfriendbirthday #birthdayideas #giftsforhim
--- cover
4 birthday gifts for him that aren't cologne
--- cover
What he asked for vs what he got
--- photo
1. A playlist, one song per month
--- photo
2. Dinner where you first met
--- photo
3. A jar of notes for bad days
--- gift app
4. A gift on his phone. I made it!
--- color
Which one would make him cry?
--- photo
Save this for the week before`;

/** Text the team pastes into Claude. The answer can be pasted back into the Script panel. */
export function claudeInstructions(project: SlideshowProject, choices: Preset[]): string {
  const size = project.size;
  const preset = presetKey(presetOf(project), choices);
  const example = EXAMPLE.replace(/^size: .*$/m, `size: ${size}`).replace(/^preset: .*$/m, `preset: ${preset}`);
  return `Write a TikTok photo slideshow for BirthdayWishBox (birthdaywishbox.com), where people make a birthday gift that opens on a phone.

Topic: [replace this with your topic]

Answer with one code block and nothing else, in exactly this format:

${example}

The format
- First size, preset, caption and tags, one line each. Keep size and preset as they are above.
- Each line that starts with --- begins a slide. Its text goes on the lines below it.
- "--- cover" is the first slide. Write 2 or 3 covers with different hooks. They all lead into the same slides.
- "--- photo" is text on a photo, "--- color" is text on a plain color, "--- gift" shows a gift on a phone, "--- chat" shows an iMessage chat on a phone.
- Add "app" after the kind when the slide shows BirthdayWishBox, as in "--- gift app".

The rules
- ${RULES.minSlides} to ${RULES.maxSlides} slides in total, counting one cover.
- At most ${RULES.coverWords} words on a cover. It never mentions or shows BirthdayWishBox.
- At most ${RULES.slideWords} words on every other slide, and at most ${RULES.totalWords} words on one cover and all other slides together.
- BirthdayWishBox shows on slide ${RULES.appFrom} at the earliest. The cover is slide 1.
- If a slide shows BirthdayWishBox, say honestly that it is ours, on that slide or in the caption. Use words such as ${DISCLOSURES.slice(0, 5).map((d) => `"${d}"`).join(', ')}.
- Do not invent customer quotes, numbers or reviews.
- We add the photos ourselves, from Pexels, Unsplash or our own. Never suggest Pinterest.
- Plain US English that sounds like a person, not an ad.`;
}
