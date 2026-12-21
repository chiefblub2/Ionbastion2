import { fnv, stable } from "./hash";

/** A seeded stream of numbers in [0, 1). */
export type Rng = () => number;

/** mulberry32: small, fast and identical in every engine. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One independent stream per purpose, so drawing more in one place never shifts another. */
export const streamOf = (seed: number, ...key: (string | number)[]) => rng(fnv(stable([seed, ...key])));
