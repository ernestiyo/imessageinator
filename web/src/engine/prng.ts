/** Small seeded random generator (mulberry32). Same seed, same sequence, everywhere. */
export interface Rng { next(): number; range(min: number, max: number): number; chance(p: number): boolean }

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (min, max) => min + (max - min) * next(), chance: (p) => next() < p };
}

/** Mixes text into a seed, so editing one message does not change how the others are typed. */
export function mixSeed(seed: number, text: string): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

export const newSeed = (): number => Math.floor(Math.random() * 0xffffffff);
