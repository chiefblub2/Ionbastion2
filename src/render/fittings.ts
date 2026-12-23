import type { PartId, TowerKind } from "../sim/types";
import type { Design } from "./models";
import { COPPER, DARK, ION, ORANGE, STEEL } from "./palette";
import { type Finish, box, cyl, limb, ring, slab, turned } from "./surface";

/** Fitted parts are made of brighter metal than the towers, so they are found at a glance. */
const ALLOY: Finish = { color: 0xb4bec4, metal: 0.9, rough: 0.3 };
const TUNGSTEN: Finish = { color: 0x565d66, metal: 0.95, rough: 0.22 };
const BRASS: Finish = { color: 0xd6a548, metal: 0.95, rough: 0.28 };
const CERAMIC: Finish = { color: 0xd8d2c4, rough: 0.3 };

const PI = Math.PI;
const SIDES = [-1, 1];
/** Turns something standing so that it points forward. */
const AHEAD: [number, number, number] = [0, 0, -PI / 2];

type Fitting = (design: Design, level: number, coat: Finish, kind: TowerKind) => void;

/** Half the width of a tower's foot. */
const FOOT: Record<TowerKind, number> = { railgun: 0.5, mortar: 0.56, arc: 0.5, acid: 0.52, flak: 0.52, cryo: 0.5 };

