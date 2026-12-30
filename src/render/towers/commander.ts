import type { CommanderPart, CommanderTower } from "../../sim/types";
import type { Design } from "../models";
import { ACID, COPPER, DARK, EMBER, FROST, ION, ORANGE, RUBBER, STEEL, VOLT } from "../palette";
import { type Finish, Parts, ball, box, cyl, limb, plate, ring, slab, turned } from "../surface";
import { AHEAD, ALLOY, BRASS, CERAMIC, GILT, HAZARD, type Looks, PI, SIDES, TUNGSTEN, rank } from "./kit";

type Spot = [number, number, number];
const GLASS: Finish = { color: 0x10181c, rough: 0.12, metal: 0.2, grain: 0 };
const JUICE: Finish = { color: 0x8fdc34, rough: 0.08, glow: 0.7 };
const SCAN: Finish = { color: 0xff5a4a, rough: 0.3, glow: 2.6 };
/** The dark metal of joints and limbs. */
const JOINT: Finish = { color: 0x2b3136, rough: 0.5, grain: 0 };

const COATS: Record<CommanderTower, Finish> = {
  trooper: { color: 0xaeb99a, metal: 0.15, rough: 0.5 },
  mech: { color: 0xb8512a, metal: 0.15, rough: 0.55 },
  baton: { color: 0x6a55ae, metal: 0.15, rough: 0.4 },
  crawler: { color: 0x6c8a32, metal: 0.15, rough: 0.5 },
  jet: { color: 0xdca92a, metal: 0.15, rough: 0.45 },
  shieldbot: { color: 0x4a86b4, metal: 0.15, rough: 0.4 },
};

/** A robot: its body stands on y = 0 and looks along +x. One leg hangs from its hip; `legs` says where they go and when they step. */
export interface Machine {
  body: (p: Parts) => Parts;
  leg?: (p: Parts) => Parts;
  hip: number;
  legs: { x: number; z: number; step: number }[];
  /** Cells per step, and how high it floats when it has no legs. */
  stride: number;
  float?: number;
}
const two = (z: number) => [{ x: 0, z: -z, step: 0 }, { x: 0, z, step: 0.5 }];

function trooperBody(p: Parts, coat: Finish, hip: number, eye: Finish) {
  p.add(box(0.13, 0.07, 0.17, 0.02), JOINT, { at: [0, hip + 0.02, 0] });
  p.add(slab([[-0.09, 0], [0.07, 0], [0.12, 0.09], [0.09, 0.19], [-0.08, 0.2], [-0.12, 0.1]], 0.2, 0.025), coat, { at: [0, hip + 0.05, 0] });
  p.add(box(0.1, 0.015, 0.1, 0.005), eye, { at: [0.095, hip + 0.16, 0], rot: [0, 0, -1.2] });
  // A helmet with a visor.
  p.add(slab([[-0.075, 0], [0.06, 0], [0.085, 0.05], [0.05, 0.12], [-0.06, 0.12]], 0.12, 0.022), coat, { at: [0.005, hip + 0.26, 0] });
  p.add(box(0.02, 0.032, 0.105, 0.006), eye, { at: [0.078, hip + 0.31, 0] });
  for (const s of SIDES) p.add(ball(0.055, 11), coat, { at: [0, hip + 0.2, s * 0.135], scale: [1.1, 0.9, 0.8] });
}
const boot = (p: Parts, coat: Finish, hip: number, w = 0.06) => {
  p.add(limb([[0, 0, 0], [0.03, -hip * 0.5, 0], [-0.015, -hip + 0.03, 0]], w * 0.5, w * 0.42, 7, 6), JOINT);
  p.add(box(w * 0.95, hip * 0.42, w, 0.014), coat, { at: [0.022, -hip * 0.42, 0] });
  return p.add(box(w * 2.1, 0.035, w * 1.3, 0.012), coat, { at: [0.022, -hip + 0.018, 0] });
};

