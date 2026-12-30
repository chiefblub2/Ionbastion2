import { BoxGeometry, type Object3D } from "three";
import type { Design } from "./models";
import { DARK, ION, LAMP, STEEL } from "./palette";
import { type Finish, Parts, cyl, gem, plate, ring, slab, turned } from "./surface";
import { GILT, PI } from "./towers/kit";

/** A piece of the drill that moves by itself. */
export interface Gear {
  parts: Parts;
  at: [number, number, number];
  /** Its place after `t` seconds of work. `pace` is 0 at rest and 1 at full speed, `left` the share of the ore still in the ground. */
  move: (piece: Object3D, t: number, pace: number, left: number) => void;
}

const ORE: Finish = { color: 0x59f0c8, rough: 0.3, glow: 0.7 };
/** Teeth are painted: bare metal turns black in the shade of the machine. */
const TOOTH: Finish = { color: 0xd3dbde, metal: 0.3, rough: 0.35 };
const GOLD: Finish = { color: 0xe6b14a, metal: 0.4, rough: 0.35 };
const COG: Finish = { color: 0x66717a, metal: 0.4, rough: 0.4 };

/** Turns of the bit per second of work, in radians. */
const TURN = 1.9;
const BIT = 0.33;
/** Around the bit there is room only in the corners of the cell. Motors take them in this order, the front left one first. */
const CORNERS = [0.75, 1.75, 0.25, 1.25].map((k) => k * PI);

/** A closed band, open in the middle, from `low` to `high`. */
const hoop = (out: number, low: number, high: number, wall = 0.035) =>
  turned([[out - wall, low], [out - 0.008, low], [out, low + 0.008], [out, high - 0.008], [out - 0.008, high], [out - wall, high], [out - wall - 0.004, (low + high) / 2], [out - wall, low]], 44);

/**
 * A crown drill: a hollow bit turns around the crystals, driven at its rim by motors in the corners of the cell. The
 * second and third level put a narrower tier on it that turns the other way, the fourth a motor in every corner and golden teeth.
 */
