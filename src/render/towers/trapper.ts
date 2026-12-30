import type { TrapperPart, TrapperTower } from "../../sim/types";
import type { Design } from "../models";
import { ACID, COPPER, DARK, EMBER, ION, LAMP, ORANGE, STEEL, VOLT } from "../palette";
import { type Finish, Parts, ball, box, cyl, limb, plate, ring, slab, turned } from "../surface";
import { AHEAD, ALLOY, BRASS, CERAMIC, GILT, HAZARD, type Looks, PI, SIDES, TUNGSTEN, rank } from "./kit";

const HOT: Finish = { color: 0xff5a3c, rough: 0.35, glow: 2.4 };
const WELL: Finish = { color: 0x5a62ff, rough: 0.25, glow: 1.7 };
const VOID: Finish = { color: 0x020207, rough: 0.35, grain: 0, skin: "concrete" };
const GAS: Finish = { color: 0x8fdc34, rough: 0.08, glow: 0.8 };
const BLADE: Finish = { color: 0xc9d1d6, metal: 0.95, rough: 0.24 };

/** A circular saw standing upright, its axle along z. `teeth` lean forward. */
export function sawBlade(p: Parts, r: number, at: [number, number, number], teeth = 14, trim: Finish = ORANGE) {
  p.add(cyl(r * 0.88, r * 0.88, 0.022, 30), BLADE, { at, rot: [PI / 2, 0, 0] });
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * PI * 2;
    p.add(slab([[r * 0.8, -r * 0.13], [r * 1.02, r * 0.02], [r * 0.8, r * 0.12]], 0.02, 0.004), BLADE, { at, rot: [0, 0, a] });
  }
  p.add(cyl(r * 0.36, r * 0.36, 0.034, 20), trim, { at, rot: [PI / 2, 0, 0] });
  p.add(cyl(r * 0.13, r * 0.13, 0.055, 12), DARK, { at, rot: [PI / 2, 0, 0] });
  return p;
}