export const MACHINES: Record<CommanderTower, Machine> = {
  trooper: {
    hip: 0.21, stride: 0.34, legs: two(0.06),
    leg: (p) => boot(p, COATS.trooper, 0.21),
    body: (p) => {
      trooperBody(p, COATS.trooper, 0.21, ION);
      p.add(box(0.07, 0.17, 0.15, 0.02), DARK, { at: [-0.13, 0.36, 0] }).add(cyl(0.008, 0.008, 0.2, 6), DARK, { at: [-0.14, 0.52, 0.05] });
      // Both hands on a long rifle.
      p
        .add(box(0.24, 0.05, 0.035, 0.01), DARK, { at: [0.15, 0.33, 0.09] })
        .add(cyl(0.013, 0.013, 0.2, 8), STEEL, { at: [0.35, 0.338, 0.09], rot: AHEAD })
        .add(box(0.05, 0.02, 0.037, 0.005), ION, { at: [0.12, 0.345, 0.09] });
      p.add(limb([[0, 0.4, 0.14], [0.05, 0.31, 0.15], [0.14, 0.31, 0.1]], 0.026, 0.02, 6, 7), JOINT);
      return p.add(limb([[0, 0.4, -0.14], [0.1, 0.3, -0.11], [0.22, 0.32, 0.06]], 0.026, 0.02, 6, 7), JOINT);
    },
  },
  mech: {
    hip: 0.3, stride: 0.5, legs: two(0.13),
    leg: (p) => boot(p, COATS.mech, 0.3, 0.1),
    body: (p) => {
      const coat = COATS.mech;
      p.add(box(0.2, 0.09, 0.28, 0.03), JOINT, { at: [0, 0.32, 0] });
      p.add(slab([[-0.17, 0], [0.12, 0], [0.2, 0.1], [0.15, 0.25], [-0.12, 0.29], [-0.2, 0.15]], 0.32, 0.035), coat, { at: [0, 0.36, 0] });
      p.add(slab([[0.1, 0.1], [0.19, 0.1], [0.15, 0.21], [0.1, 0.22]], 0.2, 0.012), GLASS, { at: [0.012, 0.36, 0] });
      p.add(box(0.012, 0.022, 0.16, 0.004), { ...EMBER, glow: 2.4 }, { at: [0.205, 0.53, 0] });
      p.add(box(0.2, 0.012, 0.06, 0.004), HAZARD, { at: [-0.02, 0.645, 0], rot: [0, 0, -0.14] });
      for (const s of SIDES) {
        // Fuel on its back, a flamer on each arm.
        p
          .add(cyl(0.065, 0.065, 0.26, 14), ORANGE, { at: [-0.23, 0.52, s * 0.085] })
          .add(ring(0.067, 0.012, 16), DARK, { at: [-0.23, 0.6, s * 0.085] })
          .add(ball(0.063, 11), STEEL, { at: [-0.23, 0.65, s * 0.085], scale: [1, 0.6, 1] });
        p.add(ball(0.085, 12), coat, { at: [0, 0.56, s * 0.21], scale: [1, 0.9, 0.8] });
        p.add(limb([[0, 0.54, s * 0.22], [0.02, 0.44, s * 0.25], [0.12, 0.4, s * 0.25]], 0.04, 0.04, 7, 7), JOINT);
        p
          .add(cyl(0.05, 0.055, 0.2, 14), DARK, { at: [0.2, 0.4, s * 0.25], rot: AHEAD })
          .add(cyl(0.036, 0.05, 0.08, 14), STEEL, { at: [0.33, 0.4, s * 0.25], rot: AHEAD })
          .add(cyl(0.028, 0.028, 0.02, 12), { ...EMBER, glow: 3 }, { at: [0.37, 0.4, s * 0.25], rot: AHEAD });
        p.add(limb([[-0.2, 0.42, s * 0.1], [-0.12, 0.32, s * 0.26], [0.12, 0.35, s * 0.26]], 0.014, 0.014, 6, 9), RUBBER);
      }
      return p;
    },
  },
  baton: {
    hip: 0.24, stride: 0.38, legs: two(0.07),
    leg: (p) => boot(p, COATS.baton, 0.24, 0.066),
    body: (p) => {
      trooperBody(p, COATS.baton, 0.24, VOLT);
      p.add(slab([[0, 0], [0.05, 0], [-0.02, 0.12], [-0.07, 0.12]], 0.02, 0.006), VOLT, { at: [-0.02, 0.6, 0] });
      for (const s of SIDES) {
        // Coils on wide shoulders, a crackling baton in each hand.
        p.add(turned([[0.05, 0], [0.085, 0.01], [0.08, 0.05], [0.04, 0.075], [0, 0.08]], 14), COATS.baton, { at: [0, 0.43, s * 0.15] }).add(ring(0.075, 0.012, 16), VOLT, { at: [0, 0.465, s * 0.15] });
        p.add(limb([[0, 0.43, s * 0.15], [0.02, 0.33, s * 0.18], [0.13, 0.33, s * 0.17]], 0.028, 0.024, 6, 8), JOINT);
        p
          .add(cyl(0.02, 0.024, 0.12, 9), DARK, { at: [0.15, 0.37, s * 0.17], rot: [0, 0, -0.5] })
          .add(cyl(0.018, 0.018, 0.2, 9), { ...VOLT, glow: 3 }, { at: [0.225, 0.505, s * 0.17], rot: [0, 0, -0.5] })
          .add(ball(0.026, 9), COPPER, { at: [0.275, 0.6, s * 0.17] });
      }
      return p.add(box(0.07, 0.14, 0.14, 0.02), DARK, { at: [-0.13, 0.39, 0] }).add(ball(0.035, 9), VOLT, { at: [-0.17, 0.4, 0] });
    },
  },
  crawler: {
    hip: 0.13, stride: 0.2, legs: [-0.13, 0.02, 0.16].flatMap((x, i) => [{ x, z: -0.1, step: i % 2 ? 0.5 : 0 }, { x, z: 0.1, step: i % 2 ? 0 : 0.5 }]),
    leg: (p) => p.add(limb([[0, 0, 0], [0, 0.06, 0.09], [0, -0.13, 0.17]], 0.022, 0.008, 6, 8), JOINT).add(ball(0.024, 8), COATS.crawler, { at: [0, 0.045, 0.085] }),
    body: (p) => {
      const coat = COATS.crawler;
      p.add(slab([[-0.22, 0.09], [0.16, 0.09], [0.27, 0.13], [0.2, 0.19], [-0.2, 0.19]], 0.18, 0.03), coat);
      p.add(ball(0.13, 18), JUICE, { at: [-0.06, 0.21, 0], scale: [1.25, 0.95, 1] });
      for (const x of [-0.15, 0.03]) p.add(ring(0.118, 0.013, 20), DARK, { at: [x, 0.2, 0], rot: [0, 0, PI / 2] });
      p.add(cyl(0.03, 0.04, 0.04, 10), STEEL, { at: [-0.06, 0.34, 0] });
      for (const s of SIDES) {
        p.add(limb([[0.22, 0.12, s * 0.07], [0.33, 0.11, s * 0.1], [0.38, 0.1, s * 0.03]], 0.022, 0.006, 6, 8), STEEL);
        p.add(ball(0.022, 9), SCAN, { at: [0.235, 0.17, s * 0.05] });
      }
      return p;
    },
  },
  jet: {
    hip: 0.1, stride: 1, legs: [], float: 1,
    body: (p) => {
      const coat = COATS.jet;
      // It lies in the air: `trooperBody` stands, so everything hangs from a level pack instead.
      p.add(slab([[-0.14, -0.05], [0.1, -0.05], [0.17, 0], [0.1, 0.09], [-0.1, 0.1]], 0.17, 0.028), coat, { at: [0, 0.12, 0] });
      p.add(slab([[-0.06, 0], [0.06, 0], [0.085, 0.045], [0.04, 0.11], [-0.055, 0.11]], 0.115, 0.022), coat, { at: [0.13, 0.17, 0] }).add(box(0.02, 0.032, 0.1, 0.006), SCAN, { at: [0.2, 0.22, 0] });
      for (const s of SIDES) {
        p.add(turned([[0.03, 0], [0.055, 0.05], [0.055, 0.2], [0.03, 0.24], [0, 0.24]], 14), STEEL, { at: [-0.2, 0.19, s * 0.09], rot: [0, 0, -1.1] });
        p.add(cyl(0.03, 0.034, 0.03, 12), { ...EMBER, glow: 3.4 }, { at: [-0.21, 0.185, s * 0.09], rot: [0, 0, -1.1] });
        p.add(slab([[-0.16, 0], [0.02, 0], [-0.1, 0.22], [-0.17, 0.22]], 0.02, 0.006), coat, { at: [0, 0.2, s * 0.08], rot: [s * 1.25, 0, 0] });
        // A box of rockets on each arm.
        p.add(box(0.2, 0.09, 0.085, 0.016), DARK, { at: [0.08, 0.1, s * 0.17] });
        for (const y of SIDES) for (const z of SIDES) p.add(cyl(0.013, 0.013, 0.02, 8), SCAN, { at: [0.185, 0.1 + y * 0.02, s * 0.17 + z * 0.02], rot: AHEAD });
        p
          .add(limb([[-0.08, 0.07, s * 0.05], [-0.16, -0.02, s * 0.06], [-0.27, -0.05, s * 0.06]], 0.034, 0.022, 7, 8), JOINT)
          .add(box(0.09, 0.04, 0.05, 0.012), coat, { at: [-0.28, -0.055, s * 0.06], rot: [0, 0, 0.9] });
      }
      return p;
    },
  },
  shieldbot: {
    hip: 0.27, stride: 0.44, legs: two(0.11),
    leg: (p) => boot(p, COATS.shieldbot, 0.27, 0.095),
    body: (p) => {
      const coat = COATS.shieldbot;
      p.add(box(0.17, 0.09, 0.25, 0.03), JOINT, { at: [-0.02, 0.29, 0] });
      p.add(slab([[-0.15, 0], [0.08, 0], [0.13, 0.12], [0.08, 0.27], [-0.12, 0.28], [-0.18, 0.13]], 0.3, 0.035), coat, { at: [-0.02, 0.33, 0] });
      p.add(slab([[-0.06, 0], [0.06, 0], [0.08, 0.04], [0.04, 0.09], [-0.05, 0.09]], 0.13, 0.02), coat, { at: [0, 0.61, 0] }).add(box(0.02, 0.026, 0.11, 0.006), FROST, { at: [0.075, 0.65, 0] });
      p.add(ball(0.055, 12), FROST, { at: [-0.18, 0.5, 0] }).add(ring(0.08, 0.018, 18), DARK, { at: [-0.18, 0.5, 0], rot: [0, 0, PI / 2] });
      for (const s of SIDES)
        p.add(ball(0.085, 12), coat, { at: [-0.02, 0.53, s * 0.2] }).add(limb([[-0.02, 0.5, s * 0.21], [0.05, 0.42, s * 0.22], [0.17, 0.42, s * 0.12]], 0.036, 0.032, 7, 7), JOINT);
      // A shield as tall as itself, in three plates.
      for (const [z, turn] of [[-0.19, 0.55], [0, 0], [0.19, -0.55]]) {
        const x = 0.24 - Math.abs(z) * 0.28;
        p.add(box(0.03, 0.5, 0.19, 0.014), STEEL, { at: [x, 0.35, z], rot: [0, turn, 0] }).add(box(0.036, 0.36, 0.11, 0.01), coat, { at: [x + 0.004, 0.36, z], rot: [0, turn, 0] });
        p.add(box(0.04, 0.02, 0.17, 0.006), FROST, { at: [x + 0.002, 0.585, z], rot: [0, turn, 0] });
      }
      return p;
    },
  },
};

