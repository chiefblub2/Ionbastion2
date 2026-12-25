import { type BufferGeometry, Color, Group, Mesh } from "three";
import { GENOMES } from "../content/genomes";
import type { Genes } from "../sim/mutation";
import type { BuilderId, Genome, PartId, TowerKind } from "../sim/types";
import { fit } from "./fittings";
import { ACID, COPPER, DARK, EMBER, FROST, ION, LAMP, ORANGE, STEEL, VOLT } from "./palette";
import { shared } from "./shared";
import { AHEAD, CERAMIC, GILT, HAZARD, type Look, PI, SIDES, rank } from "./towers/kit";
import { COMMANDER_LOOKS } from "./towers/commander";
import { ENGINEER_LOOKS } from "./towers/engineer";
import { PILOT_LOOKS } from "./towers/pilot";
import { TRAPPER_LOOKS } from "./towers/trapper";
import { type Finish, Parts, SOLID, TISSUE, ball, box, cyl, limb, plate, ring, slab, turned } from "./surface";
import { grow } from "./xeno";

/** A tower or drill in the scene. `head` turns, `barrel` pitches and recoils, `muzzle` is the tip in barrel space. */
export interface Model {
  root: Group;
  /** What stands on the ground, pulled in to fit the cell. */
  base: Group;
  head: Group;
  barrel: Group;
  /** Distance of the muzzle from the barrel's pivot, and the resting pitch. */
  muzzle: number;
  pitch: number;
  /** How far the barrel kicks back. */
  recoil: number;
  /** Where drones are parked, in the space of `head`. */
  docks?: [number, number, number][];
}

/** `Parts` stay open until the model is built, so a genome can still grow onto them. */
export interface Design {
  base: Parts;
  head: Parts;
  barrel: Parts;
  headY: number;
  barrelAt: [number, number, number];
  muzzle: number;
  pitch: number;
  recoil: number;
  /** Height and side of every barrel, for the parts that go on them. */
  bores: [number, number][];
  /** Size of the main piece: radius of the barrel, widest ring, glass or height of the crystal. */
  bulk: number;
  docks?: [number, number, number][];
}

const ICE: Finish = { color: 0x5aa9d6, rough: 0.05, glow: 0.2 };
const CORE_ICE: Finish = { color: 0x5cc8f5, rough: 0.05, glow: 0.5 };
const BREW: Finish = { color: 0x7fd62a, rough: 0.06, glow: 0.75 };

/** A weapon grows with its level as a whole, beside everything it gains. */
const SIZE = [0.88, 0.94, 1.02, 1.08];
/**
 * A tower keeps to its cell, whatever a level, parts or a genome put on it, so that neighbours never grow into each
 * other: how far its foot reaches from the middle, and how far what turns above it reaches to the side and back.
 */
export const FOOT = 0.46;
export const WIDE = 0.5;
/** Barrels may reach over the edge; what is longer than this counts for less than half. */
const LONG = 0.75;
const GIVE = 0.4;