/** A mine as it lies on the path: a flat disc with prongs and a light. */
export function mineShape(p: Parts, s: number, at: [number, number, number], lamp: Finish = EMBER) {
  const [x, y, z] = at;
  p.add(turned([[0, 0], [s, 0], [s * 1.05, s * 0.18], [s * 0.72, s * 0.42], [0, s * 0.46]], 16), { color: 0x4b5238, metal: 0.4, rough: 0.5 }, { at });
  p.add(cyl(s * 0.3, s * 0.36, s * 0.16, 12), DARK, { at: [x, y + s * 0.5, z] });
  p.add(ball(s * 0.2, 9), lamp, { at: [x, y + s * 0.6, z] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    p.add(box(s * 0.16, s * 0.2, s * 0.16, 0.004), i % 2 ? ORANGE : STEEL, { at: [x + Math.cos(a) * s * 0.93, y + s * 0.2, z + Math.sin(a) * s * 0.93], rot: [0, -a, 0] });
  }
  return p;
}

/** A low sled that throws saw blades: the blade stands in a slot between two rails and is the widest thing on it. */
function saw(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(plate(0.42, 0.08, 8, 0.025), DARK);
  base.around(4, slab([[0.24, 0.06], [0.3, 0.15], [0.5, 0.09], [0.56, 0], [0.4, 0]], 0.14, 0.018), STEEL, { radius: 0, start: PI / 4 });
  base.around(4, box(0.12, 0.05, 0.17, 0.014), coat, { radius: 0.53, at: [0, 0.03, 0], start: PI / 4 });
  base.add(cyl(0.24, 0.3, 0.12, 22), STEEL, { at: [0, 0.13, 0] });
  if (level > 1) base.add(ring(0.31, 0.018, 34), HOT, { at: [0, 0.115, 0] });
  if (level > 2) base.around(4, slab([[0.24, 0.08], [0.42, 0.1], [0.38, 0.26], [0.26, 0.3]], 0.05, 0.012), coat, { radius: 0 });
  rank(base, level, HOT, 0.43, 0.05);

  const r = 0.2 + level * 0.022;
  const head = new Parts();
  head.add(cyl(0.22, 0.24, 0.05, 22), DARK, { at: [0, 0.025, 0] });
  for (const side of SIDES) {
    // Two cheeks hold the motor and the magazine of blades.
    head.add(slab([[-0.34, 0.04], [0.22, 0.04], [0.3, 0.13], [0.12, 0.25], [-0.16, 0.36], [-0.36, 0.3]], 0.05, 0.016), coat, { at: [0, 0, side * 0.12] });
    head.add(cyl(0.075, 0.085, 0.09, 18), DARK, { at: [-0.18, 0.2, side * 0.18], rot: [side * PI / 2, 0, 0] });
    head.add(cyl(0.035, 0.035, 0.02, 12), HOT, { at: [-0.18, 0.2, side * 0.232], rot: [PI / 2, 0, 0] });
    if (level > 2) head.add(slab([[-0.3, 0.3], [-0.05, 0.36], [-0.12, 0.5], [-0.42, 0.56], [-0.46, 0.42]], 0.03, 0.01), coat, { at: [0, 0, side * 0.15], rot: [side * 0.25, 0, 0] });
    if (level > 3) head.add(slab([[-0.02, 0.24], [0.34, 0.13], [0.42, 0.18], [0.06, 0.32]], 0.025, 0.008), GILT, { at: [0, 0, side * 0.155] });
  }
  // Blades wait behind the first one.
  for (let i = 0; i < level - 1; i++) sawBlade(head, r * 0.8, [-0.26 - i * 0.075, 0.38 + i * 0.03, 0], 10, i % 2 ? COPPER : ORANGE);

  const length = 0.5 + level * 0.05;
  const barrel = new Parts();
  for (const side of SIDES) {
    barrel.add(slab([[-0.12, -0.05], [length, -0.03], [length + 0.07, 0.02], [length - 0.04, 0.05], [-0.12, 0.05]], 0.035, 0.01), STEEL, { at: [0, 0, side * 0.055] });
    barrel.add(box(length * 0.75, 0.014, 0.012, 0.004), HOT, { at: [length * 0.42, 0.052, side * 0.055] });
    for (let i = 0; i <= level; i++) barrel.add(box(0.04, 0.12, 0.05, 0.01), i % 2 ? COPPER : coat, { at: [0.02 + (i * (length - 0.1)) / level, -0.01, side * 0.085] });
  }
  sawBlade(barrel, r, [length * 0.58, 0.07, 0], 14 + level * 2, level > 3 ? GILT : ORANGE);
  return { base, head, barrel, headY: 0.19, barrelAt: [0.06, 0.2, 0], muzzle: length, pitch: 0.12, recoil: 0.13, bores: [[0, 0]], bulk: r };
}

/** A hopper full of mines on a turning table, with a short wide chute. */
function minelayer(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(box(0.84, 0.08, 0.84, 0.05), DARK, { at: [0, 0.04, 0], rot: [0, PI / 4, 0] });
  base.around(4, box(0.16, 0.1, 0.3, 0.03), coat, { radius: 0.44, at: [0, 0.06, 0], start: PI / 4 });
  for (const z of SIDES) base.around(4, box(0.165, 0.102, 0.045, 0.008), HAZARD, { radius: 0.44, at: [0, 0.062, z * 0.08], start: PI / 4 });
  base.add(cyl(0.3, 0.34, 0.1, 26), STEEL, { at: [0, 0.12, 0] });
  if (level > 1) base.around(4, cyl(0.035, 0.05, 0.16, 12), STEEL, { radius: 0.44, at: [0, 0.14, 0] });
  if (level > 2) base.around(4, box(0.04, 0.14, 0.42, 0.014), coat, { radius: 0.38, at: [0, 0.2, 0], rot: [0, 0, 0.35] });
  rank(base, level, EMBER, 0.45, 0.07);

  const head = new Parts();
  head.add(cyl(0.27, 0.28, 0.05, 24), DARK, { at: [0, 0.025, 0] });
  // The drum: mines stand in it like coins and look out at the top.
  const r = 0.2 + level * 0.016;
  const high = 0.24 + level * 0.04;
  head.add(
    turned([[r * 0.7, 0], [r, 0.05], [r, high], [r * 1.12, high + 0.03], [r * 1.12, high + 0.07], [r * 0.9, high + 0.07], [r * 0.86, high - 0.02], [0, high - 0.02]], 26),
    coat,
    { at: [-0.1, 0.05, 0] }
  );
  for (const y of [0.1, high - 0.02]) head.add(ring(r * 1.01, 0.013, 30), HAZARD, { at: [-0.1, 0.05 + y, 0] });
  mineShape(head, r * 0.78, [-0.1, 0.04 + high, 0]);
  for (let i = 0; i < 1 + level; i++) head.around(1, box(0.02, 0.05, 0.03, 0.006), EMBER, { radius: r + 0.004, at: [0, 0.05 + high * 0.5, 0], start: PI * 0.5 + i * 0.42 });
  // More drums on the sides.
  if (level > 1) for (const side of SIDES) {
    head.add(cyl(0.1, 0.1, 0.18 + level * 0.02, 18), DARK, { at: [-0.16, 0.16, side * (r + 0.1)] });
    mineShape(head, 0.085, [-0.16, 0.25 + level * 0.01, side * (r + 0.1)]);
  }
  if (level > 3) head.around(6, slab([[r + 0.02, 0.1], [r + 0.08, 0.16], [r + 0.05, high + 0.02], [r + 0.02, high + 0.06]], 0.03, 0.008), GILT, { radius: 0, at: [-0.1, 0.05, 0] });

  const length = 0.36 + level * 0.03;
  const barrel = new Parts();
  const wide = 0.12 + level * 0.008;
  for (const z of level > 2 ? [-wide * 0.9, wide * 0.9] : [0]) {
    barrel.add(slab([[-0.1, -0.06], [length, -0.07], [length, -0.035], [-0.1, -0.03]], wide * 1.7, 0.01), STEEL, { at: [0, 0, z] });
    for (const side of SIDES) barrel.add(slab([[-0.1, -0.06], [length + 0.03, -0.07], [length - 0.04, -0.015], [0.08, 0.0], [-0.1, 0.09]], 0.026, 0.008), coat, { at: [0, 0, z + side * wide * 0.86] });
    mineShape(barrel, wide * 0.74, [length * 0.62, -0.035, z]);
    barrel.add(box(0.03, 0.02, wide * 1.4, 0.006), EMBER, { at: [length - 0.01, -0.03, z] });
  }
  return { base, head, barrel, headY: 0.16, barrelAt: [0.13, 0.2, 0], muzzle: length, pitch: 0.5, recoil: 0.07, bores: level > 2 ? [[0, -wide * 0.9], [0, wide * 0.9]] : [[0, 0]], bulk: r };
}

/** Two horns that lean towards each other with lightning between them: a gate one could walk through. */
function gate(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.42, 0], [0.44, 0.05], [0.36, 0.11], [0.2, 0.13], [0, 0.13]], 10), DARK);
  base.add(ring(0.33, 0.02, 34), { ...VOLT, glow: 1.4 }, { at: [0, 0.115, 0] });
  base.around(5, box(0.1, 0.07, 0.14, 0.02), coat, { radius: 0.43, at: [0, 0.04, 0] });
  if (level > 2) base.around(5, turned([[0.05, 0], [0.04, 0.05], [0.055, 0.08], [0.03, 0.13], [0, 0.15]], 12), CERAMIC, { radius: 0.36, at: [0, 0.08, 0], start: PI / 5 });
  rank(base, level, VOLT, 0.44, 0.04);

  const head = new Parts();
  const high = 0.62 + level * 0.1;
  const wide = 0.27 + level * 0.018;
  head.add(cyl(0.2, 0.24, 0.1, 20), STEEL, { at: [0, 0.05, 0] });
  head.add(box(0.2, 0.09, wide * 2, 0.03), coat, { at: [0, 0.1, 0] });
  // Charges it has stored, as cells in a row.
  for (let i = 0; i < 2 + level; i++) head.add(cyl(0.03, 0.03, 0.12, 10), i % 2 ? { ...VOLT, glow: 1.5 } : VOLT, { at: [-0.1, 0.19, (i - (1 + level) / 2) * 0.085] });
  head.add(box(0.05, 0.03, (3 + level) * 0.085, 0.01), DARK, { at: [-0.1, 0.26, 0] });
  for (const side of SIDES) {
    const z = side * wide;
    head.add(limb([[0, 0.08, z], [-0.02, high * 0.45, z + side * 0.09], [0, high * 0.8, z + side * 0.03], [0.02, high, z - side * 0.1]], 0.075, 0.03, 10, 14), coat);
    for (let i = 0; i < 2 + level; i++) head.add(ring(0.083 - i * 0.006, 0.016, 16), COPPER, { at: [-0.01, 0.17 + i * 0.075, z + side * (0.025 + i * 0.016)] });
    head.add(ball(0.055 + level * 0.006, 14), VOLT, { at: [0.02, high, z - side * 0.1] });
    if (level > 1) head.add(slab([[-0.04, 0], [0.07, 0.05], [0.03, 0.26], [-0.05, 0.2]], 0.03, 0.01), STEEL, { at: [0, high * 0.36, z + side * 0.13] });
    if (level > 2)
      head
        .add(limb([[0, high * 0.55, z + side * 0.06], [0.02, high * 0.68, z + side * 0.2], [0.02, high * 0.92, z + side * 0.2]], 0.035, 0.014, 8, 9), coat)
        .add(ball(0.04, 10), VOLT, { at: [0.02, high * 0.94, z + side * 0.2] });
    if (level > 3) head.add(ring(0.085, 0.014, 18), GILT, { at: [0.02, high, z - side * 0.1], rot: [0.9 * side, 0, 0] });
  }
  // The lightning stands still in the model; the effects make it flicker.
  const arcs = 1 + Math.min(2, level - 1);
  for (let k = 0; k < arcs; k++) {
    const y = high * (0.98 - k * 0.2);
    const w = wide - 0.1 + k * 0.11;
    head.add(limb([[0.02, y, -w], [0.05, y + 0.05, -w * 0.4], [-0.01, y - 0.04, w * 0.1], [0.04, y + 0.03, w * 0.55], [0.02, y, w]], 0.011, 0.011, 5, 12), { ...VOLT, glow: 3 });
  }
  return { base, head, barrel: new Parts().add(cyl(0.012, 0.012, 0.03, 6), STEEL), headY: 0.12, barrelAt: [0.02, high, 0], muzzle: 0.02, pitch: 0, recoil: 0, bores: [], bulk: wide };
}