/** Robots at rest in their tower; like drones they are drawn on their own once the tower stands. */
function parked(kind: CommanderTower, docks: Spot[]) {
  const all = new Parts();
  const { body, leg, hip, legs } = MACHINES[kind];
  const shape = body(new Parts());
  for (const { x, z } of legs) {
    const l = leg!(new Parts());
    if (z < 0 && kind === "crawler") l.half();
    shape.join(l, [x, hip, z]);
  }
  for (const at of docks) all.join(shape, at);
  return all;
}
const yard = (kind: CommanderTower, d: Pick<Design, "base" | "head" | "headY" | "bulk">, docks: Spot[]): Design =>
  ({ ...d, barrel: parked(kind, docks), barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], docks });

/** The slope every tower sends its robots down. */
function ramp(p: Parts, wide: number, light: Finish) {
  p.add(slab([[0.3, 0.09], [0.56, 0], [0.3, 0]], wide, 0.01), STEEL);
  for (const s of SIDES) p.add(box(0.27, 0.014, 0.024, 0.004), light, { at: [0.43, 0.06, s * (wide / 2 - 0.03)], rot: [0, 0, -0.33] });
}

/** A bunker with open stalls. */
function trooper(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(box(0.8, 0.09, 0.88, 0.03), DARK, { at: [-0.06, 0.045, 0] });
  base.around(4, box(0.13, 0.07, 0.13, 0.02), coat, { radius: 0.56, at: [0, 0.035, 0], start: PI / 4 });
  ramp(base, 0.62, ION);
  rank(base, level, ION, 0.45, 0.02);
  const stalls = level > 2 ? 3 : 2;
  const wide = stalls === 3 ? 0.27 : 0.34;
  const head = new Parts();
  const high = 0.62 + level * 0.02;
  for (let i = 0; i <= stalls; i++)
    head.add(slab([[-0.38, 0], [0.16, 0], [0.12, 0.14], [-0.06, high * 0.62], [-0.12, high], [-0.38, high]], 0.05, 0.014), i % stalls ? STEEL : coat, { at: [0, 0, (i - stalls / 2) * wide] });
  head.add(box(0.06, high, stalls * wide, 0.02), DARK, { at: [-0.36, high / 2, 0] });
  // A roof that leans forward, with a light over every stall.
  head.add(slab([[-0.42, 0.02], [-0.1, 0.02], [0.0, -0.05], [0.02, 0], [-0.08, 0.09], [-0.42, 0.09]], stalls * wide + 0.12, 0.018), coat, { at: [0, high, 0] });
  const docks: Spot[] = [];
  for (let i = 0; i < stalls; i++) {
    const z = (i - (stalls - 1) / 2) * wide;
    head.add(box(0.02, 0.025, wide * 0.6, 0.006), ION, { at: [0.012, high - 0.025, z] });
    docks.push([0.06, 0.005, z]);
  }
  if (level > 1) head.add(cyl(0.012, 0.018, 0.32, 8), DARK, { at: [-0.3, high + 0.24, -0.24] }).add(ball(0.022, 9), ION, { at: [-0.3, high + 0.41, -0.24] });
  if (level > 2) head.add(box(0.2, 0.1, 0.26, 0.02), STEEL, { at: [-0.24, high + 0.13, 0.12] }).add(cyl(0.05, 0.05, 0.02, 14), DARK, { at: [-0.24, high + 0.19, 0.12] });
  if (level > 3) for (const s of SIDES) head.add(slab([[-0.4, 0], [-0.04, -0.02], [-0.16, 0.18], [-0.4, 0.24]], 0.022, 0.007), GILT, { at: [0, high + 0.05, s * (stalls * wide * 0.5 + 0.05)] });
  return yard("trooper", { base, head, headY: 0.09, bulk: 0.35 }, docks);
}