const FITTINGS: Partial<Record<PartId, Fitting>> = {
  "long-rail": (d) => {
    const from = d.muzzle;
    const more = 0.34;
    const { barrel } = d;
    // Rails go on through two clamps and end in a ported brake.
    for (const y of SIDES) barrel.add(box(more + 0.1, 0.042, 0.075, 0.012), ALLOY, { at: [from + more / 2 - 0.06, y * 0.052, 0] });
    barrel.add(box(more, 0.026, 0.032, 0.006), ION, { at: [from + more / 2 - 0.04, 0, 0] });
    for (const x of [-0.05, 0.13]) barrel.add(box(0.06, 0.19, 0.15, 0.02), ORANGE, { at: [from + x, 0, 0] });
    barrel.add(box(0.15, 0.2, 0.17, 0.028), DARK, { at: [from + more - 0.05, 0, 0] });
    for (const x of [-0.085, -0.045, -0.005]) for (const z of SIDES) barrel.add(box(0.018, 0.12, 0.012, 0.004), ION, { at: [from + more + x, 0, z * 0.084] });
    barrel.add(cyl(0.05, 0.05, 0.012, 16), ION, { at: [from + more + 0.026, 0, 0], rot: AHEAD });
    // A strut underneath carries the weight.
    barrel.add(limb([[0.08, -0.13, 0], [from * 0.55, -0.16, 0], [from + 0.02, -0.09, 0]], 0.02, 0.016, 7, 10), STEEL);
    d.muzzle += more;
    d.recoil *= 1.15;
  },
  "twin-rail": (d) => {
    d.barrel.double(0.108, 0.74);
    for (const x of [0.16, d.muzzle * 0.62]) {
      d.barrel.add(box(0.075, 0.075, 0.38, 0.02), ORANGE, { at: [x, 0.1, 0] });
      d.barrel.add(box(0.055, 0.055, 0.34, 0.016), DARK, { at: [x, -0.1, 0] });
    }
    // A wider breech holds both.
    for (const z of SIDES) d.head.add(slab([[-0.24, 0.05], [0.14, 0.06], [0.26, 0.15], [0.16, 0.26], [-0.2, 0.28]], 0.045, 0.014), ALLOY, { at: [0, 0, z * 0.215] });
    d.head.add(box(0.05, 0.03, 0.36, 0.01), ION, { at: [-0.05, 0.31, 0] });
    d.recoil *= 0.7;
  },
  slugs: (d) => {
    // A flat drum on top; the noses of its slugs look out all around.
    const [x, y] = [0.02, 0.35];
    d.head.add(cyl(0.05, 0.07, 0.08, 14), STEEL, { at: [x, y - 0.03, 0] });
    d.head.add(turned([[0, 0], [0.17, 0], [0.19, 0.02], [0.19, 0.1], [0.17, 0.12], [0, 0.12]], 24), DARK, { at: [x, y, 0] });
    d.head.add(ring(0.178, 0.016, 28), ORANGE, { at: [x, y + 0.118, 0] });
    d.head.around(9, turned([[0.034, -0.05], [0.034, 0.03], [0.024, 0.07], [0, 0.085]], 10), BRASS, { radius: 0.185, at: [0, y + 0.06, 0], rot: AHEAD });
    d.head.add(cyl(0.055, 0.055, 0.03, 14), BRASS, { at: [x, y + 0.13, 0] });
  },
  darts: (d) => {
    // Long needles wait in a rack; the next one looks out of the muzzle.
    for (const [i, z] of [-0.105, -0.035, 0.035, 0.105].entries()) {
      const lift = 0.375 + (i % 3 ? 0.035 : 0);
      d.head.add(cyl(0.021, 0.021, 0.44, 10), TUNGSTEN, { at: [-0.06, lift, z], rot: AHEAD });
      d.head.add(turned([[0.021, 0], [0.014, 0.07], [0, 0.17]], 10), ION, { at: [0.16, lift, z], rot: AHEAD });
      for (const y of SIDES) d.head.add(box(0.1, 0.03, 0.006, 0.002), ORANGE, { at: [-0.24, lift + y * 0.024, z] });
    }
    for (const x of [-0.18, 0.06]) d.head.add(box(0.05, 0.06, 0.3, 0.014), STEEL, { at: [x, 0.34, 0] });
    const needle = turned([[0.034, 0], [0.026, 0.06], [0, 0.26]], 10);
    d.barrel.add(needle, { ...ION, glow: 1.9 }, { at: [d.muzzle - 0.02, 0, 0], rot: AHEAD });
    for (let i = 0; i < 3; i++) d.barrel.add(slab([[0, 0], [0.12, 0], [0, 0.07]], 0.012, 0.004), TUNGSTEN, { at: [d.muzzle - 0.06, 0, 0], rot: [(i / 3) * PI * 2 + 0.5, 0, 0] });
  },

  mount: (d, _level, _coat, kind) => {
    const more = 0.16;
    const y = d.headY;
    const r = kind === "railgun" ? 0.12 : 0.24;
    d.base.add(cyl(r, r * 1.1, more, 20), DARK, { at: [0, y + more / 2, 0] });
    for (const up of [0.03, more - 0.02]) d.base.add(ring(r + 0.02, 0.024, 26), ORANGE, { at: [0, y + up, 0] });
    // Hydraulic rams from the foot up to the collar.
    d.base.around(3, limb([[0.34, 0.1, 0], [0.24, y * 0.6, 0], [r + 0.03, y + more - 0.04, 0]], 0.028, 0.028, 8, 6), STEEL, { radius: 0, start: PI / 2 });
    d.base.around(3, limb([[0.24, y * 0.6, 0], [r + 0.03, y + more - 0.04, 0]], 0.017, 0.017, 8, 4), ALLOY, { radius: 0.02, start: PI / 2 });
    d.headY += more;
  },
  frame: (d, _level, _coat, kind) => {
    // A lattice mast from the ground to the turning ring, nothing solid.
    const foot = FOOT[kind] - 0.04;
    const top = kind === "railgun" ? 0.2 : 0.3;
    const high = Math.max(0.3, d.headY - 0.03);
    const n = 6;
    const at = (k: number, t: number): [number, number, number] => {
      const r = foot + (top - foot) * t;
      return [Math.cos((k / n) * 2 * PI) * r, 0.03 + (high - 0.03) * t, Math.sin((k / n) * 2 * PI) * r];
    };
    for (let i = 0; i < n; i++) {
      d.base.add(limb([at(i, 0), at(i, 1)], 0.02, 0.016, 8, 2), ALLOY);
      d.base.add(limb([at(i, 0.04), at(i + 1, 0.52)], 0.011, 0.011, 6, 2), ORANGE);
      d.base.add(limb([at(i + 1, 0.52), at(i, 0.97)], 0.011, 0.011, 6, 2), ORANGE);
      d.base.add(limb([at(i, 0.52), at(i + 1, 0.52)], 0.013, 0.013, 6, 2), ALLOY);
      d.base.add(cyl(0.045, 0.05, 0.03, 12), DARK, { at: at(i, 0) });
    }
    d.base.add(ring(top + 0.005, 0.022, 28), ALLOY, { at: [0, high, 0] });
  },
  shield: (d, _level, _coat, kind) => {
    // Plates with a copper cage and ceramic posts keep stuns away.
    const r = FOOT[kind];
    const wide = kind === "mortar" ? 0.4 : 0.36;
    d.base.around(6, slab([[0, 0], [0.07, 0], [0.05, 0.22], [-0.03, 0.31], [-0.06, 0.31], [-0.02, 0.2]], wide, 0.018), ALLOY, { radius: r - 0.02, start: PI / 6 });
    d.base.around(6, box(0.012, 0.03, wide * 0.6, 0.005), ION, { radius: r + 0.035, at: [0, 0.2, 0], rot: [0, 0, 0.14], start: PI / 6 });
    for (const y of [0.09, 0.15]) d.base.add(ring(r + 0.055, 0.013, 36), COPPER, { at: [0, y, 0] });
    d.base.around(6, turned([[0.035, 0], [0.035, 0.24], [0.05, 0.26], [0.05, 0.28], [0.03, 0.3], [0.045, 0.33], [0.045, 0.35], [0, 0.38]], 12), CERAMIC, { radius: r + 0.01 });
  },
};

/** Puts a weapon part onto a tower that is being built. */
export const fit = (design: Design, kind: TowerKind, part: PartId, level: number, coat: Finish) => FITTINGS[part]?.(design, level, coat, kind);
