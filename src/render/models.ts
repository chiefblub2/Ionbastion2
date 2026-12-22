import { Group, Mesh } from "three";
import type { Genome, TowerKind } from "../sim/types";
import { ACID, COPPER, DARK, EMBER, FROST, ION, LAMP, ORANGE, PAINT, STEEL, VOLT } from "./palette";
import { shared } from "./shared";
import { Parts, SOLID, TISSUE, ball, box, cyl, limb, plate, ring, slab, turned } from "./surface";
import { growth } from "./xeno";

/** A tower or drill in the scene. `head` turns, `barrel` pitches and recoils, `muzzle` is the tip in barrel space. */
export interface Model {
  root: Group;
  head: Group;
  barrel: Group;
  /** Distance of the muzzle from the barrel's pivot, and the resting pitch. */
  muzzle: number;
  pitch: number;
  /** How far the barrel kicks back. */
  recoil: number;
}

type Geometry = ReturnType<Parts["build"]>;
interface Design {
  base: Geometry;
  head: Geometry;
  barrel: Geometry;
  headY: number;
  barrelAt: [number, number, number];
  muzzle: number;
  pitch: number;
  recoil: number;
}

/** The trim only the fourth level carries. */
const GILT = { color: 0xe0b45a, metal: 0.95, rough: 0.28 };

function foundation(p: Parts, sides: number, level: number, light = ION) {
  p.add(plate(0.47, 0.08, sides, 0.025), DARK);
  p.add(plate(0.41, 0.07, sides, 0.02), STEEL, { at: [0, 0.07, 0] });
  p.around(sides, box(0.05, 0.06, 0.13, 0.012), ORANGE, { radius: 0.4, at: [0, 0.07, 0] });
  // The fourth level stands on armoured feet round a ring of light.
  if (level > 3) {
    p.add(ring(0.445, 0.013, 36), light, { at: [0, 0.075, 0] });
    p.around(4, slab([[0.36, 0.02], [0.53, 0.02], [0.5, 0.12], [0.4, 0.21], [0.35, 0.19]], 0.13, 0.02), GILT, { radius: 0, start: Math.PI / 4 });
  }
  // One lamp per level on the front edge.
  for (let i = 0; i < level; i++) p.add(box(0.06, 0.022, 0.03, 0.006), light, { at: [(i - (level - 1) / 2) * 0.1, 0.145, 0.345] });
}

