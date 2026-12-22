import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from "three";

const hash = (x: number, y: number, seed: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise in [0, 1); repeats every `wrap` units when given. */
export function noise2(x: number, y: number, seed = 0, wrap = 0) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const m = (v: number) => (wrap ? ((v % wrap) + wrap) % wrap : v);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const at = (i: number, j: number) => hash(m(x0 + i), m(y0 + j), seed);
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  return top + (at(0, 1) + (at(1, 1) - at(0, 1)) * fx - top) * fy;
}

export function fbm(x: number, y: number, seed = 0, octaves = 4, wrap = 0) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * f, y * f, seed + i * 17, wrap * f);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

/** Repeatable scatter in [0, 1) from integers. */
export const hash01 = (a: number, b = 0, c = 0) => hash(a, b, c + 991);

let noise: DataTexture | undefined;
/** Four independent tiling noises in one texture, sampled by the ground shader at several scales. Made once. */
export const noiseTexture = () => (noise ??= paintNoise(256));

function paintNoise(size: number) {
  const data = new Uint8Array(size * size * 4);
  const cells = 8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells;
      const v = (y / size) * cells;
      const i = (y * size + x) * 4;
      data[i] = fbm(u, v, 1, 5, cells) * 255;
      data[i + 1] = fbm(u, v, 2, 5, cells) * 255;
      // Ridged: thin bright lines, used for veins and cracks.
      data[i + 2] = (1 - Math.abs(fbm(u, v, 3, 3, cells) * 2 - 1)) ** 6 * 255;
      data[i + 3] = fbm(u * 2, v * 2, 4, 4, cells * 2) * 255;
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
