/** Small seeded PRNG (mulberry32). Same seed, same sequence on every device. */
export type Rng = () => number;

export function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createRng(seed: number | string): Rng {
  let state = (typeof seed === 'string' ? hashSeed(seed) : seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randomBetween = (rng: Rng, min: number, max: number) => min + (max - min) * rng();
export const randomInt = (rng: Rng, min: number, max: number) => Math.floor(randomBetween(rng, min, max + 1));
export const pick = <T,>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length) % items.length];

/** UTC calendar day, e.g. 2026-12-10. */
export const utcDay = (time = Date.now()) => new Date(time).toISOString().slice(0, 10);