/** A gantry with fuel tanks, the mech stands between its pillars. */
function mech(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(plate(0.48, 0.09, 8, 0.025), DARK);
  ramp(base, 0.5, EMBER);
  rank(base, level, EMBER, 0.46, 0.02);
  const head = new Parts();
  const high = 0.92 + level * 0.04;
  for (const s of SIDES) {
    head.add(slab([[-0.2, 0], [0.1, 0], [0.02, high], [-0.16, high]], 0.09, 0.02), coat, { at: [-0.06, 0, s * 0.4] });
    for (let i = 0; i < 3; i++) head.add(box(0.2 - i * 0.03, 0.05, 0.095, 0.006), HAZARD, { at: [-0.1, 0.2 + i * 0.24, s * 0.4] });
    if (level > 1)
      head
        .add(cyl(0.085, 0.085, 0.36, 16), ORANGE, { at: [-0.34, 0.22, s * 0.32] })
        .add(ball(0.083, 12), STEEL, { at: [-0.34, 0.4, s * 0.32], scale: [1, 0.6, 1] })
        .add(ring(0.087, 0.014, 18), DARK, { at: [-0.34, 0.12, s * 0.32] });
  }
  head.add(box(0.24, 0.11, 0.92, 0.025), STEEL, { at: [-0.13, high, 0] });
  head.add(box(0.03, 0.03, 0.6, 0.008), { ...EMBER, glow: 1.6 }, { at: [0, high - 0.02, 0] });
  // Clamps hang down to its shoulders.
  for (const s of SIDES) head.add(cyl(0.022, 0.022, 0.2, 9), DARK, { at: [-0.1, high - 0.14, s * 0.16] }).add(box(0.09, 0.04, 0.05, 0.01), COPPER, { at: [-0.1, high - 0.23, s * 0.16] });
  if (level > 2)
    head
      .add(limb([[-0.34, 0.45, 0.32], [-0.36, high * 0.8, 0.26], [-0.2, high + 0.08, 0.12], [-0.12, high + 0.06, 0]], 0.026, 0.026, 8, 12), RUBBER)
      .add(cyl(0.05, 0.065, 0.2, 14), DARK, { at: [-0.13, high + 0.13, -0.24] })
      .add(cyl(0.04, 0.04, 0.02, 12), { ...EMBER, glow: 2.4 }, { at: [-0.13, high + 0.24, -0.24] });
  if (level > 3) head.add(slab([[-0.02, 0], [0.06, 0], [0.03, 0.2], [-0.02, 0.26]], 0.5, 0.012), GILT, { at: [-0.1, high + 0.04, 0] });
  return yard("mech", { base, head, headY: 0.09, bulk: 0.4 }, [[-0.04, 0.005, 0]]);
}

