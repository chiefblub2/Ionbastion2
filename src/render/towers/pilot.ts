import type { PilotPart, PilotTower } from "../../sim/types";
import type { Design } from "../models";
import { ACID, COPPER, DARK, EMBER, ION, ORANGE, RUBBER, STEEL, VOLT } from "../palette";
import { type Finish, Parts, ball, box, cyl, limb, plate, ring, slab, turned } from "../surface";
import { AHEAD, ALLOY, BRASS, CERAMIC, GILT, HAZARD, type Looks, PI, SIDES, TUNGSTEN, rank } from "./kit";

type Spot = [number, number, number];
const GLASS: Finish = { color: 0x10181c, rough: 0.12, metal: 0.2, grain: 0 };
const TOW: Finish = { color: 0x35e6c8, rough: 0.25, glow: 2 };
const JUICE: Finish = { color: 0x8fdc34, rough: 0.08, glow: 0.7 };
const SCAN: Finish = { color: 0xff5a4a, rough: 0.3, glow: 2.6 };

const COATS: Record<PilotTower, Finish> = {
  fighter: { color: 0xd3dade, metal: 0.15, rough: 0.4 },
  bomber: { color: 0xa8482a, metal: 0.15, rough: 0.55 },
  shocker: { color: 0x64509c, metal: 0.15, rough: 0.4 },
  sprayer: { color: 0x668a34, metal: 0.15, rough: 0.5 },
  hunter: { color: 0xd8a524, metal: 0.15, rough: 0.45 },
  tractor: { color: 0x2f8288, metal: 0.15, rough: 0.4 },
};

/** A rotor in its ring. */
function rotor(p: Parts, at: Spot, r: number, coat: Finish, light: Finish) {
  p.add(ring(r, r * 0.16, 18), coat, { at });
  p.add(cyl(r * 0.92, r * 0.92, 0.004, 18), { color: 0x232a2e, rough: 0.4, metal: 0.3 }, { at });
  for (const rot of [0.4, 0.4 + PI / 2]) p.add(box(r * 1.8, 0.012, r * 0.26, 0.003), STEEL, { at: [at[0], at[1] + 0.008, at[2]], rot: [0, rot, 0] });
  p.add(cyl(r * 0.2, r * 0.24, 0.03, 10), light, { at: [at[0], at[1] + 0.012, at[2]] });
}

