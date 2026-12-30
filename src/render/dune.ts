import type { BufferGeometry } from "three";
import { hash01 } from "./noise";
import { crag, lump } from "./rock";
import type { Pieces } from "./scenery";
import { type Finish, Parts, box, cyl, limb, turned } from "./surface";

/** What stands in the Sunken Dunes: worn sandstone, bones of something huge, and halls that were here before the colony. */
const SAND: Finish = { color: 0xb8925c, rough: 0.92, skin: "soil", grain: 1.2 };
const STONE: Finish = { color: 0xa87848, rough: 0.9, skin: "rock" };
const RED: Finish = { color: 0x8a5836, rough: 0.9, skin: "rock" };
const HEWN: Finish = { color: 0xb49a72, rough: 0.85, skin: "concrete" };
const BONE: Finish = { color: 0xd8c8a4, rough: 0.65, skin: "chitin" };

const boulders = (seed: number, fine = 5) =>
  new Parts()
    .add(lump(seed, fine), STONE, { at: [0, 0.14, 0], scale: [0.46, 0.36, 0.4] })
    .add(lump(seed + 3, fine - 2), RED, { at: [0.27, 0.05, 0.2], scale: [0.22, 0.2, 0.2], rot: [0.3, 1, 0] })
    .add(lump(seed + 5, fine - 2), SAND, { at: [-0.22, -0.02, 0.2], scale: [0.36, 0.12, 0.28] })
    .build();

/** Wind has worn the soft layers away: a pile of plates on a thin neck. */
function hoodoo(seed: number, far = false) {
  const p = new Parts();
  const tall = seed % 2 ? 1.75 : 1.4;
  const layers = far ? 5 : 9;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const wide = 0.32 - 0.17 * Math.sin(t * 2.6) + (t > 0.85 ? 0.13 : 0) + (hash01(i, seed, 220) - 0.5) * 0.08;
    p.add(lump(seed + i * 3, far ? 1 : 3), i % 2 ? RED : STONE, {
      at: [Math.sin(i * 1.3 + seed) * 0.04, t * tall, Math.cos(i * 1.7) * 0.04],
      scale: [wide, (tall / layers) * 0.78, wide * 0.92],
      rot: [0, i * 1.4, 0],
    });
  }
  if (!far) p.add(lump(seed + 40, 3), SAND, { at: [0.05, -0.04, 0], scale: [0.55, 0.16, 0.5] });
  return p.build();
}

/** Ribs of a giant, half buried. */
function ribs(seed: number, far = false) {
  const p = new Parts();
  if (!far) p.add(lump(seed, 3), SAND, { at: [0, -0.05, 0], scale: [0.62, 0.14, 0.44] });
  for (let i = 0; i < 4; i++) {
    const x = -0.42 + i * 0.28;
    const high = [1.05, 1.5, 1.4, 0.9][i];
    for (const side of [-1, 1]) {
      if (i === 3 && side > 0) continue;
      p.add(limb([[x, -0.15, side * 0.4], [x + 0.04, high * 0.55, side * 0.52], [x + 0.02, high * 0.95, side * 0.28], [x - 0.03, high, side * 0.04]], 0.075, 0.022, far ? 4 : 7, far ? 4 : 10), BONE);
    }
  }
  return p.build();
}

/** Columns of a sunken hall, one of them fallen. */
function columns(seed: number, far = false) {
  const p = new Parts();
  const drum = (r: number): [number, number][] => [[r * 1.25, 0], [r * 1.25, 0.06], [r, 0.1], [r * 0.94, 0.5]];
  ([[-0.24, -0.16, 0.62], [0.24, -0.18, 0.95], [-0.2, 0.24, 0.36]] as const).forEach(([x, z, h], i) => {
    p.add(turned(drum(0.13), far ? 7 : 14), HEWN, { at: [x, -0.02, z] });
    p.add(cyl(0.12, 0.123, h, far ? 7 : 14), HEWN, { at: [x, 0.36 + h / 2 - 0.3, z] });
    if (!far) p.add(lump(seed + i, 3), HEWN, { at: [x, 0.06 + h, z], scale: [0.125, 0.07, 0.125] });
  });
  if (!far) {
    p.add(cyl(0.115, 0.12, 0.6, 14), HEWN, { at: [0.22, 0.08, 0.26], rot: [1.57, 0.12, 1.1] });
    p.add(box(0.72, 0.1, 0.2, 0.02), HEWN, { at: [0.02, 0.95, -0.17], rot: [0, 0.03, 0.34] });
    p.add(lump(seed + 9, 3), SAND, { at: [0, -0.03, 0.02], scale: [0.55, 0.12, 0.45] });
  }
  return p.build();
}

/** Clay jars and a broken slab with an inlay. */
function jars() {
  const p = new Parts();
  const clay: Finish = { color: 0x9a5c38, rough: 0.8, skin: "soil" };
  const jar: [number, number][] = [[0.05, 0], [0.12, 0.08], [0.14, 0.18], [0.1, 0.28], [0.06, 0.32], [0.08, 0.37], [0.06, 0.37], [0.04, 0.3], [0, 0.28]];
  p.add(turned(jar, 14), clay, { at: [-0.2, 0, 0.08] });
  p.add(turned(jar, 14), { ...clay, color: 0xb07a4c }, { at: [0.06, -0.03, -0.2], scale: 1.25 });
  p.add(turned(jar, 14), clay, { at: [0.12, 0.09, 0.22], rot: [1.4, 0, 0.7], scale: 0.9 });
  p.add(box(0.38, 0.46, 0.08, 0.02), HEWN, { at: [0.3, 0.17, 0], rot: [0.25, 0.9, 0.15] });
  p.add(box(0.2, 0.03, 0.09, 0.008), { color: 0xffb648, metal: 0.4, rough: 0.35, glow: 0.8 }, { at: [0.3, 0.22, 0], rot: [0.25, 0.9, 0.15] });
  p.add(lump(5, 3), SAND, { at: [0, -0.03, 0], scale: [0.45, 0.11, 0.42] });
  return p.build();
}

function shards(seed: number) {
  const p = new Parts();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const r = 0.08 + (i % 3) * 0.1;
    const size = 0.045 + hash01(i, seed, 221) * 0.05;
    p.add(lump(seed + i, 1), i % 3 ? STONE : HEWN, { at: [Math.cos(a) * r, size * 0.3, Math.sin(a) * r], scale: [size * 1.4, size * 0.8, size] });
  }
  return p.build();
}

/** A dry thorn bush. */
function thorns() {
  const p = new Parts();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.1 + (i % 3) * 0.05;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.add(
      limb([[0, 0, 0], [c * r * 0.6, 0.1 + (i % 4) * 0.03, s * r * 0.6], [c * r * 1.3, 0.13 + (i % 4) * 0.045, s * r * 1.3]], 0.012, 0.002, 3, 3),
      { color: i % 2 ? 0x6b5236 : 0x8a6d48, rough: 0.9 }
    );
  }
  return p.build();
}

export const createPieces = (ruin: BufferGeometry, grass: BufferGeometry): Pieces => ({
  models: [boulders(1), columns(2), ribs(1), hoodoo(4), ruin, jars()],
  far: [boulders(1, 3), columns(2, true), ribs(1, true), hoodoo(4, true)],
  rigid: 2,
  rubble: [shards(5), shards(1)],
  teeth: [crag(9, 0x96683e), crag(2, 0xa87c50)],
  grass,
  ferns: thorns(),
});