/** Charging arches over round plinths. */
function baton(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0, 0], [0.46, 0], [0.48, 0.04], [0.44, 0.09], [0, 0.09]], 28), DARK);
  base.add(ring(0.44, 0.012, 40), VOLT, { at: [0, 0.092, 0] });
  ramp(base, 0.44, VOLT);
  rank(base, level, VOLT, 0.45, 0.02);
  const head = new Parts();
  const spots = level > 2 ? [-0.21, 0.21] : [0];
  const r = level > 2 ? 0.2 : 0.29;
  const high = 0.78 + level * 0.03;
  const docks: Spot[] = [];
  for (const z of spots) {
    head.add(cyl(r * 0.85, r * 0.95, 0.04, 22), STEEL, { at: [0, 0.02, z] });
    head.add(limb([[-0.16, 0, z - r], [-0.17, high * 0.75, z - r * 0.95], [-0.16, high, z], [-0.17, high * 0.75, z + r * 0.95], [-0.16, 0, z + r]], 0.05, 0.05, 9, 22), coat);
    for (const s of SIDES) for (let k = 0; k < 2 + level; k++) head.add(ring(0.062, 0.017, 14), k % 2 ? COPPER : CERAMIC, { at: [-0.165, 0.12 + (k * high * 0.5) / (1 + level), z + s * r * 0.98] });
    head.add(ball(0.06, 13), VOLT, { at: [-0.16, high + 0.07, z] }).add(ring(0.085, 0.014, 18), COPPER, { at: [-0.16, high + 0.07, z] });
    docks.push([0.02, 0.04, z]);
  }
  if (level > 1) head.add(box(0.16, 0.34, 0.24, 0.03), DARK, { at: [-0.36, 0.17, 0] }).add(box(0.165, 0.05, 0.16, 0.008), VOLT, { at: [-0.362, 0.26, 0] });
  if (level > 3)
    for (const z of spots)
      for (const s of SIDES) head.add(slab([[-0.26, high * 0.55], [-0.14, high * 0.6], [-0.18, high * 1.12], [-0.24, high * 1.12]], 0.022, 0.007), GILT, { at: [0, 0, z + s * r * 0.62] });
  return yard("baton", { base, head, headY: 0.09, bulk: 0.3 }, docks);
}

/** A tank of acid with hatches the crawlers climb out of. */
function crawler(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(plate(0.5, 0.08, 6, 0.025), DARK);
  ramp(base, 0.5, ACID);
  rank(base, level, ACID, 0.46, 0.02);
  const head = new Parts();
  const r = 0.2 + level * 0.018;
  const high = 0.34 + level * 0.05;
  head.add(cyl(r, r, high, 24), JUICE, { at: [-0.24, high / 2 + 0.06, 0] });
  for (const y of [0.05, high * 0.55 + 0.03, high + 0.06]) head.add(cyl(r + 0.02, r + 0.02, 0.05, 24), coat, { at: [-0.24, y, 0] });
  head.add(turned([[r, 0], [r * 0.7, 0.08], [0.05, 0.12], [0, 0.12]], 22), STEEL, { at: [-0.24, high + 0.08, 0] }).add(cyl(0.04, 0.05, 0.08, 12), ORANGE, { at: [-0.24, high + 0.22, 0] });
  // Stalls around it, open to the front.
  const docks: Spot[] = level > 2 ? [[0.14, 0.01, 0], [-0.02, 0.01, -0.34], [-0.02, 0.01, 0.34]] : [[0.1, 0.01, -0.19], [0.1, 0.01, 0.19]];
  for (const [x, , z] of docks) {
    head.add(limb([[x - 0.12, 0, z - 0.17], [x - 0.12, 0.3, z - 0.15], [x - 0.12, 0.4, z], [x - 0.12, 0.3, z + 0.15], [x - 0.12, 0, z + 0.17]], 0.028, 0.028, 8, 16), coat);
    head.add(limb([[-0.24, high + 0.2, z * 0.3], [x - 0.16, high + 0.14, z], [x - 0.12, 0.4, z]], 0.02, 0.02, 7, 10), RUBBER);
    head.add(ball(0.026, 9), ACID, { at: [x - 0.1, 0.425, z] });
  }
  if (level > 1) for (const s of SIDES) head.add(cyl(0.055, 0.055, 0.24, 14), JUICE, { at: [-0.44, 0.16, s * 0.24] }).add(cyl(0.065, 0.065, 0.03, 14), DARK, { at: [-0.44, 0.29, s * 0.24] });
  if (level > 3) for (const y of [high * 0.3 + 0.04, high * 0.8 + 0.04]) head.add(ring(r + 0.012, 0.016, 30), GILT, { at: [-0.24, y, 0] });
  return yard("crawler", { base, head, headY: 0.08, bulk: 0.26 }, docks);
}