/** The drones themselves, their nose along +x and about half a cell wide. */
export const DRONES: Record<PilotTower, (p: Parts, at?: Spot) => Parts> = {
  /** A dart with two rotors in swept wings. */
  fighter: (p, [x, y, z] = [0, 0, 0]) => {
    const coat = COATS.fighter;
    p.add(slab([[-0.2, -0.02], [0.06, -0.035], [0.28, -0.01], [0.1, 0.045], [-0.1, 0.06], [-0.2, 0.03]], 0.085, 0.018), coat, { at: [x, y, z] });
    p.add(slab([[0.03, 0.02], [0.15, 0.015], [0.08, 0.052], [0.02, 0.058]], 0.06, 0.008), GLASS, { at: [x, y + 0.005, z] });
    for (const s of SIDES) {
      p.add(limb([[x + 0.06, y, z + s * 0.04], [x - 0.02, y + 0.01, z + s * 0.12], [x - 0.12, y + 0.02, z + s * 0.24]], 0.03, 0.02, 7, 7), coat);
      rotor(p, [x - 0.05, y + 0.02, z + s * 0.17], 0.082, coat, ION);
      p.add(cyl(0.011, 0.013, 0.2, 8), DARK, { at: [x + 0.13, y - 0.03, z + s * 0.05], rot: AHEAD });
      p.add(slab([[-0.24, 0.02], [-0.12, 0.03], [-0.2, 0.13], [-0.26, 0.13]], 0.014, 0.004), coat, { at: [x, y, z + s * 0.05], rot: [s * 0.35, 0, 0] });
    }
    return p.add(cyl(0.024, 0.028, 0.03, 10), ION, { at: [x - 0.205, y + 0.005, z], rot: AHEAD });
  },
  /** A fat body between four rotors, bombs in a row under it. */
  bomber: (p, [x, y, z] = [0, 0, 0]) => {
    const coat = COATS.bomber;
    p.add(slab([[-0.24, 0], [-0.18, -0.05], [0.14, -0.05], [0.25, 0], [0.18, 0.07], [-0.16, 0.085]], 0.17, 0.03), coat, { at: [x, y, z] });
    p.add(slab([[0.13, 0.02], [0.22, 0.01], [0.17, 0.062], [0.12, 0.068]], 0.13, 0.01), GLASS, { at: [x + 0.008, y, z] });
    p.add(box(0.3, 0.012, 0.05, 0.004), HAZARD, { at: [x - 0.02, y + 0.083, z] });
    for (const s of SIDES) for (const e of SIDES) {
      p.add(limb([[x + e * 0.1, y + 0.02, z + s * 0.07], [x + e * 0.16, y + 0.05, z + s * 0.2]], 0.022, 0.018, 7, 4), DARK);
      rotor(p, [x + e * 0.17, y + 0.06, z + s * 0.21], 0.096, coat, EMBER);
    }
    for (const k of [-0.11, 0, 0.11]) p.add(ball(0.045, 12), DARK, { at: [x + k, y - 0.07, z] }).add(ring(0.045, 0.007, 14), EMBER, { at: [x + k, y - 0.07, z] });
    return p;
  },
  /** A ring that carries a charge, with claws hanging down. */
  shocker: (p, [x, y, z] = [0, 0, 0]) => {
    const coat = COATS.shocker;
    p.add(ring(0.17, 0.036, 26), coat, { at: [x, y, z] }).add(ring(0.17, 0.012, 26), { ...VOLT, glow: 1.6 }, { at: [x, y + 0.034, z] });
    p.add(ball(0.075, 14), VOLT, { at: [x, y, z] });
    for (const rot of [0, PI / 3, -PI / 3]) p.add(box(0.33, 0.02, 0.03, 0.006), STEEL, { at: [x, y, z], rot: [0, rot, 0] });
    for (let i = 0; i < 6; i++) p.add(box(0.03, 0.09, 0.045, 0.01), COPPER, { at: [x + Math.cos(i * 1.047) * 0.17, y, z + Math.sin(i * 1.047) * 0.17], rot: [0, -i * 1.047, 0] });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.52;
      const at = (r: number, h: number): Spot => [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r];
      p.add(limb([at(0.15, -0.02), at(0.19, -0.1), at(0.09, -0.19)], 0.024, 0.006, 6, 7), DARK).add(ball(0.013, 7), VOLT, { at: at(0.09, -0.19) });
    }
    return p;
  },
  /** Two tanks under a wing, a spray bar across the nose. */
  sprayer: (p, [x, y, z] = [0, 0, 0]) => {
    const coat = COATS.sprayer;
    p.add(slab([[-0.16, -0.02], [0.14, -0.02], [0.2, 0.01], [0.08, 0.055], [-0.16, 0.055]], 0.1, 0.02), coat, { at: [x, y, z] });
    for (const s of SIDES) {
      p.add(cyl(0.048, 0.048, 0.24, 16), JUICE, { at: [x - 0.03, y - 0.035, z + s * 0.095], rot: AHEAD });
      for (const e of [-0.12, 0, 0.12]) p.add(ring(0.05, 0.009, 16), DARK, { at: [x - 0.03 + e, y - 0.035, z + s * 0.095], rot: [0, 0, PI / 2] });
      p.add(limb([[x, y + 0.03, z + s * 0.04], [x - 0.02, y + 0.07, z + s * 0.2]], 0.02, 0.016, 7, 4), DARK);
      rotor(p, [x - 0.02, y + 0.08, z + s * 0.22], 0.1, coat, ACID);
    }
    rotor(p, [x - 0.24, y + 0.06, z], 0.07, coat, ACID);
    p.add(cyl(0.012, 0.012, 0.42, 8), STEEL, { at: [x + 0.17, y - 0.03, z], rot: [PI / 2, 0, 0] });
    for (const k of [-2, -1, 0, 1, 2]) p.add(cyl(0.008, 0.02, 0.035, 8), ACID, { at: [x + 0.17, y - 0.05, z + k * 0.09] });
    return p;
  },
  /** A delta wing with a missile under each half. */
  hunter: (p, [x, y, z] = [0, 0, 0]) => {
    const coat = COATS.hunter;
    p.add(slab([[-0.24, -0.02], [0.12, -0.025], [0.32, 0], [0.1, 0.04], [-0.24, 0.05]], 0.07, 0.016), coat, { at: [x, y, z] });
    p.add(slab([[0.08, 0.015], [0.2, 0.008], [0.12, 0.042], [0.06, 0.045]], 0.05, 0.006), GLASS, { at: [x, y + 0.004, z] });
    for (const s of SIDES) {
      p.add(slab([[-0.24, 0], [0.12, 0], [-0.1, 0.25], [-0.24, 0.27]], 0.022, 0.006), coat, { at: [x, y + 0.008, z + s * 0.02], rot: [s * PI / 2, 0, 0] });
      p.add(slab([[-0.24, 0], [-0.17, 0], [-0.19, 0.27], [-0.24, 0.27]], 0.026, 0.005), HAZARD, { at: [x, y + 0.008, z + s * 0.02], rot: [s * PI / 2, 0, 0] });
      p.add(cyl(0.02, 0.02, 0.2, 10), CERAMIC, { at: [x - 0.05, y - 0.03, z + s * 0.12], rot: AHEAD });
      p.add(turned([[0, 0.05], [0.02, 0], [0, 0]], 10), SCAN, { at: [x + 0.05, y - 0.03, z + s * 0.12], rot: AHEAD });
      p.add(slab([[-0.26, 0.03], [-0.13, 0.03], [-0.22, 0.13], [-0.28, 0.13]], 0.014, 0.004), coat, { at: [x, y, z + s * 0.06], rot: [s * 0.3, 0, 0] });
      p.add(cyl(0.022, 0.028, 0.04, 12), { ...EMBER, glow: 3 }, { at: [x - 0.25, y + 0.015, z + s * 0.03], rot: AHEAD });
    }
    return p;
  },
  /** A saucer with a lens on its belly. */
  tractor: (p, [x, y, z] = [0, 0, 0]) => {
    const coat = COATS.tractor;
    p.add(turned([[0.05, -0.05], [0.12, -0.035], [0.22, 0], [0.22, 0.015], [0.12, 0.05], [0, 0.065]], 26), coat, { at: [x, y, z] });
    p.add(ring(0.205, 0.016, 28), STEEL, { at: [x, y + 0.006, z] });
    p.add(cyl(0.085, 0.05, 0.03, 18), DARK, { at: [x, y - 0.055, z] }).add(cyl(0.062, 0.062, 0.012, 18), TOW, { at: [x, y - 0.072, z] });
    p.add(ball(0.05, 12), GLASS, { at: [x, y + 0.055, z] });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094;
      p.add(slab([[0.14, 0.02], [0.3, 0], [0.3, 0.015], [0.18, 0.07]], 0.035, 0.008), DARK, { at: [x, y, z], rot: [0, -a, 0] });
      p.add(ball(0.018, 9), TOW, { at: [x + Math.cos(a) * 0.3, y + 0.012, z + Math.sin(a) * 0.3] });
    }
    return p;
  },
};

