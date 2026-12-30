import { describe, expect, it } from 'vitest';
import { captionFile, captionText, planFiles } from '../src/export/slides';
import { makeSlide, sampleSlideshow } from '../src/slides/defaults';
import type { SlideshowProject } from '../src/slides/types';

const project = (patch: Partial<SlideshowProject> = {}): SlideshowProject => ({ ...sampleSlideshow(), ...patch });

describe('the ZIP', () => {
  it('has one folder per cover, each with that cover and the same body', () => {
    const files = planFiles(project());
    expect(files).toHaveLength(2 * 7);
    expect(files.slice(0, 7).map((f) => f.path)).toEqual(['01', '02', '03', '04', '05', '06', '07'].map((n) => `hook-a/${n}.jpg`));
    expect(files.slice(7).map((f) => f.path)).toEqual(['01', '02', '03', '04', '05', '06', '07'].map((n) => `hook-b/${n}.jpg`));
    expect([files[0]!.ref, files[7]!.ref]).toEqual([{ in: 'covers', at: 0 }, { in: 'covers', at: 1 }]);
    expect(files.slice(1, 7).map((f) => f.ref)).toEqual(files.slice(8).map((f) => f.ref));
  });
  it('holds PNG files when that is chosen, and a cover alone when there is no body', () => {
    const p = project({ slides: [], covers: [makeSlide()], output: { format: 'png', quality: 0.92 } });
    expect(planFiles(p).map((f) => f.path)).toEqual(['hook-a/01.png']);
  });
});

describe('caption.txt', () => {
  const plain = project({ caption: ' save this \n', hashtags: 'gifts, #him', slides: [makeSlide()] });
  it('has the caption and the hashtags', () => {
    expect(captionText(plain)).toBe('save this\n\n#gifts #him');
    expect(captionFile(plain)).toBe('save this\n\n#gifts #him\n');
    expect(captionText({ ...plain, caption: '' })).toBe('#gifts #him');
  });
  it('reminds of the disclosure when a slide or a cover shows the app, but not in the text to copy', () => {
    for (const p of [{ ...plain, slides: [makeSlide({ app: true })] }, { ...plain, covers: [makeSlide({ app: true })] }]) {
      expect(captionFile(p)).toMatch(/^save this\n\n#gifts #him\n\n\n-+ Not part of the caption -+\n[\s\S]*disclosing commercial content/);
      expect(captionText(p)).toBe('save this\n\n#gifts #him');
    }
  });
});