/** A mast with landing perches. */
function jet(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(turned([[0, 0], [0.42, 0], [0.44, 0.05], [0.3, 0.1], [0, 0.1]], 8), DARK);
  base.around(4, slab([[0.08, 0.08], [0.13, 0.3], [0.46, 0.08], [0.5, 0], [0.34, 0]], 0.09, 0.016), coat, { radius: 0, start: PI / 4 });
  rank(base, level, SCAN, 0.42, 0.045);
  const head = new Parts();
  const spots: [number, number][] = level > 2 ? [[0.62, -0.2], [0.42, 0.2]] : [[0.5 + level * 0.03, 0]];
  const top = Math.max(...spots.map(([y]) => y));
  head.add(cyl(0.05, 0.09, top + 0.34, 14), STEEL, { at: [-0.24, top / 2 + 0.17, 0] });
  for (let k = 0; k < 2 + level; k++) head.add(ring(0.085 - k * 0.006, 0.014, 16), k % 2 ? coat : DARK, { at: [-0.24, 0.1 + (k * top) / (2 + level), 0] });
  const docks: Spot[] = [];
  for (const [y, z] of spots) {
    head.add(limb([[-0.24, y - 0.18, z * 0.2], [-0.1, y - 0.12, z * 0.8], [0.04, y - 0.03, z]], 0.045, 0.035, 8, 9), coat);
    head
      .add(turned([[0, 0], [0.17, 0], [0.22, 0.03], [0.21, 0.05], [0, 0.05]], 8), DARK, { at: [0.06, y - 0.04, z], rot: [0, PI / 8, 0] })
      .add(ring(0.165, 0.01, 28), { ...SCAN, glow: 1.8 }, { at: [0.06, y + 0.014, z] });
    docks.push([0.06, y + 0.12, z]);
  }
  // A beacon, and flags of steel that show the wind.
  head.add(ball(0.035, 11), SCAN, { at: [-0.24, top + 0.38, 0] });
  if (level > 1) for (const s of SIDES) head.add(slab([[-0.34, 0], [-0.24, 0], [-0.3, 0.2], [-0.4, 0.2]], 0.02, 0.006), coat, { at: [0, top + 0.08, s * 0.05], rot: [s * 0.5, 0, 0] });
  if (level > 1) for (const s of SIDES) head.add(cyl(0.06, 0.06, 0.22, 14), ORANGE, { at: [-0.28, 0.12, s * 0.2] }).add(cyl(0.066, 0.066, 0.03, 14), DARK, { at: [-0.28, 0.18, s * 0.2] });
  if (level > 3) for (const [y, z] of spots) head.add(ring(0.225, 0.016, 8), GILT, { at: [0.06, y, z], rot: [0, PI / 8, 0] });
  return yard("jet", { base, head, headY: 0.1, bulk: 0.2 }, docks);
}

/** Four field posts around the pad of one large robot. */
function shieldbot(level: number, coat: Finish): Design {
  const base = new Parts();
  base.add(box(0.88, 0.09, 0.88, 0.05), DARK, { at: [0, 0.045, 0] });
  ramp(base, 0.5, FROST);
  rank(base, level, FROST, 0.45, 0.02);
  const head = new Parts();
  head.add(cyl(0.27, 0.29, 0.03, 8), STEEL, { at: [0, 0.015, 0], rot: [0, PI / 8, 0] }).add(ring(0.24, 0.011, 32), FROST, { at: [0, 0.032, 0] });
  const high = 0.5 + level * 0.07;
  for (const s of SIDES) {
    head.add(slab([[-0.42, 0], [-0.26, 0], [-0.2, high * 0.6], [-0.27, high], [-0.36, high], [-0.44, high * 0.4]], 0.13, 0.025), coat, { at: [0, 0, s * 0.33], rot: [0, s * 0.35, 0] });
    head.add(box(0.03, high * 0.5, 0.05, 0.01), FROST, { at: [-0.12, high * 0.45, s * 0.4], rot: [0, s * 0.35, 0.12] });
    // Low walls in front.
    if (level > 1)
      head
        .add(slab([[0.1, 0], [0.4, 0], [0.34, 0.16], [0.14, 0.24]], 0.07, 0.016), coat, { at: [0, 0, s * 0.39] })
        .add(box(0.16, 0.018, 0.075, 0.005), FROST, { at: [0.24, 0.205, s * 0.39], rot: [0, 0, -0.38] });
  }
  head.add(box(0.1, 0.2 + level * 0.04, 0.5, 0.03), DARK, { at: [-0.38, 0.12, 0] });
  if (level > 2)
    head.add(limb([[-0.32, high - 0.03, -0.32], [-0.36, high + 0.18, 0], [-0.32, high - 0.03, 0.32]], 0.035, 0.035, 8, 14), STEEL).add(ball(0.06, 13), FROST, { at: [-0.35, high + 0.14, 0] });
  if (level > 3)
    for (const s of SIDES) head.add(slab([[-0.4, high * 0.55], [-0.3, high * 0.6], [-0.32, high * 1.3], [-0.38, high * 1.3]], 0.024, 0.007), GILT, { at: [0, 0, s * 0.42], rot: [0, s * 0.35, 0] });
  return yard("shieldbot", { base, head, headY: 0.09, bulk: 0.35 }, [[0, 0.03, 0]]);
}