/** The parked drones, which leave with the wave: they are the part of the model that is hidden on the board. */
function parked(kind: PilotTower, docks: Spot[]) {
  const p = new Parts();
  for (const at of docks) DRONES[kind](p, at);
  return p;
}
const bay = (kind: PilotTower, d: Pick<Design, "base" | "head" | "headY" | "bulk">, docks: Spot[]): Design =>
  ({ ...d, barrel: parked(kind, docks), barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], docks });

/** A stack of short runways on a mast, one drone on each. */
function fighter(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(plate(0.42, 0.08, 6, 0.025), DARK);
  base.around(3, slab([[0.08, 0.1], [0.14, 0.26], [0.5, 0.08], [0.54, 0], [0.4, 0]], 0.13, 0.018), STEEL, { radius: 0 });
  base.around(3, box(0.13, 0.05, 0.2, 0.015), coat, { radius: 0.52, at: [0, 0.03, 0] });
  if (level > 1) base.add(ring(0.27, 0.016, 32), ION, { at: [0, 0.09, 0] });
  rank(base, level, ION, 0.36, 0.045);

  const head = new Parts();
  const count = level > 2 ? 3 : 2;
  const high = 0.24 + count * 0.21;
  head.add(cyl(0.07, 0.1, high, 14), STEEL, { at: [-0.06, high / 2, 0] });
  const docks: Spot[] = [];
  for (let i = 0; i < count; i++) {
    const y = 0.18 + i * 0.23;
    const turn = [0, 0.55, -0.55][i] + (count < 3 ? -0.25 : 0);
    const long = 0.4 + level * 0.02;
    // Two rails with lights, an apron that lifts the nose.
    for (const s of SIDES) {
      const off = s * 0.075;
      const at = (x: number): Spot => [Math.cos(turn) * x + Math.sin(turn) * off, y, -Math.sin(turn) * x + Math.cos(turn) * off];
      head.add(slab([[-long, -0.02], [long, 0.02], [long + 0.05, 0.06], [long, 0.055], [-long, 0.02]], 0.035, 0.008), i % 2 ? STEEL : DARK, { at: at(0), rot: [0, turn, 0] });
      for (const x of [-0.6, 0, 0.6]) head.add(box(0.05, 0.014, 0.016, 0.004), ION, { at: [at(x * long)[0], y + 0.028 + x * 0.018, at(x * long)[2]], rot: [0, turn, 0] });
    }
    head.add(box(0.2, 0.05, 0.26, 0.018), coat, { at: [-0.05, y - 0.02, 0], rot: [0, turn, 0] });
    docks.push([Math.cos(turn) * 0.04, y + 0.09, -Math.sin(turn) * 0.04]);
  }
  // A mast with a dish that follows the drones.
  const top = high + 0.1;
  head.add(cyl(0.014, 0.02, 0.22 + level * 0.03, 8), DARK, { at: [-0.24, top - 0.1, 0] });
  head.add(turned([[0, 0.02], [0.08, 0.045], [0.13, 0.1], [0.12, 0.1], [0.07, 0.055], [0, 0.03]], 18), coat, { at: [-0.24, top + 0.02, 0], rot: [0, 0, -0.8] });
  head.add(ball(0.02, 9), ION, { at: [-0.18, top + 0.08, 0] });
  if (level > 1) for (const s of SIDES) head.add(box(0.12, 0.16, 0.05, 0.014), coat, { at: [-0.2, 0.16, s * 0.18] }).add(box(0.02, 0.08, 0.052, 0.004), ION, { at: [-0.2, 0.16, s * 0.18] });
  if (level > 3) for (const s of SIDES) head.add(slab([[-0.3, 0.02], [-0.18, 0.04], [-0.3, 0.42], [-0.38, 0.42]], 0.025, 0.008), GILT, { at: [0, high * 0.5, s * 0.1], rot: [s * 0.25, 0, 0] });
  return bay("fighter", { base, head, headY: 0.08, bulk: 0.3 }, docks);
}