function railgun(level: number): Design {
  const base = new Parts();
  foundation(base, 6, level);
  base.add(turned([[0.27, 0.12], [0.25, 0.2], [0.17, 0.27], [0.16, 0.4], [0.2, 0.44], [0.2, 0.48], [0, 0.48]], 20), DARK);
  base.add(ring(0.185, 0.014, 28), ION, { at: [0, 0.37, 0] });
  base.around(3, box(0.05, 0.24, 0.07, 0.015), STEEL, { radius: 0.2, at: [0, 0.27, 0], rot: [0, 0, 0.35] });

  const head = new Parts();
  head.add(cyl(0.19, 0.21, 0.06, 24), STEEL, { at: [0, 0.03, 0] });
  // Two armoured cheeks hold the barrel between them.
  for (const side of [-1, 1]) {
    head.add(slab([[-0.24, 0.05], [0.12, 0.05], [0.24, 0.13], [0.16, 0.29], [-0.14, 0.33], [-0.28, 0.2]], 0.09, 0.02), PAINT, { at: [0, 0, side * 0.155] });
    head.add(slab([[-0.17, 0.1], [0.07, 0.1], [0.14, 0.15], [0.09, 0.23], [-0.1, 0.26]], 0.03, 0.008), ORANGE, { at: [0, 0, side * 0.21] });
    head.add(cyl(0.045, 0.045, 0.05, 14), DARK, { at: [0.02, 0.19, side * 0.22], rot: [Math.PI / 2, 0, 0] });
    if (level > 1) {
      head.add(cyl(0.05, 0.05, 0.26, 14), COPPER, { at: [-0.18, 0.2, side * 0.25], rot: [0, 0, Math.PI / 2] });
      head.add(cyl(0.054, 0.054, 0.03, 14), ION, { at: [-0.18, 0.2, side * 0.25], rot: [0, 0, Math.PI / 2] });
    }
    if (level > 2) head.add(slab([[-0.34, 0.28], [-0.1, 0.33], [-0.2, 0.52], [-0.36, 0.5]], 0.03, 0.01), PAINT, { at: [0, 0, side * 0.16], rot: [side * 0.25, 0, 0] });
    if (level > 3) {
      head.add(slab([[0.02, 0.27], [0.2, 0.22], [0.34, 0.3], [0.1, 0.38]], 0.035, 0.01), GILT, { at: [0, 0, side * 0.17], rot: [side * 0.2, 0, 0] });
      head.add(ball(0.05, 12), ION, { at: [-0.36, 0.2, side * 0.25] });
    }
  }
  head.add(box(0.2, 0.12, 0.2, 0.03), DARK, { at: [-0.22, 0.13, 0] });

  const length = 0.62 + level * 0.09;
  const barrel = new Parts();
  barrel.add(box(0.34, 0.15, 0.13, 0.03), DARK, { at: [-0.04, 0, 0] });
  for (const y of [-1, 1]) {
    barrel.add(slab([[0, 0], [length, 0.012], [length - 0.05, 0.05], [0.12, 0.066], [0, 0.066]], 0.075, 0.012), STEEL, { at: [0.08, y > 0 ? 0.026 : -0.026, 0], scale: [1, y, 1] });
  }
  barrel.add(box(length - 0.06, 0.02, 0.024, 0.006), ION, { at: [0.08 + length / 2 - 0.02, 0, 0] });
  if (level > 3) for (const side of [-1, 1]) {
    barrel.add(slab([[0, 0], [length - 0.1, 0.01], [length - 0.2, 0.05], [0, 0.06]], 0.03, 0.008), GILT, { at: [0.1, -0.02, side * 0.085] });
    barrel.add(box(length - 0.25, 0.012, 0.012, 0.004), ION, { at: [0.05 + length / 2, 0.03, side * 0.107] });
  }
  for (let i = 0; i < 1 + level; i++) barrel.add(box(0.045, 0.17, 0.12, 0.018), i % 2 ? COPPER : DARK, { at: [0.2 + (i * (length - 0.2)) / (1 + level), 0, 0] });
  return { base: base.build(), head: head.build(), barrel: barrel.build(), headY: 0.47, barrelAt: [0, 0.19, 0], muzzle: 0.08 + length, pitch: 0, recoil: 0.12 };
}

function mortar(level: number): Design {
  const base = new Parts();
  foundation(base, 8, level, EMBER);
  base.around(4, slab([[0.12, 0.1], [0.44, 0.06], [0.46, 0.13], [0.3, 0.24], [0.14, 0.3]], 0.13, 0.02), PAINT, { radius: 0, start: Math.PI / 4 });
  base.around(4, box(0.05, 0.07, 0.135, 0.012), ORANGE, { radius: 0.36, at: [0, 0.15, 0], rot: [0, 0, 0.6], start: Math.PI / 4 });
  base.add(turned([[0.27, 0.12], [0.27, 0.26], [0.23, 0.3], [0, 0.3]], 24), DARK);

  const head = new Parts();
  head.add(cyl(0.24, 0.26, 0.09, 24), STEEL, { at: [0, 0.045, 0] });
  head.add(ring(0.245, 0.012, 32), EMBER, { at: [0, 0.095, 0] });
  for (const side of [-1, 1]) {
    head.add(slab([[-0.2, 0.06], [0.17, 0.06], [0.1, 0.3], [-0.04, 0.38], [-0.16, 0.3]], 0.08, 0.02), PAINT, { at: [0, 0, side * 0.21] });
    head.add(cyl(0.075, 0.075, 0.05, 18), DARK, { at: [-0.02, 0.25, side * 0.26], rot: [Math.PI / 2, 0, 0] });
    head.add(cyl(0.035, 0.035, 0.06, 12), ORANGE, { at: [-0.02, 0.25, side * 0.27], rot: [Math.PI / 2, 0, 0] });
  }
  head.add(box(0.16, 0.18, 0.28, 0.03), DARK, { at: [-0.2, 0.14, 0] });
  if (level > 1) {
    for (const z of [-0.09, 0, 0.09]) head.add(turned([[0, 0.2], [0.02, 0.17], [0.036, 0.1], [0.036, 0], [0, 0]], 12), COPPER, { at: [-0.23, 0.2, z] });
  }

  if (level > 3) for (const side of [-1, 1]) {
    head.add(box(0.26, 0.24, 0.1, 0.025), GILT, { at: [-0.14, 0.18, side * 0.34] });
    for (const x of [-0.21, -0.14, -0.07]) head.add(turned([[0, 0.16], [0.02, 0.13], [0.033, 0.07], [0.033, 0], [0, 0]], 10), COPPER, { at: [x, 0.29, side * 0.34] });
  }

  const wide = 0.125 + level * 0.012;
  const length = 0.44 + level * 0.04;
  const barrel = new Parts();
  barrel.add(turned([[0, -0.16], [wide * 0.9, -0.14], [wide * 1.12, -0.05], [wide * 1.12, 0.08], [wide, 0.12], [wide * 0.94, length - 0.1], [wide * 1.14, length - 0.08], [wide * 1.14, length], [wide * 0.78, length], [wide * 0.74, length - 0.18], [0, length - 0.2]], 24), STEEL, { rot: [0, 0, -Math.PI / 2] });
  barrel.add(cyl(wide * 0.72, wide * 0.72, 0.01, 20), { ...EMBER, glow: 1.5 }, { at: [length - 0.17, 0, 0], rot: [0, 0, Math.PI / 2] });
  for (let i = 0; i < level; i++) barrel.add(cyl(wide * 1.09, wide * 1.09, 0.028, 24), i % 2 ? COPPER : ORANGE, { at: [0.16 + i * 0.075, 0, 0], rot: [0, 0, Math.PI / 2] });
  if (level > 3) barrel.add(ring(wide * 1.2, 0.022, 28), GILT, { at: [length - 0.03, 0, 0], rot: [0, Math.PI / 2, 0] });
  if (level > 2) for (const side of [-1, 1]) barrel.add(cyl(0.022, 0.022, length * 0.7, 10), DARK, { at: [0.16, 0.02, side * wide * 1.25], rot: [0, 0, Math.PI / 2] });
  return { base: base.build(), head: head.build(), barrel: barrel.build(), headY: 0.29, barrelAt: [-0.02, 0.25, 0], muzzle: length, pitch: 0.98, recoil: 0.1 };
}