/** A marksman: lean, on three spread legs, with rails longer than everything else on the field. */
function railgun(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.22, 0], [0.22, 0.07], [0.13, 0.13], [0.1, 0.3], [0.15, 0.4], [0.15, 0.45], [0, 0.45]], 18), DARK);
  const leg = slab([[0.08, 0.14], [0.13, 0.27], [0.46, 0.09], [0.56, 0.05], [0.56, 0], [0.42, 0]], 0.11, 0.018);
  base.around(3, leg, STEEL, { radius: 0, start: PI / 6 });
  base.around(3, box(0.13, 0.05, 0.2, 0.015), coat, { radius: 0.54, at: [0, 0.025, 0], start: PI / 6 });
  base.around(3, limb([[0.12, 0.3, 0], [0.3, 0.24, 0], [0.42, 0.1, 0]], 0.018, 0.018, 6, 6), COPPER, { radius: 0, start: PI / 6 });
  if (level > 1) base.add(ring(0.135, 0.022, 28), ION, { at: [0, 0.3, 0] });
  if (level > 2) {
    base.around(3, slab([[0.12, 0.05], [0.16, 0.16], [0.4, 0.07], [0.42, 0]], 0.2, 0.02), STEEL, { radius: 0, start: -PI / 6 });
    base.around(3, box(0.16, 0.02, 0.03, 0.006), ION, { radius: 0.27, at: [0, 0.135, 0], rot: [0, 0, -0.36], start: -PI / 6 });
  }
  rank(base, level, ION, 0.225, 0.045);

  const head = new Parts();
  head.add(cyl(0.16, 0.17, 0.06, 22), STEEL, { at: [0, 0.03, 0] });
  // A narrow receiver, longer behind than in front.
  for (const side of SIDES) head.add(slab([[-0.38, 0.1], [-0.3, 0.04], [0.16, 0.05], [0.3, 0.15], [0.2, 0.28], [-0.2, 0.33], [-0.4, 0.24]], 0.06, 0.018), coat, { at: [0, 0, side * 0.115] });
  head.add(box(0.2, 0.17, 0.17, 0.03), DARK, { at: [-0.28, 0.18, 0] });
  head.add(cyl(0.05, 0.05, 0.08, 14), ION, { at: [-0.41, 0.18, 0], rot: AHEAD });
  if (level > 1) for (const side of SIDES) {
    head.add(cyl(0.075, 0.075, 0.24, 16), COPPER, { at: [-0.25, 0.22, side * 0.24], rot: AHEAD });
    for (const x of [-0.36, -0.14]) head.add(cyl(0.085, 0.085, 0.035, 16), DARK, { at: [x, 0.22, side * 0.24], rot: AHEAD });
    head.add(cyl(0.08, 0.08, 0.03, 16), ION, { at: [-0.25, 0.22, side * 0.24], rot: AHEAD });
  }
  // Swept radiators spread like wings.
  if (level > 2) for (const side of SIDES) {
    head.add(slab([[0.1, 0], [-0.08, 0.34], [-0.42, 0.52], [-0.36, 0.26], [-0.3, 0]], 0.035, 0.01), coat, { at: [0, 0.3, side * 0.12], rot: [side * (PI / 2 - 0.3), 0, 0] });
    for (const k of [0, 1, 2]) head.add(box(0.2, 0.014, 0.022, 0.004), ION, { at: [-0.2 - k * 0.03, 0.345 + k * 0.03, side * (0.24 + k * 0.09)], rot: [0, side * 0.5, 0] });
  }
  if (level > 3) for (const side of SIDES) {
    head.add(slab([[0.06, 0.28], [0.24, 0.22], [0.42, 0.28], [0.12, 0.42]], 0.05, 0.012), GILT, { at: [0, 0, side * 0.12], rot: [side * 0.3, 0, 0] });
    head.add(limb([[-0.36, 0.3, side * 0.08], [-0.5, 0.5, side * 0.14], [-0.44, 0.72, side * 0.16]], 0.03, 0.008, 6, 8), GILT);
  }

  const length = 0.74 + level * 0.12;
  const barrel = new Parts();
  barrel.add(box(0.36, 0.16, 0.13, 0.03), DARK, { at: [-0.02, 0, 0] });
  const gap = 0.024 + level * 0.005;
  for (const y of SIDES) barrel.add(slab([[0, 0], [length, 0.008], [length - 0.09, 0.06], [0.12, 0.075], [0, 0.075]], 0.08, 0.012), STEEL, { at: [0.08, y * gap, 0], scale: [1, y, 1] });
  barrel.add(box(length - 0.06, 0.018 + level * 0.006, 0.03, 0.006), ION, { at: [0.06 + length / 2, 0, 0] });
  const coils = 1 + level;
  for (let i = 0; i < coils; i++) barrel.add(box(0.05, 0.2, 0.15, 0.022), i % 2 ? COPPER : coat, { at: [0.22 + (i * (length - 0.26)) / coils, 0, 0] });
  // From the third level on, the rails open into a claw.
  if (level > 2) for (const y of SIDES) for (const z of SIDES) barrel.add(slab([[-0.26, 0], [0.02, 0.05], [0.13, 0.02], [0.02, 0.1], [-0.24, 0.05]], 0.03, 0.008), level > 3 ? GILT : coat, { at: [0.06 + length, y * 0.05, z * 0.045], scale: [1, y, 1], rot: [y * z * 0.5, 0, 0] });
  return { base, head, barrel, headY: 0.45, barrelAt: [0, 0.18, 0], muzzle: 0.08 + length, pitch: 0, recoil: 0.14, bores: [[0, 0]], bulk: 0.09 };
}