/** A round landing pad on a bomb store. */
function bomber(level: number, coat: Finish): Design {
  const base = new Parts();
  const two = level > 2;
  base.add(box(0.86, 0.08, 0.86, 0.04), DARK, { at: [0, 0.04, 0] });
  base.around(4, box(0.13, 0.18 + level * 0.02, 0.13, 0.02), coat, { radius: 0.5, at: [0, 0.1, 0], start: PI / 4 });
  // Bombs lie in the open store under the pad.
  for (const s of SIDES)
    for (let i = 0; i < 2 + level; i++)
      base
        .add(ball(0.055, 11), i % 2 ? DARK : COPPER, { at: [(i - (1 + level) / 2) * 0.13, 0.14, s * 0.36] })
        .add(ring(0.055, 0.008, 12), EMBER, { at: [(i - (1 + level) / 2) * 0.13, 0.14, s * 0.36] });
  for (const s of SIDES) base.add(box(0.74, 0.03, 0.03, 0.008), STEEL, { at: [0, 0.2, s * 0.42] });
  base.add(cyl(0.24, 0.3, 0.2, 20), STEEL, { at: [0, 0.17, 0] });
  rank(base, level, EMBER, 0.44, 0.06);

  const head = new Parts();
  const docks: Spot[] = [];
  const pads: [number, number, number][] = two ? [[0.05, 0.02, 0.23], [-0.05, 0.2, -0.23]] : [[0, 0.02, 0]];
  const r = two ? 0.31 : 0.4 + level * 0.02;
  for (const [x, y, z] of pads) {
    if (y > 0.1) head.add(cyl(0.09, 0.12, y, 14), STEEL, { at: [x, y / 2, z] });
    head.add(turned([[0, 0], [r * 0.8, 0], [r, 0.03], [r, 0.055], [r * 0.93, 0.06], [0, 0.06]], 8), DARK, { at: [x, y, z], rot: [0, PI / 8, 0] });
    head.add(ring(r * 0.78, 0.012, 36), { ...EMBER, glow: 1.8 }, { at: [x, y + 0.063, z] });
    // The letter every pilot looks for.
    for (const s of SIDES) head.add(box(0.2, 0.008, 0.035, 0.003), CERAMIC, { at: [x, y + 0.062, z + s * 0.07] });
    head.add(box(0.035, 0.008, 0.14, 0.003), CERAMIC, { at: [x, y + 0.062, z] });
    for (let i = 0; i < 4; i++)
      head.add(box(0.05, 0.05, 0.12, 0.012), i % 2 ? HAZARD : coat, {
        at: [x + Math.cos(i * PI / 2 + PI / 4) * r * 0.95, y + 0.045, z + Math.sin(i * PI / 2 + PI / 4) * r * 0.95],
        rot: [0, -i * PI / 2 - PI / 4, 0],
      });
    docks.push([x, y + 0.19, z]);
  }
  // A crane arm hands up the bombs.
  const h = 0.3 + level * 0.05;
  head.add(limb([[-0.38, 0.02, 0.0], [-0.44, h, 0.0], [-0.22, h + 0.12, 0]], 0.04, 0.026, 9, 10), coat);
  head.add(ball(0.045, 11), COPPER, { at: [-0.2, h + 0.05, 0] }).add(cyl(0.02, 0.02, 0.05, 8), DARK, { at: [-0.21, h + 0.1, 0] });
  if (level > 1) head.add(cyl(0.06, 0.06, 0.1, 14), STEEL, { at: [-0.42, h * 0.55, 0], rot: [PI / 2, 0, 0] });
  if (level > 3) for (const [x, y, z] of pads) head.add(ring(r + 0.01, 0.018, 8), GILT, { at: [x, y + 0.03, z], rot: [0, PI / 8, 0] });
  return bay("bomber", { base, head, headY: 0.26, bulk: r }, docks);
}

/** A charging mast: coils up the pole, the drone sits on top like a bird. */
function shocker(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.38, 0], [0.42, 0.06], [0.28, 0.12], [0.16, 0.16], [0, 0.16]], 12), DARK);
  base.around(4, slab([[0.1, 0.12], [0.16, 0.3], [0.46, 0.08], [0.5, 0], [0.34, 0]], 0.08, 0.016), coat, { radius: 0, start: PI / 4 });
  base.around(4, ball(0.032, 9), VOLT, { radius: 0.48, at: [0, 0.07, 0], start: PI / 4 });
  rank(base, level, VOLT, 0.4, 0.045);

  const head = new Parts();
  const two = level > 2;
  const high = 0.38 + level * 0.05;
  const docks: Spot[] = [];
  for (const [i, z] of (two ? [-0.19, 0.19] : [0]).entries()) {
    const h = high - i * 0.16;
    head.add(cyl(0.055, 0.075, h, 14), CERAMIC, { at: [0, h / 2, z] });
    for (let k = 0; k < 3 + level; k++) head.add(ring(0.1 - (k / (3 + level)) * 0.03, 0.021, 18), k % 2 ? COPPER : coat, { at: [0, 0.06 + (k * (h - 0.1)) / (2 + level), z] });
    // A cup with three prongs holds the drone.
    head.add(turned([[0.05, 0], [0.09, 0.03], [0.1, 0.06], [0.06, 0.045], [0, 0.03]], 16), DARK, { at: [0, h, z] });
    head.around(3, limb([[0.07, 0.03, 0], [0.15, 0.08, 0], [0.16, 0.16, 0]], 0.018, 0.01, 6, 7), STEEL, { radius: 0, at: [0, h, z], start: PI });
    head.add(ball(0.04, 11), VOLT, { at: [0, h + 0.05, z] });
    docks.push([0, h + 0.24, z]);
  }
  if (level > 1) for (const s of SIDES) head.add(cyl(0.05, 0.05, 0.2, 14), DARK, { at: [-0.2, 0.12, s * 0.12] }).add(cyl(0.028, 0.028, 0.03, 10), VOLT, { at: [-0.2, 0.23, s * 0.12] });
  if (level > 1) head.add(limb([[-0.2, 0.24, 0.12], [-0.14, 0.34, 0.06], [-0.05, high * 0.7, 0]], 0.014, 0.014, 6, 8), COPPER);
  if (level > 3) head.around(4, slab([[0.14, 0.02], [0.2, 0.04], [0.26, 0.26], [0.2, 0.3]], 0.03, 0.008), GILT, { radius: 0.1, start: PI / 4 });
  return bay("shocker", { base, head, headY: 0.14, bulk: 0.12 }, docks);
}

