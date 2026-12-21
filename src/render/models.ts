import { Group, Mesh } from "three";
import type { TowerKind } from "../sim/types";
import { COPPER, DARK, EMBER, ION, LAMP, ORANGE, PAINT, STEEL } from "./palette";
import { Parts, SOLID, box, cyl, plate, ring, slab, turned } from "./surface";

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

function foundation(p: Parts, sides: number, level: number, light = ION) {
  p.add(plate(0.47, 0.08, sides, 0.025), DARK);
  p.add(plate(0.41, 0.07, sides, 0.02), STEEL, { at: [0, 0.07, 0] });
  p.around(sides, box(0.05, 0.06, 0.13, 0.012), ORANGE, { radius: 0.4, at: [0, 0.07, 0] });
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
  }
  head.add(box(0.2, 0.12, 0.2, 0.03), DARK, { at: [-0.22, 0.13, 0] });

  const length = 0.62 + level * 0.09;
  const barrel = new Parts();
  barrel.add(box(0.34, 0.15, 0.13, 0.03), DARK, { at: [-0.04, 0, 0] });
  for (const y of [-1, 1]) {
    barrel.add(slab([[0, 0], [length, 0.012], [length - 0.05, 0.05], [0.12, 0.066], [0, 0.066]], 0.075, 0.012), STEEL, { at: [0.08, y > 0 ? 0.026 : -0.026, 0], scale: [1, y, 1] });
  }
  barrel.add(box(length - 0.06, 0.02, 0.024, 0.006), ION, { at: [0.08 + length / 2 - 0.02, 0, 0] });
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

  const wide = 0.125 + level * 0.012;
  const length = 0.44 + level * 0.04;
  const barrel = new Parts();
  barrel.add(turned([[0, -0.16], [wide * 0.9, -0.14], [wide * 1.12, -0.05], [wide * 1.12, 0.08], [wide, 0.12], [wide * 0.94, length - 0.1], [wide * 1.14, length - 0.08], [wide * 1.14, length], [wide * 0.78, length], [wide * 0.74, length - 0.18], [0, length - 0.2]], 24), STEEL, { rot: [0, 0, -Math.PI / 2] });
  barrel.add(cyl(wide * 0.72, wide * 0.72, 0.01, 20), { ...EMBER, glow: 1.5 }, { at: [length - 0.17, 0, 0], rot: [0, 0, Math.PI / 2] });
  for (let i = 0; i < level; i++) barrel.add(cyl(wide * 1.09, wide * 1.09, 0.028, 24), i % 2 ? COPPER : ORANGE, { at: [0.16 + i * 0.075, 0, 0], rot: [0, 0, Math.PI / 2] });
  if (level > 2) for (const side of [-1, 1]) barrel.add(cyl(0.022, 0.022, length * 0.7, 10), DARK, { at: [0.16, 0.02, side * wide * 1.25], rot: [0, 0, Math.PI / 2] });
  return { base: base.build(), head: head.build(), barrel: barrel.build(), headY: 0.29, barrelAt: [-0.02, 0.25, 0], muzzle: length, pitch: 0.98, recoil: 0.1 };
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

const DESIGNS: Record<TowerKind | "drill", (level: number) => Design> = { railgun, mortar, drill };
const cache = new Map<string, Design>();

export function createModel(kind: TowerKind | "drill", level: number): Model {
  const key = `${kind}-${level}`;
  let d = cache.get(key);
  if (!d) cache.set(key, (d = DESIGNS[kind](level)));
  const mesh = (g: Geometry) => {
    const m = new Mesh(g, SOLID);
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
  return { root, head, barrel, muzzle: d.muzzle, pitch: d.pitch, recoil: d.recoil };
}