/** A stack of coils under a charged globe. Nothing turns: lightning leaves from the top. */
function arc(level: number): Design {
  const base = new Parts();
  foundation(base, 6, level, VOLT);
  base.add(turned([[0.27, 0.12], [0.27, 0.2], [0.2, 0.26], [0, 0.26]], 24), DARK);
  const h = 0.4 + level * 0.09;
  base.around(3, slab([[0.27, 0.14], [0.35, 0.14], [0.2, h + 0.16], [0.14, h + 0.16]], 0.06, 0.014), PAINT, { radius: 0, start: 0.5 });
  base.around(3, box(0.03, 0.12, 0.065, 0.01), ORANGE, { radius: 0.295, at: [0, 0.3, 0], rot: [0, 0, 0.32], start: 0.5 });
  base.add(cyl(0.05, 0.08, h, 16), DARK, { at: [0, 0.26 + h / 2, 0] });
  const coils = 3 + level;
  for (let i = 0; i < coils; i++) base.add(ring(0.145 - (i / coils) * 0.055, 0.022, 24), COPPER, { at: [0, 0.32 + (i * (h - 0.1)) / (coils - 1), 0] });
  if (level > 1) base.around(3, cyl(0.04, 0.05, 0.2, 12), DARK, { radius: 0.3, at: [0, 0.24, 0], start: 1.55 });
  if (level > 1) base.around(3, ball(0.045, 12), VOLT, { radius: 0.3, at: [0, 0.37, 0], start: 1.55 });

  const head = new Parts();
  head.add(turned([[0.06, -0.04], [0.13, -0.02], [0.13, 0.02], [0, 0.03]], 20), STEEL);
  head.add(ball(0.1 + level * 0.014, 20), VOLT, { at: [0, 0.12, 0] });
  if (level > 2) head.around(5, limb([[0.12, 0, 0], [0.2, 0.08, 0], [0.19, 0.2, 0]], 0.018, 0.006, 6, 6), COPPER, { radius: 0 });
  if (level > 3) {
    head.add(ring(0.26, 0.016, 36), GILT, { at: [0, 0.12, 0], rot: [-0.4, 0, 0.3] });
    head.around(3, ball(0.045, 12), VOLT, { radius: 0.27, at: [0, 0.12, 0] });
  }
  head.add(ring(0.15 + level * 0.012, 0.012, 28), STEEL, { at: [0, 0.12, 0], rot: [0.5, 0, 0] });
  const barrel = new Parts().add(cyl(0.012, 0.012, 0.06, 6), STEEL);
  return { base: base.build(), head: head.build(), barrel: barrel.build(), headY: 0.27 + h, barrelAt: [0, 0.14, 0], muzzle: 0.02, pitch: 0, recoil: 0 };
}