/** A filling station: glass tanks around a platform with hoses. */
function sprayer(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(plate(0.46, 0.08, 10, 0.025), DARK);
  const tanks = 1 + level;
  for (let i = 0; i < tanks; i++) {
    const start = (i / tanks) * PI * 1.5 + 0.75;
    const h = 0.24 + ((i * 2) % 3) * 0.05 + level * 0.015;
    base.around(1, cyl(0.1, 0.1, h, 18), JUICE, { radius: 0.35, at: [0, 0.08 + h / 2, 0], start });
    for (const y of [0.1, 0.07 + h]) base.around(1, cyl(0.112, 0.112, 0.045, 18), coat, { radius: 0.35, at: [0, y, 0], start });
    base.around(1, turned([[0.1, 0], [0.06, 0.05], [0.025, 0.06], [0, 0.06]], 14), STEEL, { radius: 0.35, at: [0, 0.09 + h, 0], start });
  }
  rank(base, level, ACID, 0.44, 0.045);

  const head = new Parts();
  const docks: Spot[] = [];
  const two = level > 2;
  const high = 0.38 + level * 0.03;
  head.add(cyl(0.08, 0.12, high, 16), STEEL, { at: [0, high / 2, 0] });
  for (const [i, z] of (two ? [-0.2, 0.2] : [0]).entries()) {
    const y = high - i * 0.15;
    // A fork the drone hangs on by its wings.
    head.add(box(0.36, 0.035, 0.2, 0.014), coat, { at: [0, y, z] });
    for (const s of SIDES) head.add(box(0.44, 0.03, 0.03, 0.008), DARK, { at: [0, y + 0.03, z + s * 0.09] });
    head.add(cyl(0.035, 0.045, 0.05, 12), ACID, { at: [0, y + 0.03, z] });
    docks.push([0.02, y + 0.15, z]);
  }
  // Hoses hang from a swan neck.
  for (const s of level > 1 ? SIDES : [1]) {
    head.add(limb([[-0.1, 0.06, s * 0.1], [-0.36, high * 0.6, s * 0.16], [-0.34, high + 0.24, s * 0.14], [-0.12, high + 0.24, s * 0.1], [-0.1, high + 0.12, s * 0.09]], 0.022, 0.018, 8, 18), RUBBER);
    head.add(cyl(0.026, 0.018, 0.06, 10), ORANGE, { at: [-0.1, high + 0.1, s * 0.09] });
  }
  if (level > 3) head.add(ring(0.13, 0.02, 24), GILT, { at: [0, high - 0.05, 0] }).add(ring(0.14, 0.016, 24), GILT, { at: [0, 0.1, 0] });
  return bay("sprayer", { base, head, headY: 0.08, bulk: 0.2 }, docks);
}

/** A steep catapult: the hunters stand on it nose up. */
function hunter(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.44, 0], [0.45, 0.06], [0.36, 0.1], [0.24, 0.12], [0, 0.12]], 8), DARK);
  base.around(8, box(0.07, 0.06, 0.16, 0.014), coat, { radius: 0.42, at: [0, 0.05, 0], start: PI / 8 });
  base.around(8, box(0.072, 0.062, 0.04, 0.006), HAZARD, { radius: 0.42, at: [0, 0.051, 0], start: PI / 8 });
  if (level > 1) base.add(ring(0.27, 0.016, 32), SCAN, { at: [0, 0.125, 0] });
  rank(base, level, SCAN, 0.45, 0.04);

  const head = new Parts();
  head.add(cyl(0.2, 0.23, 0.07, 20), STEEL, { at: [0, 0.035, 0] });
  const two = level > 2;
  const docks: Spot[] = [];
  for (const z of two ? [-0.2, 0.2] : [0]) {
    const long = 0.36 + level * 0.02;
    // The ramp climbs forwards; a jet deflector stands behind it.
    for (const s of SIDES)
      head.add(slab([[-long, 0.05], [-long + 0.1, 0.05], [long, 0.34], [long + 0.03, 0.42], [long - 0.05, 0.4], [-long, 0.12]], 0.035, 0.01), s * z < 0 ? STEEL : coat, { at: [0, 0, z + s * 0.09] });
    for (let i = 0; i < 4 + level; i++) { const t = i / (3 + level); head.add(
      box(0.03, 0.02, 0.17, 0.005),
      i % 2 ? DARK : { ...SCAN, glow: 1.4 },
      { at: [-long + 0.1 + t * (2 * long - 0.16), 0.11 + t * 0.27, z], rot: [0, 0, 0.42] }
    ); }
    head.add(slab([[-long - 0.12, 0.04], [-long - 0.06, 0.04], [-long - 0.12, 0.34], [-long - 0.2, 0.36]], 0.24, 0.012), DARK, { at: [0, 0, z] });
    docks.push([0.02, 0.36, z]);
  }
  head.add(cyl(0.06, 0.06, two ? 0.5 : 0.28, 14), STEEL, { at: [0.12, 0.16, 0], rot: [PI / 2, 0, 0] });
  // Radar panels look up.
  for (const s of level > 1 ? SIDES : [-1]) {
    const z = s * (two ? 0.4 : 0.26);
    head
      .add(box(0.04, 0.3, 0.05, 0.01), DARK, { at: [-0.1, 0.18, z] })
      .add(box(0.02, 0.18, 0.2, 0.008), coat, { at: [-0.08, 0.4, z], rot: [0, 0, 0.5] })
      .add(box(0.012, 0.13, 0.15, 0.004), GLASS, { at: [-0.066, 0.405, z], rot: [0, 0, 0.5] });
  }
  if (level > 3) for (const z of [-0.2, 0.2]) for (const s of SIDES) head.add(slab([[0.1, 0.17], [0.4, 0.31], [0.46, 0.45], [0.36, 0.42]], 0.016, 0.005), GILT, { at: [0, 0, z + s * 0.115] });
  return bay("hunter", { base, head, headY: 0.12, bulk: 0.24 }, docks);
}

