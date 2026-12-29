import QRCode from 'qrcode';
import type { Box } from '../src/model/types';

/**
 * Stand-ins for the two pictures BirthdayWishBox saves, with the demo link. Real ones open somebody's gift, so none is
 * kept here. A card is a list of filled rectangles, so unit tests and the browser can both draw it.
 */
export interface Card { w: number; h: number; rects: [x: number, y: number, w: number, h: number, color: string][]; /** Where the code was drawn. */ code: Box }

const PX = 8;
const card = (cols: number, rows: number, left: number, top: number, n: number, cells: Card['rects']): Card => ({
  w: cols * PX, h: rows * PX,
  rects: cells.map(([x, y, w, h, color]) => [x * PX, y * PX, w * PX, h * PX, color]),
  code: { x: left / cols, y: top / rows, w: n / cols, h: n / rows },
});
function squares(link: string) {
  const { modules } = QRCode.create(link, { errorCorrectionLevel: 'H' });
  const on: [number, number][] = [];
  for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) on.push([x, y]);
  return { n: modules.size, on };
}

/** The code on a label on the front of a wine red box, with a lid, a ribbon and a bow, and a name below. */
export function classicCard(link: string): Card {
  const { n, on } = squares(link);
  const [left, top] = [24, 46];
  const mid = left + n / 2;
  return card(n + 48, n + 76, left, top, n, [
    [0, 0, n + 48, n + 76, '#F6EFE3'],
    [left - 9, top - 10, n + 18, n + 20, '#7A1E3A'], [left - 12, top - 21, n + 24, 11, '#7A1E3A'],
    [mid - 4, top - 21, 8, n + 31, '#FFD54A'], [mid - 16, top - 33, 32, 12, '#FFD54A'],
    [left - 5, top - 5, n + 10, n + 10, '#2E1620'], [left - 4, top - 4, n + 8, n + 8, '#FFFDF6'],
    ...on.map(([x, y]): Card['rects'][number] => [left + x, top + y, 1, 1, '#2E1620']),
    [mid - 12, top + n + 17, 24, 5, '#2E1620'],
  ]);
}

/** The code itself is the front of the box, blue with a dark ribbon, on a transparent ground. The lid is 2 squares above it. */
export function mosaicCard(link: string): Card {
  const { n, on } = squares(link);
  const [left, top] = [6, 19];
  const ribbon = (n - 5) / 2;
  const color = (x: number) => (x >= ribbon && x < ribbon + 5 ? '#14102B' : '#3B5BFF');
  const lid = Array.from({ length: (n + 4) * 6 }, (_, i) => [(i % (n + 4)) - 2, Math.floor(i / (n + 4))] as const)
    .filter(([x, y]) => y === 0 || y === 5 || x === -2 || x === n + 1 || (x * 7 + y * 13 + x * y) % 5 < 2);
  return card(n + 12, n + 23, left, top, n, [
    [left + ribbon - 7, 4, 7, 7, '#14102B'], [left + ribbon + 5, 4, 7, 7, '#14102B'], [left + ribbon, 7, 5, 4, '#14102B'],
    ...lid.map(([x, y]): Card['rects'][number] => [left + x, top - 8 + y, 1, 1, color(x)]),
    ...on.map(([x, y]): Card['rects'][number] => [left + x, top + y, 1, 1, color(x)]),
  ]);
}

export function pixelsOf({ w, h, rects }: Card): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (const [x, y, rw, rh, color] of rects) {
    const rgba = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).concat(255);
    for (let v = y; v < y + rh; v++) for (let u = x; u < x + rw; u++) data.set(rgba, (v * w + u) * 4);
  }
  return data;
}