/** Glass tanks of acid and a stubby nozzle. */
function acid(level: number): Design {
  const base = new Parts();
  foundation(base, 8, level, ACID);
  base.add(turned([[0.25, 0.12], [0.25, 0.24], [0.2, 0.28], [0, 0.28]], 24), DARK);
  base.around(4, box(0.09, 0.09, 0.1, 0.02), PAINT, { radius: 0.27, at: [0, 0.18, 0], start: Math.PI / 4 });

  const head = new Parts();
  head.add(cyl(0.2, 0.22, 0.07, 24), STEEL, { at: [0, 0.035, 0] });
  head.add(slab([[-0.08, 0.06], [0.2, 0.06], [0.22, 0.16], [0.12, 0.27], [-0.08, 0.27]], 0.2, 0.025), PAINT);
  head.add(box(0.12, 0.05, 0.205, 0.012), ORANGE, { at: [0.08, 0.12, 0] });
  const tank = (x: number, z: number, r: number, h: number) => {
    head.add(cyl(r, r, h, 18), ACID, { at: [x, 0.09 + h / 2, z] });
    head.add(turned([[r * 1.12, 0], [r * 1.12, 0.03], [r * 0.7, 0.07], [0, 0.075]], 18), DARK, { at: [x, 0.09 + h, z] });
    head.add(cyl(r * 1.14, r * 1.14, 0.04, 18), DARK, { at: [x, 0.09, z] });
    for (const a of [0.4, 2.5, 4.6]) head.add(box(0.018, h, 0.018, 0.004), STEEL, { at: [x + Math.cos(a) * r * 1.04, 0.09 + h / 2, z + Math.sin(a) * r * 1.04] });
  };
  tank(-0.17, 0, 0.095, 0.24 + level * 0.03);
  if (level > 1) for (const side of [-1, 1]) tank(-0.05, side * 0.2, 0.062, 0.2);
  if (level > 3) {
    tank(-0.32, 0, 0.08, 0.3);
    for (const side of [-1, 1]) head.add(slab([[-0.38, 0.04], [0.02, 0.04], [-0.04, 0.16], [-0.3, 0.2]], 0.03, 0.01), GILT, { at: [0, 0, side * 0.285] });
  }
  head.add(limb([[-0.17, 0.4 + level * 0.03, 0], [-0.02, 0.44, 0.03], [0.1, 0.3, 0.03]], 0.022, 0.022, 8, 10), { ...DARK, metal: 0.1 });

  const length = 0.27 + level * 0.03;
  const barrel = new Parts();
  barrel.add(cyl(0.06, 0.07, length, 18), DARK, { at: [length / 2, 0, 0], rot: [0, 0, -Math.PI / 2] });
  barrel.add(turned([[0.05, 0], [0.095, 0.09], [0.08, 0.09], [0.04, 0.02]], 20), STEEL, { at: [length - 0.04, 0, 0], rot: [0, 0, -Math.PI / 2] });
  barrel.add(cyl(0.045, 0.045, 0.02, 14), ACID, { at: [length, 0, 0], rot: [0, 0, Math.PI / 2] });
  if (level > 3) barrel.add(ring(0.1, 0.018, 24), GILT, { at: [length + 0.02, 0, 0], rot: [0, Math.PI / 2, 0] });
  if (level > 2) for (const side of [-1, 1]) barrel.add(cyl(0.02, 0.026, length, 10), COPPER, { at: [length / 2, 0.05, side * 0.075], rot: [0, 0, -Math.PI / 2] });
  return { base: base.build(), head: head.build(), barrel: barrel.build(), headY: 0.27, barrelAt: [0.14, 0.18, 0], muzzle: length + 0.06, pitch: -0.12, recoil: 0.04 };
}