/** An open flower of field coils; the saucer floats in the middle. */
function tractor(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0.4, 0], [0.43, 0.05], [0.4, 0.1], [0.3, 0.12], [0.26, 0.09], [0, 0.09]], 28), DARK);
  base.add(ring(0.29, 0.013, 36), TOW, { at: [0, 0.125, 0] });
  base.around(6, box(0.09, 0.07, 0.14, 0.018), coat, { radius: 0.42, at: [0, 0.05, 0] });
  rank(base, level, TOW, 0.43, 0.045);

  const head = new Parts();
  const two = level > 2;
  const docks: Spot[] = two ? [[0, 0.34, 0], [0, 0.6, 0]] : [[0, 0.36, 0]];
  const petals = 3 + level;
  const h = two ? 0.62 : 0.42;
  head.add(turned([[0.14, 0], [0.15, 0.05], [0.09, 0.09], [0.06, 0.16], [0, 0.17]], 20), STEEL);
  head.add(ball(0.05, 12), TOW, { at: [0, 0.18, 0] });
  head.around(petals, limb([[0.14, 0.02, 0], [0.4, 0.1, 0], [0.46, h * 0.6, 0], [0.38, h, 0]], 0.045, 0.02, 8, 12), coat, { radius: 0 });
  head.around(petals, ball(0.032, 10), TOW, { radius: 0.375, at: [0, h, 0] });
  for (let k = 0; k < level; k++) head.around(petals, ring(0.05, 0.012, 14), COPPER, { radius: 0.44, at: [0, h * 0.42 + k * 0.05, 0], rot: [0, 0, 0.1] });
  if (two) head.add(ring(0.36, 0.016, 40), STEEL, { at: [0, 0.47, 0] });
  if (level > 3) head.add(ring(0.43, 0.018, 44), GILT, { at: [0, h * 0.42, 0] });
  return bay("tractor", { base, head, headY: 0.1, bulk: 0.42 }, docks);
}

/** A pole with a dish on top. */
function dish(p: Parts, [x, y, z]: Spot, h: number, r: number, light: Finish) {
  p.add(cyl(0.02, 0.03, h, 10), ALLOY, { at: [x, y + h / 2, z] });
  for (const k of [0.35, 0.7]) p.add(ring(0.034, 0.012, 12), ORANGE, { at: [x, y + h * k, z] });
  p.add(turned([[0, 0], [r * 0.6, r * 0.16], [r, r * 0.6], [r * 0.93, r * 0.62], [r * 0.52, r * 0.26], [0, r * 0.12]], 20), ALLOY, { at: [x, y + h, z], rot: [0, 0, -0.7] });
  p.add(ball(r * 0.2, 9), light, { at: [x + r * 0.42, y + h + r * 0.5, z] });
}
/** A round tank lying on its side. */
function bottle(p: Parts, at: Spot, r: number, long: number, finish: Finish) {
  p.add(cyl(r, r, long, 18), finish, { at, rot: AHEAD });
  for (const e of SIDES)
    p
      .add(ball(r, 12), finish, { at: [at[0] + (e * long) / 2, at[1], at[2]], scale: [0.6, 1, 1] })
      .add(ring(r * 1.03, r * 0.16, 18), ORANGE, { at: [at[0] + e * long * 0.3, at[1], at[2]], rot: [0, 0, PI / 2] });
}
/** A turbine on its side. */
function engine(p: Parts, [x, y, z]: Spot, r: number, long: number) {
  p.add(turned([[r * 0.6, 0], [r, long * 0.25], [r, long * 0.8], [r * 0.85, long], [r * 0.7, long], [0, long * 0.8]], 18), ALLOY, { at: [x - long / 2, y, z], rot: AHEAD });
  p.add(cyl(r * 0.62, r * 0.5, 0.03, 16), { ...EMBER, glow: 3 }, { at: [x - long / 2, y, z], rot: AHEAD });
  p.add(ring(r, r * 0.16, 18), ORANGE, { at: [x + long * 0.1, y, z], rot: [0, 0, PI / 2] });
}

