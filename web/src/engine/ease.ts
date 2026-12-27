export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, p: number): number => a + (b - a) * p;
export const easeOut = (p: number): number => 1 - (1 - clamp01(p)) ** 3;
export const easeInOut = (p: number): number => {
  const x = clamp01(p);
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
};
/** Critically damped spring shape, close to iOS's default move. Reaches exactly 1 at p = 1. */
export const spring = (p: number): number => {
  const x = clamp01(p);
  const k = 7.5;
  const end = 1 - (1 + k) * Math.exp(-k);
  return (1 - (1 + k * x) * Math.exp(-k * x)) / end;
};
/** Spring with a small overshoot, for things that pop in. */
export const pop = (p: number): number => {
  const x = clamp01(p);
  if (x === 1) return 1;
  return 1 - Math.exp(-6 * x) * Math.cos(5.2 * x) * (1 - x * 0.15);
};