/** Quick twin or quad barrels pointing at the sky, with a radar dish. */
function flak(level: number): Design {
  const base = new Parts();
  foundation(base, 6, level, EMBER);
  base.add(turned([[0.3, 0.12], [0.28, 0.2], [0.2, 0.24], [0.2, 0.34], [0, 0.34]], 20), DARK);
  base.around(6, box(0.05, 0.1, 0.08, 0.015), STEEL, { radius: 0.255, at: [0, 0.2, 0] });

  const head = new Parts();
  head.add(cyl(0.21, 0.23, 0.06, 24), STEEL, { at: [0, 0.03, 0] });
  for (const side of [-1, 1]) {
    head.add(slab([[-0.2, 0.05], [0.14, 0.05], [0.16, 0.16], [0.04, 0.3], [-0.12, 0.3]], 0.07, 0.018), PAINT, { at: [0, 0, side * 0.2] });
    head.add(box(0.13, 0.1, 0.05, 0.014), ORANGE, { at: [-0.04, 0.17, side * 0.245] });
  }
  head.add(cyl(0.012, 0.012, 0.2, 8), STEEL, { at: [-0.2, 0.33, 0.1] });
  head.add(turned([[0, 0], [0.06, 0.012], [0.105, 0.045], [0.1, 0.05], [0, 0.02]], 20), PAINT, { at: [-0.2, 0.42, 0.1], rot: [0, 0, -0.9] });
  head.add(ball(0.016, 8), EMBER, { at: [-0.16, 0.46, 0.1] });

  const length = 0.5 + level * 0.05;
  const barrel = new Parts();
  barrel.add(box(0.26, 0.15, 0.24, 0.035), DARK);
  const rows = level > 3 ? [-0.075, 0, 0.075] : level > 2 ? [-0.042, 0.042] : [0];
  if (level > 3) for (const side of [-1, 1]) barrel.add(slab([[-0.14, -0.1], [0.34, -0.08], [0.26, 0.1], [-0.12, 0.12]], 0.035, 0.01), GILT, { at: [0, 0, side * 0.215] });
  for (const y of rows) for (const side of [-1, 1]) {
    barrel.add(cyl(0.024, 0.03, length, 12), STEEL, { at: [0.1 + length / 2, y, side * 0.075], rot: [0, 0, -Math.PI / 2] });
    barrel.add(cyl(0.038, 0.038, 0.09, 12), DARK, { at: [0.08 + length, y, side * 0.075], rot: [0, 0, -Math.PI / 2] });
    barrel.add(cyl(0.026, 0.026, 0.01, 10), EMBER, { at: [0.127 + length, y, side * 0.075], rot: [0, 0, -Math.PI / 2] });
  }
  if (level > 1) for (const side of [-1, 1]) barrel.add(cyl(0.085, 0.085, 0.07, 18), COPPER, { at: [-0.05, 0.02, side * 0.16], rot: [Math.PI / 2, 0, 0] });
  return { base: base.build(), head: head.build(), barrel: barrel.build(), headY: 0.33, barrelAt: [0, 0.22, 0], muzzle: 0.13 + length, pitch: 0.62, recoil: 0.07 };
}

/** A frozen crystal in a cage; the head turns slowly on its own. */
function cryo(level: number): Design {
  const base = new Parts();
  foundation(base, 8, level, FROST);
  base.add(turned([[0.31, 0.12], [0.33, 0.17], [0.25, 0.22], [0.12, 0.22], [0, 0.22]], 28), DARK);
  base.add(ring(0.27, 0.014, 36), FROST, { at: [0, 0.21, 0] });
  base.around(4, limb([[0.36, 0.13, 0], [0.4, 0.34, 0], [0.31, 0.56, 0], [0.17, 0.66 + level * 0.04, 0]], 0.036, 0.02, 7, 12), PAINT, { radius: 0, start: Math.PI / 4 });
  base.around(4, ball(0.036, 12), FROST, { radius: 0.17, at: [0, 0.67 + level * 0.04, 0], start: Math.PI / 4 });
  base.around(4, box(0.06, 0.1, 0.1, 0.016), ORANGE, { radius: 0.385, at: [0, 0.2, 0], start: Math.PI / 4 });
  if (level > 1) base.around(4, cyl(0.045, 0.045, 0.14, 14), STEEL, { radius: 0.32, at: [0, 0.23, 0] });

  const head = new Parts();
  const w = 0.09 + level * 0.014;
  head.add(turned([[0, -0.2], [w, -0.04], [w * 0.92, 0.08], [0, 0.25]], 6), { ...FROST, glow: 0.7 });
  for (let i = 0; i < 3 + level; i++) {
    const a = (i / (3 + level)) * 6.283;
    head.add(turned([[0, -0.07], [0.028, 0], [0, 0.1]], 5), FROST, { at: [Math.cos(a) * 0.19, Math.sin(i * 2) * 0.05, Math.sin(a) * 0.19], rot: [0, 0, 0.2] });
  }
  if (level > 3) {
    head.add(ring(0.27, 0.014, 40), GILT, { rot: [0.25, 0, 0] });
    head.around(3, turned([[0, -0.12], [0.045, 0], [0, 0.17]], 6), { ...FROST, glow: 1 }, { radius: 0.27 });
  }
  const barrel = new Parts().add(ball(0.01, 6), FROST);
  return { base: base.build(), head: head.build(), barrel: barrel.build(), headY: 0.47 + level * 0.02, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0 };
}

