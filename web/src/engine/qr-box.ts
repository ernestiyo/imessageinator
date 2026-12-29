import type { Box } from '../model/types';

/** One of the three big squares in the corners of a QR code: its outer edges in pixels, right and bottom exclusive. */
interface Corner { left: number; top: number; right: number; bottom: number }

/** Every dark-light-dark-light-dark stretch of a line with the 1:1:3:1:1 proportions of such a square. */
function squaresAlong(dark: (i: number) => boolean, length: number): { from: number; to: number }[] {
  const edges = [0];
  for (let i = 1; i < length; i++) if (dark(i) !== dark(i - 1)) edges.push(i);
  edges.push(length);
  const found: { from: number; to: number }[] = [];
  for (let e = dark(0) ? 0 : 1; e + 5 < edges.length; e += 2) {
    const from = edges[e]!;
    const to = edges[e + 5]!;
    const unit = (to - from) / 7;
    if (unit >= 1 && [1, 1, 3, 1, 1].every((n, i) => Math.abs(edges[e + i + 1]! - edges[e + i]! - n * unit) <= unit * 0.5)) found.push({ from, to });
  }
  return found;
}

/**
 * Where the QR code sits in RGBA pixels, without the light space around it, as fractions of the picture. Null when
 * there is none. It looks for an upright code, as on the Classic and Mosaic pictures that BirthdayWishBox saves.
 */
export function findQrBox(data: Uint8ClampedArray, w: number, h: number): Box | null {
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < dark.length; i++) {
    const p = i * 4;
    const darkness = 255 - (0.2126 * data[p]! + 0.7152 * data[p + 1]! + 0.0722 * data[p + 2]!);
    // Mosaic is transparent between its squares, which counts as light.
    dark[i] = (darkness * data[p + 3]!) / 255 > 127 ? 1 : 0;
  }

  const corners: Corner[] = [];
  for (let y = 0; y < h; y++) {
    for (const { from: left, to: right } of squaresAlong((x) => dark[y * w + x] === 1, w)) {
      if (corners.some((c) => y < c.bottom && left < c.right && right > c.left)) continue;
      const x = (left + right) >> 1;
      const down = squaresAlong((v) => dark[v * w + x] === 1, h).find((s) => y >= s.from && y < s.to);
      if (down && Math.abs(down.to - down.from - (right - left)) <= (right - left) / 7) corners.push({ left, right, top: down.from, bottom: down.to });
    }
  }

  // The code is the largest upright square with one of them at the top left, top right and bottom left.
  let best: Corner | null = null;
  for (const a of corners) {
    const size = a.right - a.left;
    const near = (p: number, q: number) => Math.abs(p - q) <= size / 7;
    for (const b of corners) {
      if (b.left < a.right || !near(b.top, a.top) || !near(b.right - b.left, size)) continue;
      for (const c of corners) {
        if (c.top < a.bottom || !near(c.left, a.left) || !near(c.right - c.left, size) || !near(b.right - a.left, c.bottom - a.top)) continue;
        if (!best || b.right - a.left > best.right - best.left) best = { left: a.left, top: a.top, right: b.right, bottom: c.bottom };
      }
    }
  }
  return best && { x: best.left / w, y: best.top / h, w: (best.right - best.left) / w, h: (best.bottom - best.top) / h };
}