/** A bunker: square, sunk behind sloped walls, with the fattest barrel; two of them from the third level on. */
function mortar(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(box(0.92, 0.07, 0.92, 0.03), DARK, { at: [0, 0.03, 0] });
  const high = 0.18 + level * 0.025;
  base.around(4, slab([[0.3, 0.05], [0.47, 0.05], [0.41, high], [0.33, high + 0.03], [0.29, high]], 0.66, 0.02), coat, { radius: 0 });
  base.around(4, box(0.17, high + 0.05, 0.17, 0.035), DARK, { radius: 0.52, at: [0, high / 2 + 0.03, 0], rot: [0, PI / 4, 0], start: PI / 4 });
  base.around(4, box(0.02, 0.05, 0.3, 0.008), EMBER, { radius: 0.442, at: [0, 0.12, 0], rot: [0, 0, 0.35], start: PI / 2 });
  if (level > 1) base.around(4, slab([[0, 0], [0.2, 0], [0.05, high + 0.02], [0, high + 0.05]], 0.12, 0.02), STEEL, { radius: 0.5, start: PI / 4 });
  if (level > 2) base.around(4, box(0.09, 0.1, 0.5, 0.02), STEEL, { radius: 0.385, at: [0, high + 0.04, 0], rot: [0, 0, 0.3] });
  if (level > 3) base.around(4, turned([[0.07, 0], [0.075, 0.05], [0.03, 0.12], [0, 0.17]], 6), GILT, { radius: 0.52, at: [0, high + 0.05, 0], start: PI / 4 });
  rank(base, level, EMBER, 0.475, 0.055);

  const twin = level > 2;
  const wide = [0.135, 0.17, 0.135, 0.155][level - 1];
  const length = [0.4, 0.48, 0.5, 0.58][level - 1];
  const apart = twin ? wide * 1.22 : 0;
  const head = new Parts();
  head.add(cyl(0.29, 0.29, 0.08, 24), STEEL, { at: [0, 0.04, 0] });
  for (const side of SIDES) {
    const z = side * (apart + wide + 0.08);
    head.add(slab([[-0.22, 0.05], [0.2, 0.05], [0.12, 0.28], [-0.02, 0.37], [-0.18, 0.28]], 0.1, 0.022), coat, { at: [0, 0, z] });
    head.add(cyl(0.09, 0.09, 0.04, 18), DARK, { at: [-0.02, 0.24, z + side * 0.055], rot: [PI / 2, 0, 0] });
    head.add(cyl(0.045, 0.045, 0.05, 12), EMBER, { at: [-0.02, 0.24, z + side * 0.06], rot: [PI / 2, 0, 0] });
  }
  // Shells wait upright behind the breech.
  const shells = [0, 3, 4, 6][level - 1];
  if (shells) head.add(box(0.15, 0.13, shells * 0.095, 0.02), DARK, { at: [-0.31, 0.11, 0] });
  for (let i = 0; i < shells; i++) head.add(turned([[0, 0.27], [0.022, 0.23], [0.042, 0.14], [0.042, 0], [0, 0]], 12), i % 2 ? COPPER : GILT, { at: [-0.31, 0.15, (i - (shells - 1) / 2) * 0.093] });

  const barrel = new Parts();
  for (const z of twin ? [-apart, apart] : [0]) {
    const tube = turned([[0, -0.17], [wide, -0.15], [wide * 1.2, -0.05], [wide * 1.2, 0.07], [wide, 0.12], [wide * 0.96, length - 0.12], [wide * 1.24, length - 0.09], [wide * 1.24, length], [wide * 0.84, length], [wide * 0.78, length - 0.16], [0, length - 0.18]], 22);
    barrel.add(tube, DARK, { at: [0, 0, z], rot: AHEAD });
    barrel.add(cyl(wide * 0.76, wide * 0.76, 0.01, 18), { ...EMBER, glow: 1.7 }, { at: [length - 0.15, 0, z], rot: AHEAD });
    for (let i = 0; i < level; i++) barrel.add(cyl(wide * 1.12, wide * 1.12, 0.04, 22), i % 2 ? COPPER : coat, { at: [0.15 + (i * (length - 0.28)) / level, 0, z], rot: AHEAD });
    if (level > 3) barrel.add(ring(wide * 1.22, 0.026, 26), GILT, { at: [length - 0.02, 0, z], rot: [0, 0, PI / 2] });
  }
  return { base, head, barrel, headY: 0.13, barrelAt: [-0.02, 0.24, 0], muzzle: length, pitch: 0.98, recoil: 0.1, bores: twin ? [[0, -apart], [0, apart]] : [[0, 0]], bulk: wide };
}