/** A boiler sunk into the ground: tanks of acid around a chimney with an open grate. */
function vent(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.46, 0], [0.47, 0.06], [0.42, 0.12], [0.3, 0.14], [0, 0.14]], 28), DARK);
  // Gas glows through the slits of the rim.
  base.around(10, box(0.02, 0.05, 0.12, 0.008), { ...ACID, glow: 1.3 }, { radius: 0.452, at: [0, 0.075, 0] });
  const tanks = 2 + level;
  for (let i = 0; i < tanks; i++) {
    const start = (i / tanks) * PI * 2 + 0.5;
    const h = 0.2 + (i % 2) * 0.07 + level * 0.02;
    base.around(1, turned([[0, 0], [0.09, 0], [0.095, 0.03], [0.095, h], [0.06, h + 0.05], [0, h + 0.06]], 16), i % 2 ? coat : GAS, { radius: 0.34, at: [0, 0.1, 0], start });
    for (const y of [0.15, 0.08 + h]) base.around(1, ring(0.097, 0.012, 18), DARK, { radius: 0.34, at: [0, y, 0], start });
    base.around(1, limb([[0.34, 0.16 + h, 0], [0.26, 0.24 + h, 0], [0.13, 0.2 + h, 0]], 0.022, 0.022, 7, 8), COPPER, { radius: 0, start });
  }
  rank(base, level, ACID, 0.47, 0.03);

  const head = new Parts();
  const high = 0.34 + level * 0.06;
  const wide = 0.16 + level * 0.018;
  head.add(
    turned(
      [
        [wide * 1.25, 0], [wide * 1.2, 0.08], [wide * 0.8, 0.16], [wide * 0.74, high * 0.6], [wide * 1.1, high], [wide * 1.2, high + 0.02],
        [wide * 1.2, high + 0.06], [wide, high + 0.06], [wide * 0.92, high - 0.02], [0, high - 0.04],
      ],
      26
    ),
    coat
  );
  head.add(cyl(wide * 0.92, wide * 0.92, 0.02, 22), { ...ACID, glow: 1.7 }, { at: [0, high, 0] });
  // The grate over the light.
  for (let i = -2; i <= 2; i++) head.add(box(Math.sqrt(1 - (i / 2.9) ** 2) * wide * 2, 0.022, 0.026, 0.006), DARK, { at: [0, high + 0.045, i * wide * 0.36] });
  head.add(ring(wide * 1.17, 0.016, 28), STEEL, { at: [0, high + 0.06, 0] });
  for (let i = 0; i < level; i++) head.add(ring(wide * 0.79, 0.014, 24), i % 2 ? COPPER : GILT, { at: [0, 0.18 + i * 0.05, 0] });
  if (level > 2) head.around(3, limb([[wide * 0.8, 0.14, 0], [wide * 1.9, 0.26, 0], [wide * 1.8, high + 0.02, 0], [wide * 1.15, high + 0.04, 0]], 0.036, 0.03, 9, 12), DARK, { radius: 0 });
  if (level > 3) head.around(6, slab([[0, 0], [0.05, 0], [0.1, 0.14], [0.03, 0.09]], 0.05, 0.01), GILT, { radius: wide * 1.12, at: [0, high + 0.04, 0] });
  return { base, head, barrel: new Parts().add(cyl(0.01, 0.01, 0.02, 6), DARK), headY: 0.12, barrelAt: [0, high + 0.05, 0], muzzle: 0.02, pitch: 0, recoil: 0, bores: [], bulk: wide };
}

