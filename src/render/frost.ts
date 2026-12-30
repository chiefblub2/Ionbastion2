import type { BufferGeometry } from "three";
import { type Spot, spike } from "./bodies/kit";
import { hash01 } from "./noise";
import { crag, lump } from "./rock";
import type { Pieces } from "./scenery";
import { type Finish, Parts, cyl, gem, limb, turned } from "./surface";

/** What stands in the Frozen Reach: snow on dark rock, clear ice, and pines that died in it. */
const SNOW: Finish = { color: 0xc3d1df, rough: 0.8, skin: "soil", grain: 1.2 };
const ROCK: Finish = { color: 0x4a5666, rough: 0.9, skin: "rock" };
const ICE: Finish = { color: 0x8fb9dc, rough: 0.12 };
const CLEAR: Finish = { color: 0xb9d8ee, rough: 0.1 };
const BARK: Finish = { color: 0x2e2a2c, rough: 0.92, skin: "crust" };
const NEEDLES: Finish = { color: 0x25383f, rough: 0.9, skin: "moss", grain: 2 };

/** Boulders under a cap of snow. */
const boulders = (seed: number, fine = 5) =>
  new Parts()
    .add(lump(seed, fine), ROCK, { at: [0, 0.15, 0], scale: [0.45, 0.4, 0.4] })
    .add(lump(seed + 9, fine - 1), SNOW, { at: [0, 0.31, -0.01], scale: [0.4, 0.23, 0.36] })
    .add(lump(seed + 3, fine - 2), { ...ROCK, color: 0x5b6879 }, { at: [0.29, 0.05, 0.2], scale: [0.22, 0.2, 0.2], rot: [0.3, 1, 0] })
    .add(lump(seed + 4, fine - 2), SNOW, { at: [0.29, 0.14, 0.19], scale: [0.18, 0.1, 0.16] })
    .add(lump(seed + 5, fine - 2), SNOW, { at: [-0.24, 0, 0.2], scale: [0.3, 0.12, 0.24] })
    .build();

/** A cluster of clear ice that grew out of the ground. */
function cluster(seed: number, far = false) {
  const p = new Parts();
  if (!far) p.add(lump(seed, 3), SNOW, { at: [0, -0.02, 0], scale: [0.42, 0.13, 0.4] });
  for (let i = 0; i < (far ? 5 : 9); i++) {
    const a = i * 2.4 + seed;
    const r = i ? 0.09 + (i % 3) * 0.075 : 0;
    const high = i ? 0.24 + hash01(i, seed, 210) * 0.38 : 0.86;
    p.add(spike([Math.cos(a) * r, -0.06, Math.sin(a) * r], [Math.cos(a) * r * 2.5, high, Math.sin(a) * r * 2.5], i ? 0.075 : 0.13, 6, i + seed), i % 2 ? CLEAR : ICE);
  }
  return p.build();
}

/** A dead pine; every tier of branches bends under its snow. */
function pine(seed: number, far = false) {
  const p = new Parts();
  const r = (k: number, i = 0) => hash01(seed + 211, k, i);
  const tall = 1.7 + r(1) * 0.5;
  const lean = (r(2) - 0.5) * 0.2;
  const x = (t: number) => lean * t * t;
  p.add(limb([[0, -0.15, 0], [x(0.5), tall * 0.5, 0], [x(1), tall, 0]], 0.1, 0.02, far ? 4 : 6, far ? 2 : 6), BARK);
  const tiers = far ? 4 : 6;
  for (let k = 0; k < tiers; k++) {
    const t = 0.24 + (k / tiers) * 0.72;
    const reach = (1 - t) * 0.72 + 0.1;
    const y = tall * t;
    if (far) {
      p.add(cyl(0.02, reach, 0.34, 6), NEEDLES, { at: [x(t), y + 0.08, 0] }).add(cyl(0.02, reach * 0.86, 0.26, 6), SNOW, { at: [x(t), y + 0.16, 0] });
      continue;
    }
    const arms = 6 + ((k + seed) % 2);
    for (let i = 0; i < arms; i++) {
      if (r(3, k * 9 + i) < 0.1) continue;
      const a = (i / arms) * 6.283 + k * 0.7 + seed;
      const long = reach * (0.8 + r(4, k * 9 + i) * 0.35);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const at = (d: number, up: number): Spot => [x(t) + c * long * d, y + up, s * long * d];
      p.add(limb([at(0, 0.1), at(0.5, 0.03), at(1, -0.1 - long * 0.12)], 0.085 * (1.2 - t * 0.6), 0.02, 4, 4), NEEDLES);
      p.add(limb([at(0.12, 0.145), at(0.52, 0.085), at(0.9, -0.03 - long * 0.1)], 0.07 * (1.2 - t * 0.6), 0.025, 5, 4), SNOW, { scale: [1, 1, 1] });
    }
  }
  p.add(spike([x(1), tall - 0.12, 0], [x(1), tall + 0.18, 0], 0.05, 5, seed), SNOW);
  if (!far) p.add(lump(seed, 3), SNOW, { at: [0, -0.03, 0], scale: [0.36, 0.14, 0.34] });
  return p.build();
}