/** A mast: the tallest of all, thin, under a stack of copper rings. Nothing turns: lightning leaves from the top. */
function arc(level: number, coat: Finish): Design {
  const base = new Parts();
  const h = 0.6 + level * 0.15;
  base.add(plate(0.34, 0.07, 3, 0.02), DARK);
  // Three thin struts meet under the crown.
  base.around(3, slab([[0.42, 0], [0.5, 0], [0.13, h], [0.07, h]], 0.055, 0.014), coat, { radius: 0, start: PI / 2 });
  base.around(3, plate(0.1, 0.05, 6, 0.012), DARK, { radius: 0.47, start: PI / 2 });
  // Ribbed ceramic carries the charge up, wound with copper.
  const ribs: [number, number][] = [[0.13, 0.05]];
  for (let y = 0.1; y < h - 0.08; y += 0.075) ribs.push([0.1 - y * 0.035, y], [0.055, y + 0.02], [0.055, y + 0.05]);
  base.add(turned([...ribs, [0.05, h], [0, h]], 16), CERAMIC);
  for (let i = 0; i < 2 + level * 2; i++) base.add(ring(0.17 - i * 0.009, 0.02, 22), COPPER, { at: [0, 0.14 + i * 0.052, 0] });
  // Electrodes around the foot throw sparks at each other.
  if (level > 1) {
    base.around(3, turned([[0.07, 0], [0.05, 0.05], [0.028, 0.12], [0.04, 0.17], [0.024, 0.25], [0, 0.25]], 12), CERAMIC, { radius: 0.36, at: [0, 0.03, 0], start: PI / 6 });
    base.around(3, ball(0.06 + level * 0.006, 12), VOLT, { radius: 0.36, at: [0, 0.32, 0], start: PI / 6 });
  }
  if (level > 2) base.add(ring(0.36, 0.022, 36), coat, { at: [0, 0.06, 0] }).add(ring(0.25, 0.014, 32), VOLT, { at: [0, h * 0.52, 0] });
  rank(base, level, VOLT, 0.36, 0.03);

  const head = new Parts();
  // One broad ring more per level, the widest at the bottom.
  const rings = Math.min(3, level);
  for (let i = 0; i < rings; i++) {
    const r = 0.17 + (rings - 1 - i) * 0.075;
    head.add(ring(r, 0.05, 30), COPPER, { at: [0, i * 0.125, 0] });
    head.add(cyl(r, r, 0.02, 24), DARK, { at: [0, i * 0.125, 0] });
  }
  const top = (rings - 1) * 0.125 + 0.13;
  head.add(cyl(0.03, 0.05, top, 10), STEEL, { at: [0, top / 2, 0] });
  head.add(ball(0.09 + level * 0.012, 20), VOLT, { at: [0, top + 0.05, 0] });
  if (level > 2) {
    head.around(4, limb([[0.3, 0, 0], [0.46, 0.08, 0], [0.45, 0.28, 0], [0.34, 0.38, 0]], 0.028, 0.01, 6, 9), coat, { radius: 0 });
    head.around(4, ball(0.042, 10), VOLT, { radius: 0.34, at: [0, 0.39, 0] });
  }
  if (level > 3) head.add(ring(0.33, 0.018, 40), GILT, { at: [0, top + 0.05, 0], rot: [-0.35, 0, 0.25] }).add(ring(0.27, 0.014, 40), GILT, { at: [0, top + 0.05, 0], rot: [0.5, 0, -0.4] });
  return { base, head, barrel: new Parts().add(cyl(0.012, 0.012, 0.03, 6), STEEL), headY: h, barrelAt: [0, top + 0.05, 0], muzzle: 0.02, pitch: 0, recoil: 0, bores: [], bulk: 0.17 + (rings - 1) * 0.075 };
}

/** A still: round glass full of acid, more vessels with every level, and a wide funnel. */
function acid(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.44, 0], [0.46, 0.06], [0.4, 0.13], [0.28, 0.16], [0.26, 0.22], [0, 0.22]], 26), DARK);
  // Pipes run round the drum; what leaks glows in the gutter.
  base.add(ring(0.375, 0.02, 36), { ...BREW, glow: 1.2 }, { at: [0, 0.14, 0] });
  base.around(5, limb([[0.24, 0.2, 0], [0.4, 0.24, 0.05], [0.47, 0.12, 0.1], [0.46, 0.0, 0.14]], 0.032, 0.032, 7, 9), COPPER, { radius: 0, start: 0.2 });
  if (level > 1) base.around(5, cyl(0.05, 0.05, 0.1, 12), coat, { radius: 0.43, at: [0, 0.08, 0], start: 0.8 });
  if (level > 2) base.around(5, turned([[0.06, 0], [0.07, 0.05], [0.05, 0.1], [0, 0.14]], 12), BREW, { radius: 0.43, at: [0, 0.12, 0], start: 0.8 });
  rank(base, level, ACID, 0.45, 0.05);

  const head = new Parts();
  head.add(cyl(0.25, 0.27, 0.06, 24), STEEL, { at: [0, 0.03, 0] });
  /** A glass ball in a cage of two hoops under a valve. */
  const vessel = (x: number, y: number, z: number, r: number) => {
    head.add(ball(r, 18), BREW, { at: [x, y, z] });
    head.add(ring(r * 1.03, 0.016, 26), coat, { at: [x, y, z] });
    head.add(ring(r * 1.03, 0.014, 26), DARK, { at: [x, y, z], rot: [PI / 2, 0, 0] }).add(ring(r * 1.03, 0.014, 26), DARK, { at: [x, y, z], rot: [0, 0, PI / 2] });
    head.add(turned([[r * 0.45, 0], [r * 0.42, 0.04], [0.025, 0.06], [0.025, 0.1], [0, 0.1]], 14), DARK, { at: [x, y + r * 0.92, z] });
    head.add(cyl(r * 0.6, r * 0.75, y - r * 0.7, 14), DARK, { at: [x, (y - r * 0.7) / 2, z] });
  };
  const big = 0.17 + level * 0.018;
  vessel(-0.1, 0.12 + big, 0, big);
  if (level > 1) for (const side of SIDES) vessel(-0.14, 0.17 + level * 0.015, side * (big + 0.13), 0.1 + level * 0.012);
  if (level > 2) for (const side of SIDES) {
    head.add(cyl(0.065, 0.065, 0.46, 14), BREW, { at: [-0.4, 0.3, side * 0.11] });
    for (const y of [0.07, 0.3, 0.53]) head.add(cyl(0.078, 0.078, 0.045, 14), coat, { at: [-0.4, y, side * 0.11] });
    head.add(limb([[-0.4, 0.54, side * 0.11], [-0.38, 0.68, side * 0.08], [-0.2, 0.66, side * 0.03], [-0.1, 0.5, 0]], 0.022, 0.022, 6, 9), COPPER);
  }
  if (level > 3) {
    head.add(ring(big * 1.25, 0.022, 32), GILT, { at: [-0.1, 0.12 + big, 0], rot: [0.5, 0, 0.3] });
    for (const side of SIDES) head.add(turned([[0.075, 0], [0.05, 0.08], [0.02, 0.1], [0.012, 0.2], [0, 0.2]], 12), GILT, { at: [-0.4, 0.54, side * 0.11] });
  }
  head.add(slab([[0.02, 0.05], [0.26, 0.05], [0.28, 0.16], [0.16, 0.26], [0.04, 0.26]], 0.2, 0.025), coat);

  const length = 0.24 + level * 0.035;
  const barrel = new Parts();
  const nozzle = 0.1 + level * 0.014;
  for (const z of level > 2 ? [-0.085, 0.085] : [0]) {
    barrel.add(cyl(0.055, 0.075, length, 16), DARK, { at: [length / 2, 0, z], rot: AHEAD });
    barrel.add(turned([[0.045, -0.02], [nozzle, 0.12], [nozzle * 1.08, 0.13], [nozzle * 0.85, 0.12], [0.03, 0.01]], 18), coat, { at: [length - 0.05, 0, z], rot: AHEAD });
    barrel.add(cyl(nozzle * 0.72, nozzle * 0.72, 0.01, 14), ACID, { at: [length + 0.035, 0, z], rot: AHEAD });
  }
  return { base, head, barrel, headY: 0.21, barrelAt: [0.17, 0.17, 0], muzzle: length + 0.09, pitch: -0.1, recoil: 0.04, bores: level > 2 ? [[0, -0.085], [0, 0.085]] : [[0, 0]], bulk: big };
}