/** A great crossbow with a barbed spear, its cable wound on a drum behind. */
function harpoon(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.36, 0], [0.38, 0.06], [0.24, 0.12], [0.13, 0.17], [0.12, 0.3], [0.18, 0.33], [0, 0.33]], 20), DARK);
  base.around(3, slab([[0.1, 0.24], [0.16, 0.26], [0.52, 0.05], [0.54, 0], [0.38, 0]], 0.09, 0.016), STEEL, { radius: 0, start: -PI / 2 });
  base.around(3, turned([[0.075, 0], [0.075, 0.03], [0.03, 0.07], [0, 0.07]], 12), coat, { radius: 0.5, start: -PI / 2 });
  if (level > 1) base.add(ring(0.31, 0.017, 34), ION, { at: [0, 0.085, 0] });
  if (level > 2) base.around(3, limb([[0.42, 0.03, 0], [0.34, 0.22, 0], [0.15, 0.31, 0]], 0.03, 0.022, 8, 9), coat, { radius: 0, start: PI / 6 });
  rank(base, level, ION, 0.37, 0.05);

  const head = new Parts();
  head.add(cyl(0.15, 0.17, 0.06, 20), STEEL, { at: [0, 0.03, 0] });
  for (const side of SIDES) head.add(slab([[-0.2, 0.04], [0.12, 0.04], [0.1, 0.24], [0, 0.32], [-0.14, 0.26]], 0.045, 0.014), coat, { at: [0, 0, side * 0.13] });

  const length = 0.6 + level * 0.07;
  const barrel = new Parts();
  barrel.add(slab([[-0.36, -0.05], [length * 0.72, -0.045], [length * 0.78, 0], [length * 0.7, 0.03], [-0.36, 0.045]], 0.1, 0.018), coat);
  // The drum with the cable.
  const drum = 0.09 + level * 0.012;
  barrel.add(cyl(drum, drum, 0.17, 20), { color: 0x3b4146, metal: 0.6, rough: 0.7 }, { at: [-0.26, -0.03, 0], rot: [PI / 2, 0, 0] });
  for (let i = -2; i <= 2; i++) barrel.add(ring(drum + 0.004, 0.012, 20), TUNGSTEN, { at: [-0.26, -0.03, i * 0.03], rot: [PI / 2, 0, 0] });
  for (const side of SIDES) barrel.add(cyl(drum * 1.4, drum * 1.4, 0.024, 22), level > 3 ? GILT : COPPER, { at: [-0.26, -0.03, side * 0.1], rot: [PI / 2, 0, 0] });
  // The bow: longer and doubled with the levels.
  const span = 0.36 + level * 0.05;
  for (let k = 0; k < (level > 2 ? 2 : 1); k++) {
    const x = length * 0.6 - k * 0.17;
    const s = span * (1 - k * 0.25);
    for (const side of SIDES) {
      barrel.add(limb([[x, 0, side * 0.04], [x + 0.05, 0.01, side * s * 0.5], [x - 0.1, 0.02, side * s]], 0.042, 0.016, 8, 10), k ? STEEL : coat);
      barrel.add(ball(0.03, 10), ION, { at: [x - 0.1, 0.02, side * s] });
      barrel.add(limb([[x - 0.1, 0.02, side * s], [-0.12, 0.05, 0]], 0.009, 0.009, 5, 3), { ...ION, glow: 1.2 });
    }
  }
  // The spear.
  const spears = level > 3 ? [-0.035, 0.035] : [0];
  for (const z of spears) {
    barrel.add(cyl(0.017, 0.017, length + 0.1, 10), BLADE, { at: [(length + 0.1) / 2 - 0.12, 0.06, z], rot: AHEAD });
    barrel.add(turned([[0, 0.2], [0.042, 0.02], [0.018, 0], [0, 0]], 4), BLADE, { at: [length - 0.04, 0.06, z], rot: AHEAD });
    for (const side of SIDES) barrel.add(slab([[0.05, 0], [-0.08, 0.075], [-0.03, 0]], 0.014, 0.004), BLADE, { at: [length + 0.02, 0.06, z], rot: [side * PI / 2, 0, 0] });
  }
  return { base, head, barrel, headY: 0.33, barrelAt: [0, 0.2, 0], muzzle: length + 0.12, pitch: 0.5, recoil: 0.12, bores: spears.map((z): [number, number] => [0.06, z]), bulk: span };
}

