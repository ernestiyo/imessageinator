import { describe, expect, it } from 'vitest';
import { SCREEN, VIEWER } from '../src/engine/ios-metrics';
import { findQrBox } from '../src/engine/qr-box';
import { compileTimeline } from '../src/engine/timeline';
import type { Asset, Box } from '../src/model/types';
import { classicCard, mosaicCard, pixelsOf } from './cards';
import { chat, QR } from './helpers';

const short = 'https://birthdaywishbox.com/g/demo';
const cases = [short, `${short}?with=${'a-much-longer-link-'.repeat(5)}`].flatMap((link, i) => [
  { name: `Classic, ${i ? 'long' : 'short'} link`, card: classicCard(link), room: 4 },
  { name: `Mosaic, ${i ? 'long' : 'short'} link`, card: mosaicCard(link), room: 2 },
]);
const near = (a: Box, b: Box) => (['x', 'y', 'w', 'h'] as const).forEach((k) => expect(a[k], k).toBeCloseTo(b[k], 6));
const partFor = (asset: Partial<Asset>) => compileTimeline(chat([{ ...QR, qrSource: 'upload', photo: 'a' }], {
  assets: { a: { id: 'a', name: 'card.png', mime: 'image/png', dataUrl: '', w: 100, h: 100, ...asset } },
})).qr!;

describe('the QR code in an uploaded picture', () => {
  it.each(cases)('is found to the pixel: $name', ({ card }) => {
    near(findQrBox(pixelsOf(card), card.w, card.h)!, card.code);
  });
  it('is null when there is none', () => {
    expect(findQrBox(new Uint8ClampedArray(64 * 64 * 4).fill(255), 64, 64)).toBeNull();
    const { w, h, rects, code } = classicCard(short);
    const box = { w, h, code, rects: rects.filter(([, , rw]) => rw > 8) };
    expect(findQrBox(pixelsOf(box), w, h)).toBeNull();
  });
});

describe('the long-press highlight', () => {
  it.each(cases)('lies on the code and off the lid and the label edge: $name', ({ card, room }) => {
    const { photo, code } = partFor({ w: card.w, h: card.h, code: card.code });
    near({ x: (code.x - photo.x) / photo.w, y: (code.y - photo.y) / photo.h, w: code.w / photo.w, h: code.h / photo.h }, card.code);
    expect(code.w).toBeCloseTo(code.h, 6);
    // `room` is the light space around the code, in squares. The frame grows by 2.5% when it settles.
    const square = code.w / (card.code.w * (card.w / 8));
    expect(VIEWER.highlightPad + (code.w + VIEWER.highlightPad * 2) * 0.0125).toBeLessThan(square * room);
  });
  it('takes the middle when no code was found', () => {
    for (const code of [undefined, null]) {
      const part = partFor({ code });
      expect(part.code.x + part.code.w / 2).toBeCloseTo(SCREEN.w / 2);
      expect(part.code.y + part.code.h / 2).toBeCloseTo(SCREEN.h / 2);
    }
  });
});