/** A wide battery: two gun pods far apart, a cabin with a radar dish between them. */
function flak(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(cyl(0.4, 0.44, 0.09, 28), DARK, { at: [0, 0.045, 0] });
  base.around(12, box(0.05, 0.07, 0.09, 0.01), STEEL, { radius: 0.43, at: [0, 0.05, 0] });
  base.add(cyl(0.3, 0.34, 0.14, 24), STEEL, { at: [0, 0.14, 0] });
  if (level > 1) base.add(ring(0.35, 0.018, 36), EMBER, { at: [0, 0.1, 0] });
  if (level > 2) base.around(4, slab([[0.3, 0], [0.6, 0], [0.57, 0.08], [0.36, 0.16]], 0.16, 0.02), coat, { radius: 0, start: PI / 4 });
  rank(base, level, EMBER, 0.46, 0.05);

  const head = new Parts();
  const span = 0.29 + level * 0.015;
  head.add(box(0.36, 0.07, span * 2, 0.02), DARK, { at: [0, 0.05, 0] });
  head.add(slab([[-0.26, 0.06], [0.18, 0.06], [0.22, 0.16], [0.08, 0.27], [-0.2, 0.27], [-0.28, 0.2]], 0.24, 0.025), coat);
  for (const x of [-0.17, -0.07, 0.03]) head.add(box(0.045, 0.015, 0.2, 0.004), HAZARD, { at: [x, 0.273, 0], rot: [0, 0.5, 0] });
  head.add(box(0.02, 0.06, 0.15, 0.008), EMBER, { at: [0.165, 0.2, 0], rot: [0, 0, 0.75] });
  // The dish grows until it shades the cabin.
  const dish = 0.13 + level * 0.022;
  head.add(cyl(0.02, 0.03, 0.2, 10), STEEL, { at: [-0.18, 0.36, 0] });
  head.add(turned([[0, 0], [dish * 0.55, 0.02], [dish, 0.09], [dish * 0.96, 0.1], [dish * 0.5, 0.035], [0, 0.02]], 22), CERAMIC, { at: [-0.18, 0.46, 0], rot: [0, 0, -0.75] });
  head.add(cyl(0.008, 0.008, 0.13, 6), STEEL, { at: [-0.14, 0.51, 0], rot: [0, 0, -0.75] }).add(ball(0.025, 8), EMBER, { at: [-0.09, 0.56, 0] });

  const length = 0.4 + level * 0.05;
  const barrel = new Parts();
  barrel.add(cyl(0.035, 0.035, span * 2, 12), STEEL, { rot: [PI / 2, 0, 0] });
  const [rows, columns] = [[[0], [0]], [[-0.05, 0.05], [0]], [[-0.055, 0.055], [-0.05, 0.05]], [[-0.075, 0, 0.075], [-0.055, 0.055]]][level - 1];
  for (const side of SIDES) {
    const z = side * (span + 0.03);
    barrel.add(box(0.32, 0.13 + rows.length * 0.04, 0.12 + columns.length * 0.035, 0.03), coat, { at: [-0.02, 0, z] });
    for (const x of [-0.11, -0.01]) barrel.add(box(0.04, 0.14 + rows.length * 0.04, 0.13 + columns.length * 0.035, 0.01), HAZARD, { at: [x, 0, z] });
    for (const y of rows) for (const c of columns) {
      barrel.add(cyl(0.024, 0.032, length, 10), STEEL, { at: [0.1 + length / 2, y, z + c], rot: AHEAD });
      barrel.add(cyl(0.043, 0.036, 0.1, 10), DARK, { at: [0.07 + length, y, z + c], rot: AHEAD });
      barrel.add(cyl(0.03, 0.03, 0.01, 8), EMBER, { at: [0.122 + length, y, z + c], rot: AHEAD });
    }
    // Drums of ammunition hang outside.
    if (level > 1) barrel.add(cyl(0.1, 0.1, 0.09, 18), COPPER, { at: [-0.03, -0.03, z + side * (0.09 + columns.length * 0.02)], rot: [PI / 2, 0, 0] });
    if (level > 3) barrel.add(slab([[-0.2, 0.1], [0.36, 0.12], [0.26, 0.19], [-0.16, 0.22]], 0.2, 0.02), GILT, { at: [0, 0.02, z] });
  }
  return { base, head, barrel, headY: 0.2, barrelAt: [0.02, 0.2, 0], muzzle: 0.13 + length, pitch: 0.62, recoil: 0.07, bores: SIDES.flatMap((s) => rows.flatMap((y) => columns.map((c): [number, number] => [y, s * (span + 0.03) + c]))), bulk: span + 0.03 };
}