/** A dark ball hangs between rings that turn around it; nothing touches it. */
function gravity(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.44, 0], [0.46, 0.07], [0.4, 0.1], [0.34, 0.05], [0.1, 0.02], [0, 0.02]], 30), DARK);
  base.add(cyl(0.34, 0.34, 0.012, 28), VOID, { at: [0, 0.045, 0] });
  for (const [i, w] of [0.31, 0.22, 0.13].entries()) base.add(ring(w, 0.009 + i * 0.003, 40), WELL, { at: [0, 0.055 - i * 0.004, 0] });
  // Claws point inwards and hold the field.
  const claws = 3 + (level > 1 ? 1 : 0) + (level > 3 ? 1 : 0);
  const h = 0.42 + level * 0.05;
  base.around(claws, limb([[0.42, 0.04, 0], [0.56, h * 0.45, 0], [0.5, h * 0.85, 0], [0.36, h, 0]], 0.062, 0.02, 9, 13), coat, { radius: 0 });
  base.around(claws, ball(0.032, 10), WELL, { radius: 0.355, at: [0, h, 0] });
  base.around(claws, box(0.14, 0.09, 0.15, 0.03), STEEL, { radius: 0.43, at: [0, 0.05, 0] });
  if (level > 2) base.around(claws, ring(0.07, 0.014, 16), COPPER, { radius: 0.545, at: [0, h * 0.45, 0], rot: [0, 0, 0.2] });
  rank(base, level, WELL, 0.46, 0.045);

  const head = new Parts();
  const r = 0.115 + level * 0.015;
  head.add(ball(r, 22), VOID);
  // Glowing matter circles it, brightest right at the edge, inside a ring that keeps it there.
  head.add(turned([[r * 1.02, -0.007], [r * 1.26, -0.006], [r * 1.26, 0.006], [r * 1.02, 0.007]], 40), { color: 0xc9ccff, glow: 2.6 }, { rot: [0.62, 0, 0.3] });
  head.add(turned([[r * 1.26, -0.005], [r * 1.72, -0.002], [r * 1.72, 0.002], [r * 1.26, 0.005]], 40), { ...WELL, glow: 1.3 }, { rot: [0.62, 0, 0.3] });
  head.add(ring(r * 1.95, 0.02, 44), coat, { rot: [0.62, 0, 0.3] });
  if (level > 1) head.add(ring(r * 2.15, 0.018, 44), STEEL, { rot: [-0.6, 0, 0.45] });
  if (level > 2) head.add(ring(r * 2.5, 0.016, 48), coat, { rot: [1.1, 0, -0.3] }).around(4, box(0.06, 0.05, 0.05, 0.012), WELL, { radius: r * 1.95, rot: [0.62, 0, 0.3] });
  if (level > 3) head.add(ring(r * 2.5 + 0.03, 0.012, 48), GILT, { rot: [1.1, 0, -0.3] });
  // Broken stone floats around it.
  for (let i = 0; i < 4 + level * 2; i++) {
    const a = i * 2.4;
    const d = r * (1.4 + ((i * 7) % 5) * 0.25);
    head.add(
      slab([[-0.03, -0.02], [0.03, -0.028], [0.035, 0.015], [-0.015, 0.032]], 0.04, 0.008),
      { color: 0x6d6a70, rough: 0.9 },
      { at: [Math.cos(a) * d, (((i * 3) % 7) - 3) * 0.05, Math.sin(a) * d], rot: [i, i * 2, i * 3] }
    );
  }
  return { base, head, barrel: new Parts().add(ball(0.01, 6), WELL), headY: 0.36 + level * 0.04, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], bulk: r * 2.5 };
}