function drill(level: number): Design {
  const base = new Parts();
  base.around(4, limbLeg(), PAINT, { radius: 0, start: Math.PI / 4 });
  base.around(4, plate(0.075, 0.04, 6, 0.012), DARK, { radius: 0.45, start: Math.PI / 4 });
  base.add(ring(0.22, 0.028, 24), DARK, { at: [0, 0.62, 0] });
  base.add(ring(0.33, 0.016, 28), STEEL, { at: [0, 0.38, 0] });
  base.around(4, box(0.05, 0.07, 0.05, 0.012), ORANGE, { radius: 0.31, at: [0, 0.46, 0], start: Math.PI / 4 });

  const head = new Parts();
  head.add(turned([[0.16, 0], [0.19, 0.04], [0.19, 0.2], [0.13, 0.27], [0, 0.28]], 20), ORANGE);
  head.add(ring(0.192, 0.012, 24), LAMP, { at: [0, 0.07, 0] });
  head.add(box(0.14, 0.09, 0.12, 0.02), DARK, { at: [0.18, 0.14, 0] });
  head.add(cyl(0.026, 0.026, 0.16, 10), STEEL, { at: [-0.06, 0.33, 0.05] });
  if (level > 1) for (const side of [-1, 1]) head.add(cyl(0.065, 0.065, 0.24, 14), PAINT, { at: [-0.05, 0.13, side * 0.24] });
  if (level > 2) head.add(ring(0.12, 0.02, 20), ION, { at: [0, 0.27, 0] });
  if (level > 3) {
    head.around(4, slab([[0.18, 0.02], [0.27, 0.06], [0.27, 0.16], [0.18, 0.22]], 0.05, 0.012), GILT, { radius: 0, start: Math.PI / 4 });
    head.add(cyl(0.05, 0.05, 0.1, 14), LAMP, { at: [0, 0.31, 0] });
    base.add(ring(0.33, 0.012, 28), ION, { at: [0, 0.42, 0] });
  }

  // The auger: a cone with a spiral of cutting blades.
  const auger = new Parts();
  auger.add(cyl(0.05, 0.05, 0.5, 12), STEEL, { at: [0, -0.1, 0] });
  auger.add(cyl(0.1, 0.005, 0.24, 14), DARK, { at: [0, -0.46, 0] });
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    auger.add(box(0.13 - t * 0.05, 0.018, 0.05, 0.005), COPPER, { at: [Math.cos(i * 0.8) * 0.055, -0.22 - t * 0.28, -Math.sin(i * 0.8) * 0.055], rot: [0.35, i * 0.8, 0] });
  }
  return { base: base.build(), head: head.build(), barrel: auger.build(), headY: 0.6, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0 };
}
const limbLeg = () => slab([[0.43, 0.02], [0.48, 0.02], [0.24, 0.66], [0.17, 0.66], [0.17, 0.6]], 0.06, 0.012);

const DESIGNS: Record<TowerKind | "drill", (level: number) => Design> = { railgun, mortar, arc, acid, flak, cryo, drill };
const cache = new Map<string, Design>();

const growths = new Map<string, ReturnType<typeof growth>>();

export function createModel(kind: TowerKind | "drill", level: number, genome?: Genome): Model {
  const key = `${kind}-${level}`;
  let d = cache.get(key);
  if (!d) cache.set(key, (d = DESIGNS[kind](level)));
  const mesh = (g: Geometry, material = SOLID) => {
    const m = new Mesh(shared(g), material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const root = new Group();
  const head = new Group();
  const barrel = new Group();
  head.position.y = d.headY;
  barrel.position.set(...d.barrelAt);
  barrel.rotation.z = d.pitch;
  barrel.add(mesh(d.barrel));
  head.add(mesh(d.head), barrel);
  root.add(mesh(d.base), head);
  if (genome && kind !== "drill") {
    const id = `${kind}-${genome}`;
    let g = growths.get(id);
    if (!g) growths.set(id, (g = growth(kind, genome, d.headY)));
    root.add(mesh(g.base, TISSUE));
    if (g.head) head.add(mesh(g.head, TISSUE));
  }
  return { root, head, barrel, muzzle: d.muzzle, pitch: d.pitch, recoil: d.recoil };
}