/** No gun at all: a crystal growing out of a frozen basin, larger with every level. The head turns slowly on its own. */
function cryo(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.44, 0], [0.48, 0.05], [0.47, 0.13], [0.4, 0.16], [0.34, 0.09], [0, 0.07]], 8), coat);
  base.add(cyl(0.35, 0.35, 0.02, 24), { ...ICE, glow: 0.12 }, { at: [0, 0.095, 0] });
  // Ice breaks out over the rim.
  const spikes = 3 + level * 3;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * PI * 2 + (i % 2) * 0.2;
    const s = 0.7 + ((i * 7) % 5) * 0.13 + level * 0.07;
    base.add(turned([[0.055, 0], [0.045, 0.14], [0, 0.3]], 5), ICE, { at: [Math.cos(a) * 0.38, 0.06, Math.sin(a) * 0.38], rot: [Math.sin(a) * 0.65, a, -Math.cos(a) * 0.65], scale: s });
  }
  base.around(4, box(0.09, 0.13, 0.13, 0.02), DARK, { radius: 0.45, at: [0, 0.08, 0], start: PI / 4 });
  if (level > 1) base.around(4, limb([[0.46, 0.1, 0], [0.56, 0.3, 0], [0.5, 0.52 + level * 0.04, 0]], 0.045, 0.012, 7, 9), coat, { radius: 0, start: PI / 4 });
  if (level > 1) base.around(4, ball(0.035, 10), FROST, { radius: 0.5, at: [0, 0.53 + level * 0.04, 0], start: PI / 4 });
  rank(base, level, FROST, 0.45, 0.05);

  const head = new Parts();
  const crystal = (h: number, w: number) => turned([[0, -h * 0.45], [w, -h * 0.12], [w * 0.86, h * 0.22], [0, h * 0.55]], 6);
  const tall = 0.48 + level * 0.14;
  head.add(crystal(tall, 0.1 + level * 0.024), CORE_ICE);
  for (let i = 0; i < 2 + level; i++) {
    const a = (i / (2 + level)) * PI * 2 + 0.4;
    head.add(crystal(tall * (0.5 + (i % 3) * 0.09), 0.065 + level * 0.008), ICE, { at: [Math.cos(a) * 0.13, -tall * 0.16, Math.sin(a) * 0.13], rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] });
  }
  if (level > 2) {
    head.add(ring(0.33, 0.02, 44), coat, { rot: [0.3, 0, 0.1] });
    head.around(3, crystal(0.26, 0.05), CORE_ICE, { radius: 0.34, at: [0, 0.02, 0] });
  }
  if (level > 3) head.add(ring(0.42, 0.018, 48), GILT, { at: [0, 0.06, 0], rot: [-0.35, 0, -0.2] });
  return { base, head, barrel: new Parts().add(ball(0.01, 6), FROST), headY: 0.34 + level * 0.06, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], bulk: tall };
}