export const TRAPPER_LOOKS: Looks<TrapperTower, TrapperPart> = {
  slow: [0.35, 0.35, 0.85],
  towers: {
    saw: { coat: { color: 0xb0342a, metal: 0.15, rough: 0.5 }, gleam: 0xff5a4a, foot: 0.5, design: saw },
    minelayer: { coat: { color: 0x74793f, metal: 0.15, rough: 0.6 }, gleam: 0xff8a26, foot: 0.52, design: minelayer },
    gate: { coat: { color: 0x3c5fa8, metal: 0.15, rough: 0.4 }, gleam: 0x9aa4ff, foot: 0.48, design: gate },
    vent: { coat: { color: 0x3f7d62, metal: 0.15, rough: 0.5 }, gleam: 0x9dff2e, foot: 0.5, design: vent },
    harpoon: { coat: { color: 0x2f8f95, metal: 0.15, rough: 0.45 }, gleam: 0x4fe0e8, foot: 0.48, design: harpoon },
    gravity: { coat: { color: 0x5b5f8c, metal: 0.2, rough: 0.35 }, gleam: 0x7c86ff, foot: 0.52, design: gravity },
  },
  fittings: {
    "wide-blade": (d) => {
      // A second blade, larger than the first, on an outrigger axle.
      const x = d.muzzle * 0.58;
      sawBlade(d.barrel, d.bulk * 1.22, [x, 0.07, 0], 22, ORANGE);
      d.barrel.add(cyl(0.032, 0.032, 0.28, 12), ALLOY, { at: [x, 0.07, 0], rot: [PI / 2, 0, 0] });
      for (const z of SIDES) d.barrel.add(box(0.09, 0.09, 0.03, 0.012), ALLOY, { at: [x, 0.07, z * 0.13] });
    },
    "fast-launcher": (d) => {
      // Springs under both rails and a longer sled.
      for (const z of SIDES) {
        d.barrel.add(cyl(0.03, 0.03, d.muzzle * 0.8, 12), ALLOY, { at: [d.muzzle * 0.36, -0.1, z * 0.09], rot: AHEAD });
        for (let i = 0; i < 7; i++) d.barrel.add(ring(0.044, 0.01, 14), ORANGE, { at: [0.02 + i * d.muzzle * 0.1, -0.1, z * 0.09], rot: [0, 0, PI / 2] });
        d.barrel.add(slab([[0, -0.05], [0.16, -0.02], [0.2, 0.03], [0, 0.05]], 0.04, 0.01), ALLOY, { at: [d.muzzle, 0, z * 0.06] });
      }
      d.muzzle += 0.14;
      d.recoil *= 1.2;
    },
    "hard-teeth": (d) => {
      // A crown of dark teeth around the blade.
      const x = d.muzzle * 0.58;
      for (let i = 0; i < 12; i++) d.barrel.add(slab([[d.bulk * 0.9, -0.03], [d.bulk * 1.24, 0], [d.bulk * 0.9, 0.035]], 0.045, 0.008), TUNGSTEN, { at: [x, 0.07, 0], rot: [0, 0, (i / 12) * PI * 2] });
      d.barrel.add(cyl(d.bulk * 0.52, d.bulk * 0.52, 0.045, 24), BRASS, { at: [x, 0.07, 0], rot: [PI / 2, 0, 0] });
    },
    ripper: (d) => {
      // Hooks swept back like claws, on both sides.
      const x = d.muzzle * 0.58;
      for (const z of SIDES) for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2 + (z > 0 ? 0.5 : 0);
        const at = (r: number, b: number): [number, number, number] => [x + Math.cos(b) * r, 0.07 + Math.sin(b) * r, z * 0.035];
        d.barrel.add(limb([at(d.bulk * 0.4, a), at(d.bulk * 0.95, a + 0.25), at(d.bulk * 1.25, a + 0.75)], 0.024, 0.005, 6, 7), i % 2 ? ORANGE : ALLOY);
      }
    },

    racks: (d) => {
      // Two more racks of mines on arms.
      for (const z of SIDES) {
        const at = z * (d.bulk + 0.2);
        d.head.add(box(0.36, 0.05, 0.2, 0.014), ALLOY, { at: [-0.08, 0.1, at] });
        d.head.add(box(0.05, 0.05, 0.2, 0.01), ORANGE, { at: [-0.08, 0.13, at * 0.8] });
        for (const x of [-0.17, 0.01]) for (const y of [0, 0.07, 0.14]) mineShape(d.head, 0.082, [x, 0.13 + y, at], ION);
      }
    },
    feeder: (d) => {
      // A belt runs from the drum over the chute.
      const y = d.headY + 0.16 + d.bulk * 0.6;
      const steps = 7;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        mineShape(d.head, 0.06, [-0.08 + t * 0.36, y + Math.sin(t * PI) * 0.13, 0.02], ION);
      }
      for (const z of SIDES) d.head.add(limb([[-0.1, y - 0.02, z * 0.09], [0.08, y + 0.14, z * 0.09], [0.3, y - 0.02, z * 0.09]], 0.018, 0.018, 7, 12), ALLOY);
      d.head.add(cyl(0.06, 0.06, 0.22, 16), ORANGE, { at: [0.3, y - 0.02, 0], rot: [PI / 2, 0, 0] });
    },
    "big-charge": (d) => {
      // One huge mine on top.
      const y = 0.05 + 0.24 + d.bulk * 0.9;
      mineShape(d.head, d.bulk * 1.05, [-0.1, y, 0], { ...EMBER, glow: 3 });
      d.head.around(4, limb([[d.bulk * 1.1, 0.08, 0], [d.bulk * 1.35, y * 0.7, 0], [d.bulk * 1.05, y + 0.05, 0]], 0.022, 0.016, 7, 8), ALLOY, { radius: 0, at: [-0.1, 0, 0], start: PI / 4 });
      d.head.add(ring(d.bulk * 1.12, 0.02, 30), ORANGE, { at: [-0.1, y + 0.03, 0] });
    },
    frag: (d) => {
      // The drum is wrapped in a coat of cut steel.
      for (const [k, y] of [0.12, 0.2, 0.28].entries()) d.head.around(12, box(0.045, 0.062, 0.07, 0.008), k % 2 ? ALLOY : BRASS, { radius: d.bulk + 0.028, at: [-0.1, y, 0], start: k * 0.26 });
      for (const y of [0.075, 0.325]) d.head.add(ring(d.bulk + 0.03, 0.018, 32), ORANGE, { at: [-0.1, y, 0] });
    },

    "long-arms": (d) => {
      // Rods reach out over the path in front.
      for (const z of SIDES) {
        const at = z * d.bulk;
        d.head.add(limb([[0.02, 0.3, at + z * 0.07], [0.2, 0.42, at + z * 0.05], [0.42, 0.4, at - z * 0.02]], 0.034, 0.02, 9, 10), ALLOY);
        for (const x of [0.16, 0.26]) d.head.add(ring(0.045, 0.014, 14), ORANGE, { at: [x, 0.4, at + z * 0.05], rot: [0, 0, PI / 2] });
        d.head.add(ball(0.05, 12), { ...VOLT, glow: 3 }, { at: [0.44, 0.4, at - z * 0.03] });
      }
    },
    cells: (d) => {
      // A bank of batteries behind the gate.
      d.head.add(box(0.2, 0.05, d.bulk * 1.9, 0.014), ALLOY, { at: [-0.24, 0.09, 0] });
      for (let i = 0; i < 4; i++) {
        const z = (i - 1.5) * d.bulk * 0.46;
        d.head.add(cyl(0.052, 0.052, 0.26, 16), { color: 0x2d3040, metal: 0.4, rough: 0.35 }, { at: [-0.25, 0.24, z] });
        for (const y of [0.15, 0.34]) d.head.add(cyl(0.056, 0.056, 0.025, 16), ORANGE, { at: [-0.25, y, z] });
        d.head.add(cyl(0.022, 0.022, 0.04, 10), VOLT, { at: [-0.25, 0.385, z] });
      }
    },
    overload: (d) => {
      // Thick copper bars run up the horns; a second arc burns between them.
      const y = d.barrelAt[1];
      for (const z of SIDES) {
        d.head.add(limb([[0.06, 0.12, z * d.bulk], [0.07, y * 0.5, z * (d.bulk + 0.07)], [0.05, y * 0.88, z * (d.bulk - 0.02)]], 0.03, 0.026, 8, 10), COPPER);
        for (const t of [0.35, 0.6]) d.head.add(box(0.12, 0.05, 0.13, 0.014), ORANGE, { at: [0.03, y * t, z * (d.bulk + 0.05)] });
      }
      d.head.add(limb([[0.06, y * 0.7, -d.bulk], [0.1, y * 0.76, -d.bulk * 0.3], [0.03, y * 0.64, d.bulk * 0.25], [0.06, y * 0.7, d.bulk]], 0.02, 0.02, 6, 12), { ...VOLT, glow: 3.2 });
    },
    charger: (d) => {
      // A dynamo turns behind it.
      d.head.add(cyl(0.13, 0.13, 0.12, 24), DARK, { at: [-0.25, 0.2, 0], rot: AHEAD });
      for (const x of [-0.32, -0.18]) d.head.add(ring(0.125, 0.022, 26), ORANGE, { at: [x, 0.2, 0], rot: [0, 0, PI / 2] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2;
        d.head.add(box(0.14, 0.03, 0.045, 0.008), COPPER, { at: [-0.25, 0.2 + Math.cos(a) * 0.135, Math.sin(a) * 0.135], rot: [a, 0, 0] });
      }
      d.head.add(cyl(0.035, 0.035, 0.03, 12), VOLT, { at: [-0.345, 0.2, 0], rot: AHEAD });
      d.head.add(limb([[-0.2, 0.33, 0], [-0.1, 0.42, 0.08], [0, 0.34, d.bulk * 0.8]], 0.018, 0.018, 7, 9), ALLOY);
    },

    "wide-grate": (d) => {
      // The mouth opens into a broad funnel.
      const y = d.barrelAt[1];
      const r = d.bulk;
      d.head.add(turned([[r * 1.05, -0.04], [r * 1.75, 0.09], [r * 1.8, 0.12], [r * 1.68, 0.12], [r, -0.01]], 28), ALLOY, { at: [0, y, 0] });
      d.head.add(ring(r * 1.76, 0.02, 34), ORANGE, { at: [0, y + 0.12, 0] });
      for (const rot of [0, PI / 3, -PI / 3]) d.head.add(box(r * 3.4, 0.022, 0.03, 0.008), DARK, { at: [0, y + 0.105, 0], rot: [0, rot, 0] });
    },
    "long-pipe": (d) => {
      // A pipe arches over from the chimney and points ahead.
      const y = d.barrelAt[1];
      d.head.add(limb([[0, y - 0.05, 0], [0.04, y + 0.2, 0], [0.26, y + 0.24, 0], [0.46, y + 0.06, 0]], 0.085, 0.07, 14, 16), ALLOY);
      d.head.add(turned([[0.07, 0], [0.11, 0.05], [0.11, 0.08], [0.08, 0.08], [0, 0.05]], 18), ORANGE, { at: [0.45, y + 0.075, 0], rot: [0, 0, -PI / 2 - 0.75] });
      d.head.add(cyl(0.075, 0.075, 0.014, 16), { ...ACID, glow: 2.2 }, { at: [0.505, y + 0.02, 0], rot: [0, 0, -PI / 2 - 0.75] });
      for (const [x, h] of [[0.06, 0.2], [0.25, 0.235]]) d.head.add(ring(0.092, 0.018, 20), ORANGE, { at: [x, y + h, 0], rot: [0, 0, x > 0.1 ? PI / 2 : 0.5] });
      d.barrelAt = [0.5, y + 0.02, 0];
    },
    "thick-acid": (d) => {
      // A press squeezes a glass of thick acid.
      const y = d.barrelAt[1];
      for (const z of SIDES) d.base.add(cyl(0.026, 0.026, y + 0.2, 12), ALLOY, { at: [-0.36, y / 2 + 0.1, z * 0.16] });
      d.base.add(box(0.14, 0.06, 0.42, 0.016), ORANGE, { at: [-0.36, y + 0.2, 0] });
      d.base.add(cyl(0.05, 0.05, 0.12, 14), STEEL, { at: [-0.36, y + 0.13, 0] });
      d.base.add(turned([[0, 0], [0.115, 0], [0.12, 0.03], [0.12, y - 0.1], [0, y - 0.1]], 20), { color: 0xc9cf1c, rough: 0.05, glow: 0.7 }, { at: [-0.36, 0.16, 0] });
      for (const h of [0.16, y + 0.05]) d.base.add(cyl(0.13, 0.13, 0.03, 20), BRASS, { at: [-0.36, h, 0] });
    },
    linger: (d) => {
      // Heavy gas bottles hang around the foot.
      d.base.around(
        4,
        turned([[0, 0], [0.07, 0], [0.085, 0.03], [0.085, 0.3], [0.05, 0.36], [0.03, 0.38], [0.03, 0.42], [0, 0.42]], 16),
        { color: 0xe2ebee, metal: 0.2, rough: 0.35 },
        { radius: 0.5, at: [0, 0.04, 0], start: 0.15 }
      );
      for (const y of [0.13, 0.31]) d.base.around(4, cyl(0.091, 0.091, 0.03, 16), ORANGE, { radius: 0.5, at: [0, y, 0], start: 0.15 });
      d.base.around(4, box(0.012, 0.08, 0.05, 0.004), ACID, { radius: 0.587, at: [0, 0.22, 0], start: 0.15 });
    },

    "long-cable": (d) => {
      // A longer spear on a rail that reaches far ahead, and a taller drum.
      const more = 0.26;
      for (const z of SIDES) d.barrel.add(cyl(0.016, 0.016, d.muzzle + more * 0.5, 9), ALLOY, { at: [(d.muzzle + more * 0.5) / 2 - 0.05, -0.02, z * 0.06], rot: AHEAD });
      d.barrel.add(box(0.05, 0.12, 0.17, 0.016), ORANGE, { at: [d.muzzle - 0.05 + more * 0.3, 0.0, 0] });
      for (const [y, z] of d.bores) {
        d.barrel.add(cyl(0.018, 0.018, more, 10), BLADE, { at: [d.muzzle + more / 2 - 0.04, y, z], rot: AHEAD });
        d.barrel.add(turned([[0, 0.17], [0.045, 0], [0, 0]], 4), TUNGSTEN, { at: [d.muzzle + more - 0.05, y, z], rot: AHEAD });
      }
      d.barrel.add(cyl(0.12, 0.12, 0.07, 22), BRASS, { at: [-0.26, 0.14, 0], rot: [PI / 2, 0, 0] });
      d.muzzle += more;
    },
    winch: (d) => {
      // A second drum with its motor on the side.
      for (const z of SIDES) {
        d.barrel.add(cyl(0.085, 0.085, 0.13, 20), TUNGSTEN, { at: [-0.08, -0.05, z * 0.22], rot: [PI / 2, 0, 0] });
        for (const k of [-0.055, 0.055]) d.barrel.add(cyl(0.115, 0.115, 0.022, 20), ORANGE, { at: [-0.08, -0.05, z * 0.22 + k], rot: [PI / 2, 0, 0] });
        d.barrel.add(cyl(0.045, 0.045, 0.06, 14), ALLOY, { at: [-0.08, -0.05, z * 0.31], rot: [PI / 2, 0, 0] });
        d.barrel.add(limb([[-0.02, 0, z * 0.2], [0.16, 0.04, z * 0.14], [0.3, 0.06, z * 0.03]], 0.01, 0.01, 5, 6), { ...ION, glow: 1.2 });
      }
    },
    barbs: (d) => {
      // The tip opens into four hooks.
      for (const [y, z] of d.bores) {
        for (let i = 0; i < 4; i++) {
          const a = PI / 4 + (i * PI) / 2;
          const at = (x: number, r: number): [number, number, number] => [d.muzzle + x, y + Math.sin(a) * r, z + Math.cos(a) * r];
          d.barrel.add(limb([at(0.05, 0.01), at(-0.07, 0.07), at(-0.2, 0.11)], 0.02, 0.004, 6, 7), i % 2 ? ORANGE : ALLOY);
        }
        d.barrel.add(cyl(0.036, 0.03, 0.06, 12), BRASS, { at: [d.muzzle - 0.04, y, z], rot: AHEAD });
      }
    },
    net: (d) => {
      // A folded net sits around the spear.
      const x = d.muzzle * 0.62;
      const y = d.bores[0][0];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        d.barrel.add(
          limb([[x - 0.12, y + Math.sin(a) * 0.05, Math.cos(a) * 0.05], [x, y + Math.sin(a) * 0.13, Math.cos(a) * 0.13], [x + 0.16, y + Math.sin(a) * 0.05, Math.cos(a) * 0.05]], 0.013, 0.013, 6, 8),
          ALLOY
        );
        d.barrel.add(ball(0.027, 9), ORANGE, { at: [x + 0.02, y + Math.sin(a) * 0.135, Math.cos(a) * 0.135] });
      }
      for (const [k, r] of [[-0.05, 0.1], [0.07, 0.115]]) d.barrel.add(ring(r, 0.01, 22), ALLOY, { at: [x + k, y, 0], rot: [0, 0, PI / 2] });
    },

    "strong-pull": (d) => {
      // Magnets on the claws, wound with copper.
      const y = d.headY;
      d.base.around(3, box(0.1, 0.2, 0.13, 0.024), ALLOY, { radius: 0.5, at: [0, y, 0], start: PI / 3 });
      d.base.around(3, box(0.06, 0.055, 0.17, 0.012), ORANGE, { radius: 0.455, at: [0, y + 0.075, 0], start: PI / 3 });
      d.base.around(3, box(0.06, 0.055, 0.17, 0.012), COPPER, { radius: 0.455, at: [0, y - 0.075, 0], start: PI / 3 });
      d.base.around(3, limb([[0.46, 0.05, 0], [0.58, y * 0.5, 0], [0.5, y - 0.08, 0]], 0.034, 0.03, 8, 9), DARK, { radius: 0, start: PI / 3 });
    },
    "wide-ring": (d) => {
      // A wide ring around everything.
      const y = d.headY - 0.04;
      d.base.add(ring(0.6, 0.028, 56), ALLOY, { at: [0, y, 0] });
      d.base.add(ring(0.6, 0.012, 56), WELL, { at: [0, y + 0.032, 0] });
      d.base.around(8, box(0.08, 0.075, 0.1, 0.016), ORANGE, { radius: 0.6, at: [0, y, 0] });
      d.base.around(4, limb([[0.44, 0.05, 0], [0.62, 0.12, 0], [0.6, y - 0.02, 0]], 0.022, 0.018, 7, 8), DARK, { radius: 0, start: PI / 8 });
    },
    crush: (d) => {
      // A second, heavier core in a cage above the first.
      const y = d.bulk + 0.1;
      d.head.add(ball(0.09, 18), VOID, { at: [0, y, 0] });
      d.head.add(ring(0.105, 0.012, 26), { ...WELL, glow: 3 }, { at: [0, y, 0], rot: [0.5, 0, 0] });
      for (let i = 0; i < 4; i++)
        d.head.around(1, limb([[0.03, -0.14, 0], [0.13, 0, 0], [0.02, 0.15, 0]], 0.014, 0.014, 6, 9), i % 2 ? ORANGE : ALLOY, { radius: 0, at: [0, y, 0], start: (i * PI) / 2 });
      d.head.add(turned([[0, 0.14], [0.04, 0.15], [0.02, 0.22], [0, 0.25]], 12), TUNGSTEN, { at: [0, y, 0] });
    },
    "fast-cycle": (d) => {
      // Four fast pumps around the bowl.
      d.base.around(4, cyl(0.055, 0.06, 0.24, 16), ALLOY, { radius: 0.36, at: [0, 0.17, 0], start: PI / 6 });
      d.base.around(4, cyl(0.064, 0.064, 0.035, 16), ORANGE, { radius: 0.36, at: [0, 0.24, 0], start: PI / 6 });
      d.base.around(4, cyl(0.03, 0.03, 0.1, 12), LAMP, { radius: 0.36, at: [0, 0.32, 0], start: PI / 6 });
      d.base.around(4, limb([[0.36, 0.1, 0], [0.24, 0.14, 0], [0.16, 0.05, 0]], 0.018, 0.018, 7, 7), COPPER, { radius: 0, start: PI / 6 });
    },
  },
};