/** Armor plates in racks on both sides. */
function plates(d: Design, finish: Finish) {
  for (const s of SIDES) {
    d.base.add(box(0.62, 0.05, 0.12, 0.014), ORANGE, { at: [-0.04, 0.03, s * 0.55] });
    for (const x of [-0.24, -0.04, 0.16])
      d.base
        .add(slab([[-0.085, 0], [0.085, 0], [0.085, 0.3], [0, 0.4], [-0.085, 0.3]], 0.045, 0.014), finish, { at: [x, 0.05, s * 0.55], rot: [-s * 0.16, 0, 0] })
        .add(box(0.1, 0.035, 0.055, 0.006), ORANGE, { at: [x, 0.24, s * 0.525], rot: [-s * 0.16, 0, 0] });
  }
}
/** A robot arm that builds: one on each side. */
function arms(d: Design, light: Finish) {
  for (const s of SIDES) {
    const z = s * 0.52;
    d.base.add(cyl(0.07, 0.085, 0.1, 14), ORANGE, { at: [0.1, 0.08, z] });
    d.base.add(limb([[0.1, 0.1, z], [0.0, 0.48, z], [0.2, 0.62, z * 0.9], [0.32, 0.44, z * 0.8]], 0.045, 0.026, 8, 16), ALLOY);
    d.base.add(ball(0.055, 11), ORANGE, { at: [0.02, 0.5, z] }).add(ball(0.03, 9), light, { at: [0.325, 0.42, z * 0.79] });
  }
}
/** Shells standing in a tray in front of a corner. */
function rounds(d: Design, tip: Finish, r: number, h: number) {
  for (const s of SIDES) {
    d.base.add(box(0.2, 0.05, 0.3, 0.014), ORANGE, { at: [0.36, 0.06, s * 0.5] });
    for (let i = 0; i < 4; i++)
      d.base.add(turned([[r, 0], [r, h * 0.55], [r * 0.6, h * 0.8], [0, h]], 12), i % 2 ? BRASS : tip, { at: [0.31 + (i >> 1) * 0.1, 0.08, s * 0.5 + ((i % 2) - 0.5) * 0.13] });
  }
}
/** Tanks lying on both sides. */
function bottles(d: Design, finish: Finish, r = 0.1) {
  for (const s of SIDES) {
    d.base.add(cyl(r, r, 0.42, 18), finish, { at: [-0.06, 0.16, s * 0.54], rot: AHEAD });
    for (const e of SIDES)
      d.base
        .add(ball(r, 12), finish, { at: [-0.06 + e * 0.21, 0.16, s * 0.54], scale: [0.6, 1, 1] })
        .add(ring(r * 1.04, 0.016, 18), ORANGE, { at: [-0.06 + e * 0.12, 0.16, s * 0.54], rot: [0, 0, PI / 2] });
  }
}
/** Cells with glowing caps on both sides. */
function cells(d: Design, light: Finish) {
  for (const s of SIDES) for (const x of [-0.24, -0.04, 0.16]) {
    const z = s * 0.55;
    d.base.add(cyl(0.075, 0.075, 0.34, 16), TUNGSTEN, { at: [x, 0.2, z] }).add(cyl(0.082, 0.082, 0.035, 16), ORANGE, { at: [x, 0.31, z] }).add(ball(0.04, 10), light, { at: [x, 0.385, z] });
  }
}
/** Something wide on a pole, tilted to the front. */
function pole(d: Design, z: number, h: number) {
  d.base.add(cyl(0.022, 0.034, h, 10), ALLOY, { at: [-0.42, h / 2, z] }).add(ring(0.038, 0.013, 12), ORANGE, { at: [-0.42, h * 0.6, z] });
}