export function drill(level: number, coat: Finish): Design {
  const base = new Parts();
  const gold = level > 3;
  const teeth = gold ? GOLD : TOOTH;
  const motors = CORNERS.slice(0, [2, 3, 3, 4][level - 1]);
  for (const start of motors) {
    base.around(1, plate(0.12, 0.05, 6, 0.014), DARK, { radius: 0.47, start });
    base.around(1, turned([[0.095, 0.04], [0.105, 0.07], [0.105, 0.22], [0.08, 0.26], [0, 0.26]], 18), coat, { radius: 0.47, start });
    base.around(1, ring(0.107, 0.013, 24), LAMP, { radius: 0.47, at: [0, 0.15, 0], start });
    if (level > 2) base.around(1, slab([[0.53, 0], [0.6, 0], [0.59, 0.12], [0.56, 0.3], [0.52, 0.3]], 0.09, 0.014), gold ? GILT : STEEL, { radius: 0, start });
  }
  // Where no motor stands, a bracket with a roller keeps the bit upright.
  for (const start of CORNERS.slice(motors.length)) {
    base.around(1, slab([[0.36, 0.4], [0.57, 0.34], [0.6, 0], [0.52, 0], [0.5, 0.29], [0.36, 0.33]], 0.11, 0.014), coat, { radius: 0, start });
    if (level > 2) base.around(1, cyl(0.03, 0.03, 0.1, 12), ION, { radius: 0.56, at: [0, 0.2, 0], start });
  }

  const bit = new Parts();
  bit.add(hoop(BIT, 0.13, 0.33), coat).add(ring(BIT + 0.004, 0.012, 48), LAMP, { at: [0, 0.255, 0] });
  // Cutting teeth below, a cogged rim above.
  bit.around(11, slab([[-0.075, 0.1], [0.06, 0.1], [0.045, 0.02], [0.07, -0.11], [-0.03, -0.02]], 0.055, 0.012), teeth, { radius: BIT - 0.015, at: [0, 0.1, 0], rot: [0, PI / 2, 0] });
  bit.add(hoop(BIT + 0.012, 0.32, 0.375, 0.06), COG).around(26, new BoxGeometry(0.045, 0.05, 0.04), teeth, { radius: BIT + 0.026, at: [0, 0.348, 0] });
  const sink = (t: number) => Math.sin(t * 2.1) * 0.03;
  const gears: Gear[] = [{ parts: bit, at: [0, 0, 0], move: (g, t) => { g.rotation.y = -t * TURN; g.position.y = sink(t); } }];

  for (let i = 1; i < Math.min(level, 3); i++) {
    const [out, y] = [BIT - i * 0.055, 0.38 + (i - 1) * 0.12];
    const tier = new Parts().add(hoop(out, y, y + 0.1), i % 2 ? STEEL : coat).add(ring(out - 0.012, 0.012, 40), i % 2 ? ION : LAMP, { at: [0, y + 0.104, 0] });
    tier.around(12 - i * 2, slab([[0, 0], [0.07, 0.03], [0.05, 0.09], [0, 0.1]], 0.05, 0.01), teeth, { radius: out - 0.01, at: [0, y, 0], rot: [0, 0.5, 0] });
    gears.push({ parts: tier, at: [0, 0, 0], move: (g, t) => { g.rotation.y = (i % 2 ? 1 : -1) * t * (TURN + i * 0.7); g.position.y = sink(t); } });
  }

  // The third tier hides the crystals, so it is filled with ore and sinks with what is left in the ground.
  if (level > 2) {
    base.add(cyl(0.18, 0.18, 0.02, 20), DARK, { at: [0, 0.5, 0] });
    const heap = new Parts().around(6, gem(0.075), ORE, { radius: 0.11, at: [0, 0.03, 0], rot: [0.5, 0, 0.3] }).add(gem(0.1), ORE, { at: [0, 0.07, 0] });
    gears.push({ parts: heap, at: [0, 0.51, 0], move: (g, _, pace, left) => { const full = Math.max(left, pace * 0.3); g.visible = full > 0.01; g.position.y = (full - 1) * 0.1; } });
  }

  // Splinters fly out while it works.
  const chips = new Parts();
  for (let k = 0; k < 5; k++) chips.add(gem(0.024 + (k % 3) * 0.008), ORE, { at: [Math.cos(k * 2.5) * 0.13, (k % 3) * 0.05, Math.sin(k * 2.5) * 0.13], rot: [k, k, 0] });
  gears.push({
    parts: chips,
    at: [0, level > 2 ? 0.6 : 0.42, 0],
    move: (g, t, pace) => {
      const p = (t * 0.8) % 1;
      const wide = 0.7 + p * 0.9;
      g.visible = pace > 0.05;
      g.position.y = p * (1.1 - p) * 1.1;
      g.scale.set(wide, 1, wide).multiplyScalar(Math.max(pace, 0.05));
      g.rotation.y = Math.floor(t * 0.8) * 2.4;
    },
  });

  // The pinions mesh with the rim: smaller, so faster.
  const pinion = new Parts().add(cyl(0.028, 0.028, 0.2, 10), STEEL, { at: [0, 0.29, 0] }).add(cyl(0.085, 0.085, 0.06, 18), COG, { at: [0, 0.345, 0] });
  pinion
    .around(8, new BoxGeometry(0.045, 0.055, 0.04), teeth, { radius: 0.095, at: [0, 0.345, 0] })
    .add(cyl(0.045, 0.05, 0.05, 14), coat, { at: [0, 0.395, 0] })
    .add(cyl(0.028, 0.028, 0.02, 10), LAMP, { at: [0, 0.42, 0] });
  for (const a of motors) gears.push({ parts: pinion, at: [Math.cos(a) * 0.47, 0, Math.sin(a) * 0.47], move: (g, t) => void (g.rotation.y = t * TURN * 3.25) });

  return { base, head: new Parts(), barrel: new Parts(), headY: 0, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], bulk: 0, gears };
}