export const PILOT_LOOKS: Looks<PilotTower, PilotPart> = {
  slow: [0.2, 0.75, 0.68],
  towers: {
    fighter: { coat: COATS.fighter, gleam: 0x3fd8ff, foot: 0.5, design: fighter },
    bomber: { coat: COATS.bomber, gleam: 0xff7a26, foot: 0.52, design: bomber },
    shocker: { coat: COATS.shocker, gleam: 0xa488ff, foot: 0.46, design: shocker },
    sprayer: { coat: COATS.sprayer, gleam: 0x9dff2e, foot: 0.5, design: sprayer },
    hunter: { coat: COATS.hunter, gleam: 0xff7a5a, foot: 0.5, design: hunter },
    tractor: { coat: COATS.tractor, gleam: 0x35e6c8, foot: 0.48, design: tractor },
  },
  fittings: {
    engines: (d) => { for (const z of SIDES) engine(d.head, [-0.2, 0.36, z * 0.26], 0.085, 0.32); },
    antenna: (d) => dish(d.base, [-0.38, 0.05, 0.3], 0.85, 0.17, ION),
    "hard-tips": (d) => {
      // Belts of dark rounds hang ready on both sides.
      for (const z of SIDES) {
        d.head.add(box(0.26, 0.05, 0.09, 0.014), ORANGE, { at: [0.12, 0.05, z * 0.3] });
        for (let i = 0; i < 5; i++) d.head.add(turned([[0.024, 0], [0.024, 0.13], [0, 0.22]], 10), i % 2 ? BRASS : TUNGSTEN, { at: [0.02 + i * 0.05, 0.075, z * 0.3] });
      }
    },
    guns: (d) => {
      // Racks of spare guns stand at the foot.
      for (const z of SIDES) {
        d.base.add(box(0.1, 0.2, 0.2, 0.02), ORANGE, { at: [0.3, 0.17, z * 0.36] });
        for (const k of [-0.05, 0.05])
          d.base.add(cyl(0.028, 0.032, 0.42, 12), ALLOY, { at: [0.38, 0.23, z * 0.36 + k], rot: AHEAD }).add(cyl(0.04, 0.04, 0.05, 12), DARK, { at: [0.58, 0.23, z * 0.36 + k], rot: AHEAD });
      }
    },

    bay: (d) => {
      // A long magazine beside the pad.
      for (const z of SIDES) {
        d.base.add(box(0.7, 0.05, 0.16, 0.014), ALLOY, { at: [0, 0.27, z * 0.54] });
        for (let i = 0; i < 4; i++) d.base.add(ball(0.068, 12), i % 2 ? ORANGE : TUNGSTEN, { at: [(i - 1.5) * 0.165, 0.35, z * 0.54] });
      }
    },
    swept: (d) => {
      // A second arm that loads from the other side.
      d.head.add(limb([[0.36, 0, 0.1], [0.52, 0.3, 0.12], [0.36, 0.56, 0.08], [0.16, 0.52, 0.04]], 0.05, 0.034, 9, 14), ALLOY);
      for (const [x, y] of [[0.51, 0.28], [0.36, 0.56]]) d.head.add(cyl(0.065, 0.065, 0.12, 14), ORANGE, { at: [x, y, 0.1], rot: [PI / 2, 0, 0] });
      d.head.add(ball(0.06, 12), TUNGSTEN, { at: [0.15, 0.45, 0.04] }).add(ring(0.06, 0.01, 14), EMBER, { at: [0.15, 0.45, 0.04] });
    },
    "heavy-bombs": (d) => {
      // Two large bombs stand upright behind the pad.
      for (const z of SIDES) {
        d.base.add(turned([[0, 0], [0.05, 0.02], [0.1, 0.12], [0.1, 0.32], [0.05, 0.44], [0, 0.47]], 18), TUNGSTEN, { at: [-0.5, 0.05, z * 0.16] });
        d.base.add(ring(0.102, 0.018, 20), ORANGE, { at: [-0.5, 0.34, z * 0.16] }).add(ball(0.03, 9), EMBER, { at: [-0.5, 0.53, z * 0.16] });
        for (let i = 0; i < 4; i++)
          d.base.add(box(0.1, 0.09, 0.014, 0.004), ALLOY, { at: [-0.5 + Math.cos(i * PI / 2) * 0.07, 0.1, z * 0.16 + Math.sin(i * PI / 2) * 0.07], rot: [0, -i * PI / 2, 0] });
      }
    },
    cluster: (d) => {
      // Drums full of small bombs at two corners.
      for (const s of SIDES) {
        const at: Spot = [s * 0.46, 0.08, -s * 0.46];
        d.base.add(cyl(0.14, 0.14, 0.2, 20), ALLOY, { at: [at[0], 0.18, at[2]] }).add(ring(0.142, 0.018, 22), ORANGE, { at: [at[0], 0.27, at[2]] });
        for (let i = 0; i < 6; i++) d.base.add(ball(0.045, 9), i % 2 ? BRASS : { ...EMBER, glow: 1.2 }, { at: [at[0] + Math.cos(i * 1.047) * 0.075, 0.31, at[2] + Math.sin(i * 1.047) * 0.075] });
        d.base.add(ball(0.05, 9), BRASS, { at: [at[0], 0.35, at[2]] });
      }
    },

    grip: (d) => {
      // A thick copper coil around the foot of the mast.
      for (let i = 0; i < 4; i++) d.base.add(ring(0.27 - i * 0.02, 0.03, 30), i % 2 ? BRASS : COPPER, { at: [0, 0.17 + i * 0.055, 0] });
      d.base.around(3, box(0.05, 0.26, 0.07, 0.012), ORANGE, { radius: 0.27, at: [0, 0.24, 0], start: 0.4 });
    },
    "relay-mast": (d) => dish(d.base, [-0.36, 0.06, 0.3], 0.78, 0.17, VOLT),
    surge: (d) => {
      // Large cells in a half circle.
      for (let i = 0; i < 4; i++) {
        const start = PI * 0.62 + i * 0.52;
        d.base.around(1, cyl(0.07, 0.07, 0.32, 16), { color: 0x2d3040, metal: 0.4, rough: 0.35 }, { radius: 0.42, at: [0, 0.24, 0], start });
        for (const y of [0.13, 0.36]) d.base.around(1, cyl(0.077, 0.077, 0.035, 16), ORANGE, { radius: 0.42, at: [0, y, 0], start });
        d.base.around(1, ball(0.035, 10), VOLT, { radius: 0.42, at: [0, 0.42, 0], start });
      }
    },
    "high-volt": (d) => {
      // Ceramic insulators with an arc between them.
      for (const z of SIDES)
        d.base
          .add(turned([[0.06, 0], [0.045, 0.06], [0.07, 0.09], [0.045, 0.13], [0.065, 0.16], [0.04, 0.2], [0.055, 0.23], [0.03, 0.29], [0, 0.3]], 14), CERAMIC, { at: [0.36, 0.1, z * 0.24] })
          .add(ball(0.05, 12), COPPER, { at: [0.36, 0.42, z * 0.24] });
      d.base.add(limb([[0.36, 0.42, -0.2], [0.4, 0.48, -0.08], [0.33, 0.38, 0.05], [0.36, 0.42, 0.2]], 0.017, 0.017, 6, 12), { ...VOLT, glow: 3.2 });
    },

    tanks: (d) => { for (const z of SIDES) bottle(d.base, [0, 0.2, z * 0.55], 0.12, 0.44, { color: 0xb8d43a, rough: 0.1, glow: 0.5 }); },
    jets: (d) => { for (const z of SIDES) engine(d.head, [-0.16, 0.52, z * 0.32], 0.085, 0.3); },
    "strong-mix": (d) => {
      // A glass with darker, brighter acid and a press on top.
      d.base.add(turned([[0, 0], [0.13, 0], [0.135, 0.03], [0.135, 0.34], [0, 0.34]], 20), { color: 0xd6e01c, rough: 0.05, glow: 0.9 }, { at: [0.42, 0.08, 0] });
      for (const y of [0.09, 0.42]) d.base.add(cyl(0.15, 0.15, 0.045, 20), BRASS, { at: [0.42, y, 0] });
      d.base.add(cyl(0.035, 0.035, 0.16, 12), ALLOY, { at: [0.42, 0.52, 0] }).add(cyl(0.09, 0.09, 0.03, 16), ORANGE, { at: [0.42, 0.6, 0] });
    },
    "wide-spray": (d) => {
      // A long bar with nozzles over the platform.
      d.head.add(cyl(0.024, 0.024, 0.96, 12), ALLOY, { at: [0.26, 0.4, 0], rot: [PI / 2, 0, 0] });
      for (let i = -3; i <= 3; i++) d.head.add(cyl(0.016, 0.042, 0.08, 10), i % 2 ? ORANGE : ACID, { at: [0.26, 0.35, i * 0.145] });
      d.head.add(limb([[0.06, 0.3, 0], [0.17, 0.42, 0], [0.26, 0.4, 0]], 0.028, 0.024, 8, 7), ALLOY);
    },

    afterburner: (d) => { for (const z of SIDES) engine(d.head, [-0.28, 0.2, z * 0.42], 0.1, 0.36); },
    radar: (d) => dish(d.base, [-0.34, 0.06, 0.34], 0.8, 0.22, SCAN),
    warheads: (d) => {
      // Thick warheads stand in a rack in front.
      d.base.add(box(0.14, 0.06, 0.74, 0.016), ALLOY, { at: [0.5, 0.07, 0] });
      for (let i = 0; i < 4; i++) d.base.add(turned([[0.04, 0], [0.04, 0.1], [0.07, 0.15], [0.065, 0.24], [0, 0.34]], 14), i % 2 ? ORANGE : TUNGSTEN, { at: [0.5, 0.09, (i - 1.5) * 0.18] });
    },
    seekers: (d) => {
      // Two pods with three heavy missiles each.
      for (const z of SIDES) {
        d.base.add(box(0.3, 0.2, 0.17, 0.02), ALLOY, { at: [0.12, 0.2, z * 0.5], rot: [0, 0, 0.4] });
        for (const [y, k] of [[0.05, -0.04], [0.05, 0.04], [-0.045, 0]])
          d.base.add(turned([[0.032, 0], [0.032, 0.1], [0, 0.19]], 12), SCAN, { at: [0.25 - y * 0.4, 0.26 + y, z * 0.5 + k], rot: [0, 0, -PI / 2 + 0.4] });
        d.base.add(box(0.05, 0.215, 0.185, 0.01), ORANGE, { at: [0.06, 0.175, z * 0.5], rot: [0, 0, 0.4] });
      }
    },

    "wide-beam": (d) => {
      // A wide funnel ring outside of the petals.
      d.head.add(turned([[0.5, 0.18], [0.62, 0.3], [0.63, 0.33], [0.6, 0.33], [0.48, 0.21]], 36), ALLOY);
      d.head.add(ring(0.615, 0.018, 44), ORANGE, { at: [0, 0.325, 0] });
      d.head.around(4, box(0.1, 0.05, 0.06, 0.012), ORANGE, { radius: 0.5, at: [0, 0.18, 0] });
    },
    "long-beam": (d) => {
      // A row of lenses on an arm.
      d.base.add(limb([[-0.38, 0.05, 0.2], [-0.5, 0.5, 0.24], [-0.4, 0.82, 0.16], [-0.18, 0.92, 0.05]], 0.045, 0.03, 9, 14), ALLOY);
      for (const [x, y, r] of [[-0.2, 0.9, 0.1], [-0.13, 0.86, 0.08], [-0.07, 0.82, 0.06]])
        d.base.add(ring(r, 0.018, 22), ORANGE, { at: [x, y, 0.04], rot: [0, 0, 0.7] }).add(cyl(r * 0.9, r * 0.9, 0.01, 20), { ...TOW, glow: 1.2 }, { at: [x, y, 0.04], rot: [0, 0, 0.7] });
    },
    "strong-beam": (d) => {
      // Heavy magnets lean against the foot.
      d.base.around(3, limb([[0.42, 0.06, -0.12], [0.6, 0.3, -0.1], [0.6, 0.3, 0.1], [0.42, 0.06, 0.12]], 0.05, 0.05, 9, 16), TUNGSTEN, { radius: 0, start: PI / 6 });
      d.base.around(3, box(0.11, 0.1, 0.07, 0.014), ORANGE, { radius: 0.45, at: [0, 0.11, -0.13], start: PI / 6 });
      d.base.around(3, box(0.11, 0.1, 0.07, 0.014), ORANGE, { radius: 0.45, at: [0, 0.11, 0.13], start: PI / 6 });
    },
    marker: (d) => {
      // Three laser eyes on short stands.
      for (let i = 0; i < 3; i++) {
        const start = i * 2.094 + 0.5;
        d.base.around(1, cyl(0.024, 0.034, 0.34, 10), ALLOY, { radius: 0.5, at: [0, 0.2, 0], start });
        d.base.around(1, box(0.2, 0.1, 0.11, 0.02), ORANGE, { radius: 0.5, at: [0, 0.4, 0], start });
        d.base.around(1, cyl(0.036, 0.036, 0.03, 14), SCAN, { radius: 0.61, at: [0, 0.4, 0], rot: AHEAD, start });
      }
    },
  },
};