export const COMMANDER_LOOKS: Looks<CommanderTower, CommanderPart> = {
  slow: [0.5, 0.75, 1],
  towers: {
    trooper: { coat: COATS.trooper, gleam: 0x3fd8ff, foot: 0.52, design: trooper },
    mech: { coat: COATS.mech, gleam: 0xff7a26, foot: 0.52, design: mech },
    baton: { coat: COATS.baton, gleam: 0xa488ff, foot: 0.5, design: baton },
    crawler: { coat: COATS.crawler, gleam: 0x9dff2e, foot: 0.52, design: crawler },
    jet: { coat: COATS.jet, gleam: 0xff7a5a, foot: 0.48, design: jet },
    shieldbot: { coat: COATS.shieldbot, gleam: 0x7fdcff, foot: 0.52, design: shieldbot },
  },
  fittings: {
    "trooper-armor": (d) => plates(d, ALLOY),
    assembly: (d) => arms(d, ION),
    "ap-rounds": (d) => rounds(d, TUNGSTEN, 0.038, 0.26),
    "heavy-rifles": (d) => {
      // Spare rifles lean in racks beside the door.
      for (const s of SIDES) {
        d.base.add(box(0.08, 0.05, 0.3, 0.014), ORANGE, { at: [0.4, 0.05, s * 0.5] });
        for (const k of [-0.09, 0, 0.09])
          d.base
            .add(box(0.045, 0.2, 0.03, 0.008), DARK, { at: [0.38, 0.16, s * 0.5 + k], rot: [0, 0, 0.12] })
            .add(cyl(0.015, 0.015, 0.28, 8), ALLOY, { at: [0.35, 0.38, s * 0.5 + k], rot: [0, 0, 0.12] });
      }
    },

    "wide-flamer": (d) => {
      // Two wide burners stand ready.
      for (const s of SIDES)
        d.base
          .add(cyl(0.05, 0.06, 0.3, 14), ALLOY, { at: [0.2, 0.18, s * 0.56], rot: [0, 0, -0.5] })
          .add(turned([[0.05, 0], [0.13, 0.14], [0.12, 0.14], [0.03, 0.02]], 18), ALLOY, { at: [0.27, 0.3, s * 0.56], rot: [0, 0, -0.5] })
          .add(cyl(0.07, 0.07, 0.01, 14), { ...EMBER, glow: 2.4 }, { at: [0.325, 0.4, s * 0.56], rot: [0, 0, -0.5] })
          .add(ring(0.066, 0.018, 16), ORANGE, { at: [0.17, 0.12, s * 0.56], rot: [0, 0, -0.5] });
    },
    "mech-armor": (d) => plates(d, TUNGSTEN),
    "hot-fuel": (d) => bottles(d, { color: 0xffa32e, rough: 0.12, glow: 0.8 }),
    "fuel-pump": (d) => {
      // A pump with a flywheel beside each pillar.
      for (const s of SIDES) {
        const z = s * 0.58;
        d.base
          .add(box(0.3, 0.22, 0.16, 0.03), ALLOY, { at: [0, 0.14, z] })
          .add(cyl(0.13, 0.13, 0.04, 24), ORANGE, { at: [-0.04, 0.3, z + s * 0.1], rot: [PI / 2, 0, 0] })
          .add(cyl(0.08, 0.08, 0.05, 20), DARK, { at: [-0.04, 0.3, z + s * 0.1], rot: [PI / 2, 0, 0] });
        d.base
          .add(cyl(0.025, 0.025, 0.14, 10), ALLOY, { at: [0.1, 0.31, z] })
          .add(ball(0.04, 11), EMBER, { at: [0.1, 0.4, z] })
          .add(limb([[0.08, 0.2, z], [0.24, 0.42, z], [0.12, 0.6, s * 0.44]], 0.026, 0.026, 8, 12), RUBBER);
      }
    },

    "quick-arms": (d) => arms(d, VOLT),
    "guard-armor": (d) => plates(d, ALLOY),
    "high-charge": (d) => cells(d, VOLT),
    "stun-cells": (d) => {
      // Tall insulators with a spark between them.
      for (const s of SIDES)
        d.base
          .add(turned([[0.07, 0], [0.05, 0.07], [0.08, 0.1], [0.05, 0.16], [0.075, 0.19], [0.045, 0.26], [0.06, 0.29], [0.03, 0.38], [0, 0.39]], 14), CERAMIC, { at: [0.3, 0.04, s * 0.5] })
          .add(ball(0.06, 13), BRASS, { at: [0.3, 0.46, s * 0.5] })
          .add(ring(0.08, 0.012, 18), VOLT, { at: [0.3, 0.46, s * 0.5] });
    },

    "quick-hatch": (d) => arms(d, ACID),
    "long-tanks": (d) => bottles(d, { color: 0xb8d43a, rough: 0.1, glow: 0.5 }, 0.115),
    "strong-acid": (d) => cells(d, { color: 0xd6e01c, rough: 0.05, glow: 1.6 }),
    "big-burst": (d) => {
      // Charges strapped into a ring at the foot.
      for (let i = 0; i < 6; i++)
        d.base
          .around(1, ball(0.085, 13), i % 2 ? TUNGSTEN : { color: 0xb8d43a, rough: 0.1, glow: 0.6 }, { radius: 0.56, at: [0, 0.11, 0], start: 1 + i * 0.86 })
          .around(1, ring(0.088, 0.015, 16), ORANGE, { radius: 0.56, at: [0, 0.11, 0], start: 1 + i * 0.86 });
    },

    "jet-armor": (d) => plates(d, ALLOY),
    "twin-racks": (d) => {
      // Two racks hand up fresh rockets.
      for (const s of SIDES) {
        d.base.add(box(0.12, 0.46, 0.05, 0.014), ALLOY, { at: [0.26, 0.29, s * 0.46], rot: [0, 0, -0.18] });
        for (const y of [0.16, 0.28, 0.4])
          d.base
            .add(cyl(0.03, 0.03, 0.26, 12), CERAMIC, { at: [0.29 + (y - 0.28) * 0.18, y, s * 0.52], rot: AHEAD })
            .add(turned([[0.03, 0], [0.018, 0.04], [0, 0.06]], 12), SCAN, { at: [0.42 + (y - 0.28) * 0.18, y, s * 0.52], rot: AHEAD });
        d.base.add(box(0.14, 0.04, 0.12, 0.01), ORANGE, { at: [0.3, 0.52, s * 0.49] });
      }
    },
    "wide-rockets": (d) => rounds(d, ORANGE, 0.055, 0.22),
    "heavy-rockets": (d) => {
      for (const s of SIDES)
        d.base
          .add(turned([[0.06, 0], [0.07, 0.03], [0.07, 0.36], [0.05, 0.46], [0, 0.54]], 16), TUNGSTEN, { at: [0.1, 0.04, s * 0.5] })
          .add(ring(0.072, 0.016, 18), ORANGE, { at: [0.1, 0.34, s * 0.5] });
      for (const s of SIDES)
        for (let i = 0; i < 4; i++)
          d.base.add(box(0.09, 0.12, 0.014, 0.004), ALLOY, { at: [0.1 + Math.cos((i * PI) / 2) * 0.08, 0.09, s * 0.5 + Math.sin((i * PI) / 2) * 0.08], rot: [0, (-i * PI) / 2, 0] });
    },

    "thick-shield": (d) => plates(d, TUNGSTEN),
    "wide-stance": (d) => {
      // Barriers fold out on both sides.
      for (const s of SIDES) {
        for (const x of [0.02, 0.36]) d.base.add(cyl(0.035, 0.05, 0.34, 12), ORANGE, { at: [x, 0.17, s * 0.57] }).add(ball(0.035, 10), FROST, { at: [x, 0.36, s * 0.57] });
        d.base.add(box(0.32, 0.2, 0.03, 0.012), ALLOY, { at: [0.19, 0.2, s * 0.57] });
        for (const y of [0.14, 0.26]) d.base.add(box(0.3, 0.02, 0.036, 0.006), FROST, { at: [0.19, y, s * 0.57] });
      }
    },
    "cold-field": (d) => cells(d, FROST),
    scanner: (d) => {
      pole(d, 0.42, 1.02);
      d.base
        .add(turned([[0, 0], [0.12, 0.03], [0.2, 0.12], [0.19, 0.125], [0.1, 0.05], [0, 0.03]], 22), ALLOY, { at: [-0.42, 1.0, 0.42], rot: [0, 0, -0.7] })
        .add(ball(0.04, 10), FROST, { at: [-0.34, 1.09, 0.42] });
    },
  },
};