/** A derrick over the deposit; bins, a second engine and armoured legs come with the levels. */
function drill(level: number, coat: Finish): Design {
  const base = new Parts();
  const wide = level > 2 ? 0.095 : 0.06;
  base.around(4, slab([[0.42, 0.02], [0.49, 0.02], [0.24, 0.66], [0.17, 0.66], [0.17, 0.6]], wide, 0.012), level > 2 ? coat : CERAMIC, { radius: 0, start: PI / 4 });
  base.around(4, plate(0.075 + level * 0.008, 0.045, 6, 0.012), DARK, { radius: 0.45, start: PI / 4 });
  base.add(ring(0.22, 0.03, 24), DARK, { at: [0, 0.62, 0] });
  base.add(ring(0.33, 0.016, 28), STEEL, { at: [0, 0.38, 0] });
  // Bins full of ore between the legs.
  const bins = [0, 1, 2, 4][level - 1];
  for (let i = 0; i < bins; i++) {
    base.around(1, box(0.17, 0.19, 0.26, 0.025), coat, { radius: 0.41, at: [0, 0.095, 0], start: (i * PI) / (bins > 2 ? 2 : 1) });
    for (const z of [-0.075, 0, 0.075]) base.around(1, ball(0.055, 6), { color: 0x59f0c8, rough: 0.3, glow: 0.7 }, { radius: 0.41, at: [0, 0.195, z], start: (i * PI) / (bins > 2 ? 2 : 1) });
  }
  if (level > 2) base.around(4, slab([[0.3, 0], [0.56, 0], [0.54, 0.09], [0.4, 0.28]], 0.05, 0.012), STEEL, { radius: 0, start: PI / 4 });
  if (level > 3) base.add(ring(0.33, 0.018, 32), ION, { at: [0, 0.43, 0] });

  const head = new Parts();
  const tall = 0.2 + level * 0.03;
  head.add(turned([[0.16, 0], [0.2, 0.04], [0.2, tall], [0.13, tall + 0.07], [0, tall + 0.08]], 20), coat);
  head.add(ring(0.202, 0.014, 26), LAMP, { at: [0, 0.07, 0] });
  head.add(box(0.14, 0.1, 0.13, 0.02), DARK, { at: [0.2, 0.14, 0] });
  head.add(cyl(0.028, 0.028, 0.2, 10), STEEL, { at: [-0.07, tall + 0.12, 0.05] });
  if (level > 1) for (const side of SIDES) head.add(cyl(0.075, 0.075, 0.28, 14), CERAMIC, { at: [-0.03, 0.14, side * 0.26] }).add(cyl(0.08, 0.08, 0.03, 14), LAMP, { at: [-0.03, 0.2, side * 0.26] });
  if (level > 2) {
    head.add(turned([[0.13, 0], [0.15, 0.05], [0.13, 0.16], [0.06, 0.2], [0, 0.2]], 16), DARK, { at: [0, tall + 0.05, 0] });
    head.add(ring(0.145, 0.016, 24), ION, { at: [0, tall + 0.13, 0] });
  }
  if (level > 3) head.around(4, slab([[0.18, 0.02], [0.29, 0.06], [0.29, 0.22], [0.18, 0.3]], 0.06, 0.012), GILT, { radius: 0, start: PI / 4 });

  // The auger: a cone with a spiral of cutting blades.
  const auger = new Parts();
  const bite = 0.1 + level * 0.022;
  auger.add(cyl(0.05, 0.05, 0.5, 12), STEEL, { at: [0, -0.1, 0] });
  auger.add(cyl(bite, 0.005, 0.24, 14), DARK, { at: [0, -0.46, 0] });
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    auger.add(box(bite * 1.3 - t * 0.05, 0.02, 0.05, 0.005), level > 2 ? GILT : COPPER, { at: [Math.cos(i * 0.8) * bite * 0.55, -0.22 - t * 0.28, -Math.sin(i * 0.8) * bite * 0.55], rot: [0.35, i * 0.8, 0] });
  }
  return { base, head, barrel: auger, headY: 0.6, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], bulk: 0 };
}

/** How slowed aliens look, by builder. */
export const SLOW: Record<BuilderId, [number, number, number]> = { gunner: [0.55, 0.8, 0.95], trapper: TRAPPER_LOOKS.slow, pilot: PILOT_LOOKS.slow, engineer: ENGINEER_LOOKS.slow, commander: COMMANDER_LOOKS.slow };
export const LOOKS: Record<TowerKind | "drill", Look> = {
  railgun: { coat: { color: 0xc6d2da, metal: 0.15, rough: 0.45 }, gleam: 0x3fd8ff, foot: 0.5, design: railgun },
  mortar: { coat: { color: 0xa14f26, metal: 0.15, rough: 0.6 }, gleam: 0xff7a26, foot: 0.56, design: mortar },
  arc: { coat: { color: 0x57488c, metal: 0.15, rough: 0.4 }, gleam: 0xa488ff, foot: 0.5, design: arc },
  acid: { coat: { color: 0x5b7a34, metal: 0.15, rough: 0.5 }, gleam: 0x9dff2e, foot: 0.52, design: acid },
  flak: { coat: { color: 0xd2a021, metal: 0.15, rough: 0.5 }, gleam: 0xffb050, foot: 0.52, design: flak },
  cryo: { coat: { color: 0x7fa9c4, metal: 0.15, rough: 0.35 }, gleam: 0x7fdcff, foot: 0.5, design: cryo },
  drill: { coat: ORANGE, gleam: 0, foot: 0.5, design: drill },
  ...TRAPPER_LOOKS.towers,
  ...PILOT_LOOKS.towers,
  ...ENGINEER_LOOKS.towers,
  ...COMMANDER_LOOKS.towers,
};
/** Factors that keep a tower in its cell: for the width of its foot, for its head, for the length of its barrel. */
interface Fitted {
  foot: number;
  top: number;
  length: number;
}
const cache = new Map<string, Omit<Design, "base" | "head" | "barrel"> & Record<"base" | "head" | "barrel", ReturnType<Parts["build"]>> & Fitted>();