/** Tall blades of old ice with snow in their lee. */
function spires(seed: number, far = false) {
  const p = new Parts();
  for (let i = 0; i < (far ? 3 : 6); i++) {
    const a = i * 2.1 + seed;
    const r = i ? 0.24 : 0;
    const high = [1.95, 1.2, 0.95, 0.75, 0.6, 0.5][i];
    p.add(
      spike([Math.cos(a) * r, -0.15, Math.sin(a) * r], [Math.cos(a) * r * 1.7 + 0.16, high, Math.sin(a) * r * 1.7 + 0.05], [0.25, 0.18, 0.16, 0.14, 0.12, 0.1][i], 6, i * 1.9 + seed),
      i % 2 ? CLEAR : ICE
    );
  }
  if (!far) for (let i = 0; i < 3; i++) p.add(lump(seed + i, 3), SNOW, { at: [Math.cos(i * 2.1) * 0.3, 0.01, Math.sin(i * 2.1) * 0.3], scale: [0.34 - i * 0.05, 0.16, 0.28] });
  return p.build();
}

/** Supply drums the cold has welded together. */
function drums() {
  const p = new Parts();
  const paint: Finish = { color: 0x9a5a34, metal: 0.3, rough: 0.6, skin: "paint" };
  const steel: Finish = { color: 0x4d5a66, metal: 0.7, rough: 0.5, skin: "metal" };
  const drum: [number, number][] = [[0, 0], [0.12, 0], [0.125, 0.02], [0.115, 0.04], [0.115, 0.13], [0.125, 0.145], [0.115, 0.16], [0.115, 0.27], [0.125, 0.285], [0.12, 0.3], [0, 0.29]];
  ([[-0.17, 0.1, 0], [0.12, 0.17, 0], [0.02, -0.15, 0]] as const).forEach(([x, z], i) => {
    p.add(turned(drum, 14), i === 1 ? steel : paint, { at: [x, 0, z], rot: [0, i, 0] });
    p.add(lump(i + 3, 3), SNOW, { at: [x, 0.3, z], scale: [0.125, 0.06, 0.125] });
  });
  p.add(turned(drum, 14), steel, { at: [0.36, 0.1, -0.12], rot: [Math.PI / 2, 0, 0.7] });
  p.add(lump(8, 4), SNOW, { at: [0.05, -0.02, 0.02], scale: [0.46, 0.13, 0.42] });
  for (let i = 0; i < 5; i++) p.add(spike([0.2 + i * 0.06, 0.1, 0.05], [0.21 + i * 0.06, -0.02, 0.05], 0.016, 4, i), CLEAR);
  return p.build();
}

function chunks(seed: number) {
  const p = new Parts();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const r = 0.08 + (i % 3) * 0.1;
    const size = 0.05 + hash01(i, seed, 212) * 0.06;
    p.add(gem(size, 0), i % 2 ? CLEAR : ICE, { at: [Math.cos(a) * r, size * 0.35, Math.sin(a) * r], rot: [a, i, 0], scale: [1.4, 0.6, 1] });
  }
  return p.build(true);
}

/** Small splinters of ice, where other lands have ferns. */
function needles() {
  const p = new Parts();
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    const r = i ? 0.05 : 0;
    p.add(spike([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r * 2.4, i ? 0.1 + (i % 2) * 0.05 : 0.22, Math.sin(a) * r * 2.4], 0.028, 5, i), i % 2 ? CLEAR : ICE);
  }
  return p.build();
}

export const createPieces = (ruin: BufferGeometry, grass: BufferGeometry): Pieces => ({
  models: [boulders(1), cluster(2), spires(1), pine(4), ruin, drums()],
  far: [boulders(1, 3), cluster(2, true), spires(1, true), pine(4, true)],
  rigid: 1,
  rubble: [chunks(5), chunks(1)],
  teeth: [crag(9, 0x5c6b7e), crag(2, 0x6d7e93)],
  grass,
  ferns: needles(),
});