function keepToCell({ base, head, barrel, barrelAt, pitch }: Design, size: number): Fitted {
  const most = (parts: Parts, of: (x: number, y: number, z: number) => number) => parts.reach(of) * size;
  const back = Math.max(most(head, (x) => -x), most(barrel, (x, y) => -(barrelAt[0] + x * Math.cos(pitch) - y * Math.sin(pitch))));
  const side = Math.max(most(head, (_, __, z) => Math.abs(z)), most(barrel, (_, __, z) => Math.abs(z + barrelAt[2])));
  const top = Math.min(1, WIDE / Math.max(side, back, 0.01));
  const front = most(barrel, (x) => x * Math.cos(pitch)) * top;
  return { foot: Math.min(1, FOOT / most(base, (x, _, z) => Math.hypot(x, z))), top, length: front > LONG ? (LONG + (front - LONG) * GIVE) / front : 1 };
}

/** What becomes of the paint once a genome has taken hold: it turns to hide, but keeps the colour that tells the towers apart. */
function overgrown(coat: Finish, genome: Genome): Finish {
  const color = new Color(coat.color).lerp(new Color(GENOMES[genome].color), 0.12).lerp(new Color(0x3a1c44), 0.14);
  return { color: color.getHex(), rough: genome === "chitin" ? 0.4 : 0.28, skin: genome === "chitin" ? "chitin" : "flesh" };
}

/** What a tower's look depends on, as a key. */
export const lookKey = ({ genome, second = false, twin, parts = [] }: Genes) => `${genome}-${second}-${twin}-${parts.join("+")}`;

/** A piece of a tower that can be new on it. */
export type Piece = PartId | "genome" | "twin";
type Sizes = Record<"base" | "head" | "barrel", number>;

/** Builds a tower piece by piece: the weapon, its parts, then whatever grows over them. `seen` is told what every piece added. */
function assemble(kind: TowerKind | "drill", level: number, { genome, second = false, twin, parts = [] }: Genes, seen?: (piece: Piece, design: Design, from: Sizes) => void) {
  const coat = genome ? overgrown(LOOKS[kind].coat, genome) : LOOKS[kind].coat;
  const design = LOOKS[kind].design(level, coat);
  if (kind === "drill") return design;
  const add = (piece: Piece, work: () => void) => {
    const from = { base: design.base.length, head: design.head.length, barrel: design.barrel.length };
    work();
    seen?.(piece, design, from);
  };
  for (const part of parts) add(part, () => fit(design, kind, part, level, coat));
  if (genome) add("genome", () => grow(design, kind, genome, level + (second ? 2 : 0)));
  if (genome && twin) add("twin", () => grow(design, kind, twin, 1, true));
  return design;
}

/** The shapes of one piece alone, to light it up; they belong to the caller. */
export function pieceOf(kind: TowerKind, level: number, genes: Genes, wanted: Piece) {
  const out: Partial<Record<keyof Sizes, BufferGeometry>> = {};
  assemble(kind, level, genes, (piece, design, from) => {
    if (piece !== wanted) return;
    for (const where of ["base", "head", "barrel"] as const) if (design[where].length > from[where]) out[where] = design[where].slice(from[where], design[where].length).build();
  });
  return out;
}

export function createModel(kind: TowerKind | "drill", level: number, genes: Genes = {}): Model {
  const { genome } = genes;
  const key = `${kind}-${level}-${lookKey(genes)}`;
  let d = cache.get(key);
  if (!d) {
    const design = assemble(kind, level, genes);
    d = { ...design, base: shared(design.base.build()), head: shared(design.head.build()), barrel: shared(design.barrel.build()), ...(kind === "drill" ? { foot: 1, top: 1, length: 1 } : keepToCell(design, SIZE[level - 1])) };
    cache.set(key, d);
  }
  const mesh = (g: ReturnType<Parts["build"]>) => {
    const m = new Mesh(g, genome ? TISSUE : SOLID);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const root = new Group();
  const base = new Group();
  const head = new Group();
  const barrel = new Group();
  root.scale.setScalar(SIZE[level - 1]);
  base.scale.set(d.foot, 1, d.foot);
  head.position.y = d.headY;
  head.scale.setScalar(d.top);
  barrel.scale.x = d.length;
  barrel.position.set(...d.barrelAt);
  barrel.rotation.z = d.pitch;
  barrel.add(mesh(d.barrel));
  head.add(mesh(d.head), barrel);
  base.add(mesh(d.base));
  root.add(base, head);
  return { root, base, head, barrel, muzzle: d.muzzle, pitch: d.pitch, recoil: d.recoil, docks: d.docks };
}
