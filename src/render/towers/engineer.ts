import type { EngineerPart, EngineerTower } from "../../sim/types";
import type { Design } from "../models";
import { ACID, COPPER, DARK, EMBER, FROST, ION, ORANGE, STEEL, VOLT } from "../palette";
import { type Finish, Parts, ball, box, cyl, gem, limb, ring, slab, turned } from "../surface";
import { AHEAD, ALLOY, BRASS, CERAMIC, GILT, HAZARD, type Looks, PI, SIDES, TUNGSTEN, rank } from "./kit";

type Spot = [number, number, number];
/** Every tower of the grid wears the same band, where its links begin. */
export const LINK_HEIGHT = 0.3;
export const LINK_EDGE = 0.4;
const LINK: Finish = { color: 0x4dffd2, rough: 0.3, glow: 2.2 };
const JUICE: Finish = { color: 0x8fdc34, rough: 0.08, glow: 0.7 };
const LENS: Finish = { color: 0xff8a2a, rough: 0.06, glow: 1.3 };
const STILL: Finish = { color: 0x9fd4ff, rough: 0.05, glow: 0.7 };

/** Four ports on short arms around the foot; more of them light up with the level. */
function ports(p: Parts, level: number, coat: Finish) {
  p.around(4, limb([[0.24, 0.1, 0], [0.4, 0.13, 0], [LINK_EDGE, LINK_HEIGHT - 0.05, 0]], 0.032, 0.026, 7, 8), DARK, { radius: 0, start: PI / 4 });
  p.around(4, cyl(0.052, 0.042, 0.07, 14), coat, { radius: LINK_EDGE, at: [0, LINK_HEIGHT - 0.03, 0], start: PI / 4 });
  p.around(4, ball(0.034, 11), LINK, { radius: LINK_EDGE, at: [0, LINK_HEIGHT + 0.015, 0], start: PI / 4 });
  if (level > 2) p.around(4, ring(0.056, 0.01, 16), COPPER, { radius: LINK_EDGE, at: [0, LINK_HEIGHT - 0.01, 0], start: PI / 4 });
}
/** A tiled foot, the same for all six. */
function foot(level: number, coat: Finish, light: Finish) {
  const p = new Parts();
  p.add(box(0.86, 0.07, 0.86, 0.05), DARK, { at: [0, 0.035, 0] });
  p.around(4, slab([[0.1, 0.07], [0.42, 0.07], [0.42, 0.1], [0.14, 0.12]], 0.3, 0.012), coat, { radius: 0 });
  rank(p, level, light, 0.44, 0.045);
  ports(p, level, coat);
  return p;
}

/** A tuning fork with a ball of plasma between its prongs. */
function pulse(level: number, coat: Finish): Design {
  const base = foot(level, coat, ION);
  base.add(cyl(0.17, 0.22, 0.12, 20), STEEL, { at: [0, 0.14, 0] });

  const head = new Parts();
  head.add(cyl(0.15, 0.17, 0.05, 20), DARK, { at: [0, 0.025, 0] });
  head.add(slab([[-0.2, 0.04], [0.1, 0.04], [0.16, 0.12], [0.08, 0.27], [-0.14, 0.29], [-0.24, 0.16]], 0.2, 0.035), coat);
  for (const s of SIDES) {
    head.add(box(0.2, 0.09, 0.03, 0.01), DARK, { at: [-0.04, 0.17, s * 0.11] });
    for (let i = 0; i < level; i++) head.add(box(0.024, 0.06, 0.012, 0.004), ION, { at: [-0.1 + i * 0.045, 0.17, s * 0.126] });
  }
  if (level > 1) head.add(slab([[-0.26, 0.2], [-0.16, 0.22], [-0.22, 0.44], [-0.28, 0.42]], 0.03, 0.01), STEEL).add(ball(0.022, 9), LINK, { at: [-0.25, 0.45, 0] });

  const long = 0.34 + level * 0.055;
  const gap = 0.075 + level * 0.008;
  const barrel = new Parts();
  barrel.add(cyl(0.085, 0.1, 0.14, 18), STEEL, { at: [0, 0, 0], rot: AHEAD });
  for (const s of SIDES) {
    barrel.add(limb([[0.02, 0, s * 0.05], [0.1, 0, s * gap * 1.5], [long * 0.65, 0, s * gap * 1.55], [long, 0, s * gap]], 0.036, 0.017, 8, 12), coat);
    for (let i = 0; i < 1 + level; i++) barrel.add(ring(0.04, 0.011, 14), COPPER, { at: [0.12 + i * 0.055, 0, s * gap * 1.53], rot: [0, 0, PI / 2] });
    barrel.add(ball(0.021, 9), ION, { at: [long, 0, s * gap] });
  }
  if (level > 2)
    for (const s of SIDES)
      barrel.add(limb([[0.02, s * 0.05, 0], [0.12, s * gap * 1.45, 0], [long * 0.55, s * gap * 1.4, 0], [long * 0.85, s * gap * 0.8, 0]], 0.028, 0.013, 7, 12), level > 3 ? GILT : STEEL);
  barrel.add(ball(0.045 + level * 0.007, 14), { ...ION, glow: 3 }, { at: [long * 0.72, 0, 0] });
  return { base, head, barrel, headY: 0.2, barrelAt: [0.14, 0.17, 0], muzzle: long, pitch: 0.05, recoil: 0.06, bores: [[0, 0]], bulk: 0.09 };
}

/** An obelisk of three fins that hold a burning lens. */
function pylon(level: number, coat: Finish): Design {
  const base = foot(level, coat, EMBER);
  const high = 0.52 + level * 0.07;
  base.add(cyl(0.13, 0.2, 0.14, 6), STEEL, { at: [0, 0.14, 0] });
  base.around(3, slab([[0.08, 0.08], [0.24, 0.1], [0.2, high * 0.55], [0.13, high + 0.02], [0.09, high], [0.1, high * 0.5]], 0.06, 0.014), coat, { radius: 0 });
  base.add(cyl(0.05, 0.07, high - 0.1, 14), DARK, { at: [0, high / 2, 0] });
  for (let i = 0; i < 2 + level; i++) base.add(ring(0.075, 0.014, 18), i % 2 ? COPPER : { ...EMBER, glow: 1.2 }, { at: [0, 0.24 + i * 0.075, 0] });
  if (level > 2) base.around(3, slab([[0.2, 0.1], [0.3, 0.12], [0.27, high * 0.42], [0.21, high * 0.5]], 0.03, 0.01), STEEL, { radius: 0, start: PI / 3 });

  const head = new Parts();
  const r = 0.12 + level * 0.014;
  // The lens hangs in a ring; it turns to what it burns.
  head.add(turned([[0.05, 0], [0.09, 0.02], [0.07, 0.05], [0, 0.05]], 16), STEEL);
  for (const s of SIDES) head.add(limb([[0, 0.03, s * 0.03], [0, 0.06, s * r * 1.1], [0, 0.05 + r, s * r * 1.28]], 0.028, 0.02, 7, 10), coat);
  head.add(ring(r * 1.15, 0.022, 28), level > 3 ? GILT : STEEL, { at: [0, 0.05 + r, 0], rot: [0, 0, PI / 2] });
  if (level > 1) head.add(turned([[0, 0.12], [0.03, 0.08], [0.035, 0], [0, 0]], 12), coat, { at: [0, 0.05 + r * 2.15, 0] });
  if (level > 2) for (const s of SIDES) head.add(slab([[-0.05, 0], [0.05, 0], [0, 0.16]], 0.025, 0.006), coat, { at: [0, 0.05 + r * 1.7, s * r * 1.05], rot: [s * 0.55, 0, 0] });

  const barrel = new Parts();
  barrel.add(ball(r, 20), LENS, { scale: [0.42, 1, 1] });
  barrel.add(ring(r * 0.62, 0.012, 22), { ...EMBER, glow: 3 }, { at: [r * 0.36, 0, 0], rot: [0, 0, PI / 2] });
  return { base, head, barrel, headY: high, barrelAt: [0, 0.05 + r, 0], muzzle: r * 0.45, pitch: 0, recoil: 0, bores: [], bulk: r };
}

/** A mast with crossbars and insulators, as on a power line. */
function relay(level: number, coat: Finish): Design {
  const base = foot(level, coat, VOLT);
  const high = 0.7 + level * 0.08;
  // Four legs that meet on the way up.
  base.around(4, limb([[0.24, 0.1, 0], [0.1, high * 0.5, 0], [0.05, high, 0]], 0.03, 0.022, 6, 8), coat, { radius: 0 });
  for (let i = 1; i < 3 + level; i++) base.add(ring(0.24 - (i / (4 + level)) * 0.2, 0.012, 4), STEEL, { at: [0, 0.1 + (i * (high - 0.1)) / (4 + level), 0], rot: [0, 0, 0] });
  base.add(cyl(0.035, 0.05, high - 0.1, 12), DARK, { at: [0, high / 2, 0] });

  const head = new Parts();
  const arms = 1 + Math.min(2, level - (level > 3 ? 2 : 1));
  for (let k = 0; k < arms; k++) {
    const y = 0.04 - k * 0.19;
    const w = 0.27 + k * 0.06 + level * 0.01;
    head.add(slab([[-w, 0.02], [-0.06, -0.02], [0.06, -0.02], [w, 0.02], [0.06, 0.05], [-0.06, 0.05]], 0.05, 0.012), k % 2 ? STEEL : coat, { at: [0, y, 0], rot: [0, k * 0.8 + PI / 2, 0] });
    for (const s of SIDES) {
      const at = (r: number): Spot => [Math.sin(k * 0.8 + PI / 2 + PI / 2) * s * r, 0, Math.cos(k * 0.8 + PI / 2 + PI / 2) * s * r];
      const [x, , z] = at(w * 0.92);
      for (let i = 0; i < 3; i++) head.add(cyl(0.045 - i * 0.006, 0.045 - i * 0.006, 0.022, 14), CERAMIC, { at: [x, y - 0.03 - i * 0.032, z] });
      head.add(ball(0.03, 11), VOLT, { at: [x, y - 0.13, z] });
    }
  }
  // The coil on top.
  const r = 0.1 + level * 0.012;
  for (let i = 0; i < 2; i++) head.add(ring(r - i * 0.03, 0.03, 26), i ? COPPER : coat, { at: [0, 0.12 + i * 0.05, 0] });
  head.add(cyl(0.04, 0.05, 0.14, 14), CERAMIC, { at: [0, 0.12, 0] });
  head.add(ball(0.06 + level * 0.006, 16), VOLT, { at: [0, 0.25, 0] });
  if (level > 3) head.around(3, slab([[0.08, 0.1], [0.13, 0.13], [0.09, 0.36], [0.06, 0.32]], 0.02, 0.006), GILT, { radius: 0 });
  return { base, head, barrel: new Parts().add(cyl(0.012, 0.012, 0.03, 6), STEEL), headY: high, barrelAt: [0, 0.25, 0], muzzle: 0.02, pitch: 0, recoil: 0, bores: [], bulk: r };
}

/** A machine with a glass kettle, a beating piston and a nozzle. */
function pump(level: number, coat: Finish): Design {
  const base = foot(level, coat, ACID);
  base.add(cyl(0.25, 0.28, 0.08, 24), STEEL, { at: [0, 0.13, 0] });
  // Pipes go out to the ports.
  base.around(4, limb([[0.2, 0.17, 0], [0.32, 0.2, 0], [LINK_EDGE, LINK_HEIGHT - 0.04, 0]], 0.024, 0.024, 8, 8), JUICE, { radius: 0, start: PI / 4 });

  const head = new Parts();
  const r = 0.16 + level * 0.014;
  head.add(cyl(0.2, 0.22, 0.05, 22), DARK, { at: [0, 0.025, 0] });
  head.add(ball(r, 22), JUICE, { at: [-0.06, 0.06 + r, 0] });
  head.add(ring(r * 1.02, 0.02, 30), coat, { at: [-0.06, 0.06 + r, 0] });
  for (const rot of [0, PI / 2]) head.add(ring(r * 1.02, 0.014, 30), DARK, { at: [-0.06, 0.06 + r, 0], rot: [PI / 2, 0, rot] });
  // One piston, later two.
  for (const s of level > 2 ? SIDES : [-1]) {
    head.add(cyl(0.055, 0.055, 0.2, 16), STEEL, { at: [-0.06, 0.13, s * (r + 0.075)] });
    head.add(cyl(0.026, 0.026, 0.16, 12), CERAMIC, { at: [-0.06, 0.28, s * (r + 0.075)] }).add(cyl(0.045, 0.045, 0.035, 14), ORANGE, { at: [-0.06, 0.36, s * (r + 0.075)] });
    head.add(limb([[-0.06, 0.37, s * (r + 0.075)], [-0.06, 0.1 + r * 2.25, s * r * 0.6], [-0.06, 0.05 + r * 2.05, 0]], 0.02, 0.02, 7, 10), COPPER);
  }
  head.add(cyl(0.05, 0.07, 0.07, 14), coat, { at: [-0.06, 0.08 + r * 2, 0] });
  if (level > 1) head.add(turned([[0.0, 0.08], [0.03, 0.08], [0.036, 0.0], [0, 0]], 12), ACID, { at: [-0.06, 0.12 + r * 2, 0] });
  if (level > 3) head.around(5, slab([[r * 0.7, 0.03], [r + 0.03, 0.08], [r + 0.045, r], [r + 0.02, r * 0.9]], 0.022, 0.006), GILT, { radius: 0, at: [-0.06, 0.02, 0] });

  const long = 0.24 + level * 0.03;
  const barrel = new Parts();
  barrel.add(cyl(0.036, 0.05, long, 14), coat, { at: [long / 2, 0, 0], rot: AHEAD });
  barrel.add(ring(0.055, 0.014, 16), COPPER, { at: [long * 0.4, 0, 0], rot: [0, 0, PI / 2] });
  barrel.add(turned([[0.03, 0], [0.036, 0.03], [0.07, 0.09], [0.06, 0.095], [0.025, 0.04], [0, 0.03]], 16), STEEL, { at: [long - 0.02, 0, 0], rot: AHEAD });
  barrel.add(cyl(0.028, 0.028, 0.02, 12), ACID, { at: [long + 0.02, 0, 0], rot: AHEAD });
  return { base, head, barrel, headY: 0.17, barrelAt: [r * 0.7, 0.12, 0], muzzle: long + 0.05, pitch: 0.1, recoil: 0.04, bores: [[0, 0]], bulk: r };
}

/** A flat panel full of missile cells that looks up into the sky. */
function array(level: number, coat: Finish): Design {
  const base = foot(level, coat, ION);
  base.add(cyl(0.2, 0.26, 0.12, 8), STEEL, { at: [0, 0.14, 0] });

  const head = new Parts();
  head.add(cyl(0.2, 0.2, 0.05, 22), DARK, { at: [0, 0.025, 0] });
  const wide = 0.3 + level * 0.045;
  for (const s of SIDES) head.add(slab([[-0.14, 0.03], [0.14, 0.03], [0.05, 0.3], [-0.07, 0.3]], 0.05, 0.014), coat, { at: [0, 0, s * (wide * 0.5 + 0.045)] });
  head.add(cyl(0.035, 0.035, wide + 0.16, 14), STEEL, { at: [-0.01, 0.26, 0], rot: [PI / 2, 0, 0] });
  if (level > 1) head.add(box(0.14, 0.13, wide * 0.7, 0.02), DARK, { at: [-0.16, 0.11, 0] }).add(box(0.02, 0.04, wide * 0.5, 0.006), ION, { at: [-0.235, 0.13, 0] });

  // The panel is the barrel: x is where it looks.
  const barrel = new Parts();
  const rows = level > 2 ? 3 : 2;
  const cols = 1 + level > 4 ? 4 : 1 + level;
  const tall = 0.13 * rows + 0.05;
  barrel.add(box(0.16, tall, wide, 0.025), coat, { at: [0.03, 0, 0] });
  barrel.add(box(0.03, tall + 0.035, wide + 0.035, 0.01), HAZARD, { at: [0.09, 0, 0] });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const [y, z] = [(r - (rows - 1) / 2) * 0.13, ((c - (cols - 1) / 2) * (wide - 0.03)) / cols];
    barrel.add(box(0.03, 0.1, (wide - 0.06) / cols, 0.008), DARK, { at: [0.105, y, z] });
    barrel.add(turned([[0.03, 0], [0.028, 0.03], [0, 0.075]], 12), (r + c) % 2 ? ORANGE : { ...ION, glow: 1.5 }, { at: [0.105, y, z], rot: AHEAD });
  }
  for (const s of SIDES) barrel.add(box(0.12, tall * 0.8, 0.02, 0.006), STEEL, { at: [0.02, 0, s * (wide / 2 + 0.012)] });
  if (level > 3) for (const s of SIDES) barrel.add(slab([[-0.05, 0], [0.12, 0], [0.04, 0.14], [-0.04, 0.12]], 0.018, 0.006), GILT, { at: [0, tall / 2, s * wide * 0.36] });
  return { base, head, barrel, headY: 0.2, barrelAt: [0, 0.28, 0], muzzle: 0.18, pitch: -0.55, recoil: 0.05, bores: [[0, 0]], bulk: wide / 2 };
}

/** Rings that turn around a still crystal. */
function stasis(level: number, coat: Finish): Design {
  const base = foot(level, coat, FROST);
  base.add(turned([[0.26, 0.1], [0.28, 0.14], [0.2, 0.2], [0.1, 0.22], [0, 0.22]], 22), STEEL);
  base.around(4, limb([[0.25, 0.12, 0], [0.33, 0.28, 0], [0.3, 0.42, 0]], 0.032, 0.02, 7, 9), coat, { radius: 0 });
  base.around(4, ball(0.026, 10), FROST, { radius: 0.3, at: [0, 0.44, 0] });

  const head = new Parts();
  const r = 0.2 + level * 0.018;
  const y = 0.2 + r;
  head.add(cyl(0.02, 0.05, 0.16, 12), DARK, { at: [0, 0.08, 0] });
  head.add(gem(0.09 + level * 0.008), STILL, { at: [0, y, 0], scale: [0.8, 1.3, 0.8] });
  head.add(ring(r, 0.024, 36), coat, { at: [0, y, 0], rot: [0.5, 0, 0] });
  head.add(ring(r * 0.82, 0.016, 32), COPPER, { at: [0, y, 0], rot: [-0.9, 0, 0.5] });
  if (level > 1) head.add(ring(r * 1.18, 0.014, 38), STEEL, { at: [0, y, 0], rot: [0.2, 0, 1.2] });
  if (level > 2) head.around(2, box(0.05, 0.05, 0.05, 0.01), FROST, { radius: r * 1.18, at: [0, y, 0] }).add(ring(r * 0.64, 0.012, 28), { ...FROST, glow: 1.4 }, { at: [0, y, 0], rot: [1.4, 0, 0.2] });
  if (level > 3) head.add(ring(r * 1.32, 0.018, 42), GILT, { at: [0, y, 0], rot: [-0.25, 0, -0.35] });
  return { base, head, barrel: new Parts().add(cyl(0.012, 0.012, 0.03, 6), STEEL), headY: 0.2, barrelAt: [0, y, 0], muzzle: 0.02, pitch: 0, recoil: 0, bores: [], bulk: r };
}

/** A box with a socket and a cable: one more link. */
function port(d: Design) {
  for (const s of SIDES) {
    d.base
      .add(box(0.16, 0.16, 0.13, 0.02), ORANGE, { at: [0, 0.15, s * 0.47] })
      .add(cyl(0.045, 0.045, 0.05, 14), ALLOY, { at: [0, 0.25, s * 0.47] })
      .add(ball(0.036, 11), LINK, { at: [0, 0.29, s * 0.47] });
    d.base.add(limb([[0.07, 0.2, s * 0.47], [0.2, 0.24, s * 0.46], [0.24, 0.14, s * 0.3], [0.14, 0.16, s * 0.18]], 0.02, 0.02, 7, 14), ALLOY);
  }
}
/** A clamped cylinder that lies beside the foot. */
function cell(p: Parts, z: number, light: Finish, r = 0.075) {
  p.add(cyl(r, r, 0.42, 16), ALLOY, { at: [0, 0.17, z], rot: AHEAD });
  for (const x of [-0.13, 0, 0.13]) p.add(ring(r * 1.05, 0.014, 18), x ? ORANGE : light, { at: [x, 0.17, z], rot: [0, 0, PI / 2] });
}

export const ENGINEER_LOOKS: Looks<EngineerTower, EngineerPart> = {
  slow: [0.32, 0.6, 1],
  towers: {
    pulse: { coat: { color: 0xc4d0d4, metal: 0.15, rough: 0.4 }, gleam: 0x3fd8ff, foot: 0.44, design: pulse },
    pylon: { coat: { color: 0x9c3f2c, metal: 0.15, rough: 0.5 }, gleam: 0xff7a26, foot: 0.44, design: pylon },
    relay: { coat: { color: 0x5a4c9e, metal: 0.15, rough: 0.42 }, gleam: 0xa488ff, foot: 0.44, design: relay },
    pump: { coat: { color: 0x5e7e30, metal: 0.15, rough: 0.5 }, gleam: 0x9dff2e, foot: 0.44, design: pump },
    array: { coat: { color: 0xcf9a2a, metal: 0.15, rough: 0.45 }, gleam: 0x3fd8ff, foot: 0.44, design: array },
    stasis: { coat: { color: 0x3f7fb0, metal: 0.15, rough: 0.4 }, gleam: 0x9fd4ff, foot: 0.44, design: stasis },
  },
  fittings: {
    "pulse-port": port,
    "long-node": (d) => {
      const from = d.muzzle;
      d.barrel.add(cyl(0.03, 0.03, 0.3, 12), ALLOY, { at: [from + 0.12, 0, 0], rot: AHEAD });
      for (const x of [0.02, 0.12, 0.22]) d.barrel.add(ring(0.075 - x * 0.12, 0.018, 20), ORANGE, { at: [from + x, 0, 0], rot: [0, 0, PI / 2] });
      d.barrel.add(ball(0.036, 11), ION, { at: [from + 0.28, 0, 0] });
      d.muzzle += 0.28;
    },
    "dense-pulse": (d) => {
      d.head
        .add(cyl(0.1, 0.12, 0.05, 18), ORANGE, { at: [-0.05, 0.31, 0] })
        .add(turned([[0, 0], [0.085, 0], [0.09, 0.03], [0.09, 0.17], [0.05, 0.22], [0, 0.22]], 20), TUNGSTEN, { at: [-0.05, 0.33, 0] });
      for (const y of [0.39, 0.46]) d.head.add(ring(0.092, 0.012, 22), ION, { at: [-0.05, y, 0] });
    },
    sync: (d) => {
      // Two dials that run at the same time.
      for (const s of SIDES)
        d.head
          .add(cyl(0.11, 0.11, 0.035, 22), ALLOY, { at: [-0.05, 0.22, s * 0.16], rot: [PI / 2, 0, 0] })
          .add(ring(0.1, 0.014, 22), ORANGE, { at: [-0.05, 0.22, s * 0.18], rot: [PI / 2, 0, 0] })
          .add(box(0.02, 0.09, 0.012, 0.004), LINK, { at: [-0.03, 0.25, s * 0.182], rot: [0, 0, -0.6] });
    },

    "wide-lens": (d) => {
      d.head.add(turned([[d.bulk * 1.25, 0], [d.bulk * 1.7, 0.1], [d.bulk * 1.64, 0.11], [d.bulk * 1.18, 0.015]], 28), ALLOY, { at: [0.03, d.barrelAt[1], 0], rot: AHEAD });
      d.head.add(ring(d.bulk * 1.68, 0.016, 32), ORANGE, { at: [0.135, d.barrelAt[1], 0], rot: [0, 0, PI / 2] });
    },
    "far-lens": (d) => {
      for (const [x, r] of [[0.14, 0.8], [0.27, 0.62]])
        d.head
          .add(ring(d.bulk * r, 0.02, 24), ORANGE, { at: [x, d.barrelAt[1], 0], rot: [0, 0, PI / 2] })
          .add(cyl(d.bulk * r, d.bulk * r, 0.012, 22), { ...LENS, glow: 0.8 }, { at: [x, d.barrelAt[1], 0], rot: AHEAD });
      for (const s of SIDES) d.head.add(cyl(0.013, 0.013, 0.28, 8), ALLOY, { at: [0.14, d.barrelAt[1], s * d.bulk * 0.95], rot: AHEAD });
    },
    "hot-core": (d) => {
      // Fire shows through a cage around the shaft.
      d.base.add(cyl(0.12, 0.12, 0.2, 16), { ...EMBER, glow: 1.6 }, { at: [0, 0.32, 0] });
      for (const y of [0.22, 0.32, 0.42]) d.base.add(ring(0.15, 0.022, 6), y === 0.32 ? TUNGSTEN : ORANGE, { at: [0, y, 0] });
      d.base.around(6, box(0.02, 0.2, 0.035, 0.006), TUNGSTEN, { radius: 0.14, at: [0, 0.32, 0] });
    },
    "fast-burn": (d) => { for (const s of SIDES) cell(d.base, s * 0.5, EMBER, 0.085); },

    booster: (d) => {
      d.head.add(ring(0.3, 0.026, 34), ORANGE, { at: [0, 0.34, 0] }).add(ring(0.24, 0.016, 32), ALLOY, { at: [0, 0.39, 0] });
      d.head.around(3, limb([[0.03, 0.1, 0], [0.18, 0.18, 0], [0.29, 0.33, 0]], 0.018, 0.016, 7, 8), ALLOY, { radius: 0 });
      d.head.around(3, ball(0.034, 10), VOLT, { radius: 0.3, at: [0, 0.37, 0] });
    },
    "long-arcs": (d) => {
      // Whips that reach far out.
      d.head.around(4, limb([[0.03, 0.0, 0], [0.26, 0.12, 0], [0.44, 0.04, 0]], 0.022, 0.012, 7, 10), ALLOY, { radius: 0, start: PI / 4 });
      d.head.around(4, ball(0.036, 11), VOLT, { radius: 0.44, at: [0, 0.03, 0], start: PI / 4 });
      d.head.around(4, ring(0.034, 0.012, 12), ORANGE, { radius: 0.2, at: [0, 0.095, 0], rot: [0, 0, PI / 2 + 0.3], start: PI / 4 });
    },
    capacitors: (d) => {
      for (const s of SIDES) for (const x of [-0.09, 0.09]) {
        d.base.add(cyl(0.07, 0.07, 0.24, 16), TUNGSTEN, { at: [x, 0.22, s * 0.48] });
        for (const y of [0.13, 0.31]) d.base.add(cyl(0.077, 0.077, 0.03, 16), ORANGE, { at: [x, y, s * 0.48] });
        d.base.add(ball(0.03, 10), VOLT, { at: [x, 0.36, s * 0.48] });
      }
    },
    switch: (d) => {
      // Knife switches like in an old power station.
      d.base.add(box(0.1, 0.32, 0.34, 0.02), ALLOY, { at: [0.47, 0.26, 0] });
      for (const z of [-0.09, 0.09])
        d.base
          .add(box(0.03, 0.05, 0.05, 0.008), ORANGE, { at: [0.53, 0.18, z] })
          .add(limb([[0.53, 0.18, z], [0.62, 0.36, z]], 0.018, 0.018, 7, 4), COPPER)
          .add(ball(0.03, 10), VOLT, { at: [0.62, 0.38, z] });
    },

    "thick-lines": (d) => {
      d.base.around(4, limb([[0.14, 0.24, 0], [0.3, 0.33, 0], [0.45, 0.28, 0], [0.5, 0.1, 0]], 0.048, 0.048, 9, 14), ALLOY, { radius: 0 });
      d.base.around(4, ring(0.055, 0.016, 16), ORANGE, { radius: 0.3, at: [0, 0.33, 0], rot: [0, 0, PI / 2] });
    },
    "splash-head": (d) => {
      const x = d.muzzle;
      d.barrel.add(cyl(0.03, 0.03, 0.3, 12), ALLOY, { at: [x, 0, 0], rot: [PI / 2, 0, 0] });
      for (const z of [-0.14, 0, 0.14])
        d.barrel.add(cyl(0.045, 0.022, 0.09, 12), z ? ORANGE : ALLOY, { at: [x + 0.05, 0, z], rot: [AHEAD[0], -z * 2, AHEAD[2]] }).add(ball(0.024, 9), ACID, { at: [x + 0.1, 0, z * 1.15] });
      d.muzzle += 0.08;
    },
    "pure-acid": (d) => {
      d.base.add(turned([[0, 0], [0.1, 0], [0.11, 0.03], [0.11, 0.3], [0, 0.3]], 20), { color: 0xd6e01c, rough: 0.05, glow: 0.9 }, { at: [-0.46, 0.08, 0] });
      for (const y of [0.09, 0.38]) d.base.add(cyl(0.125, 0.125, 0.04, 20), y > 0.2 ? ORANGE : BRASS, { at: [-0.46, y, 0] });
      d.base.add(limb([[-0.46, 0.4, 0], [-0.44, 0.52, 0], [-0.3, 0.46, 0], [-0.22, 0.24, 0]], 0.022, 0.022, 7, 12), BRASS);
    },
    "slow-acid": (d) => { for (const s of SIDES) cell(d.base, s * 0.5, { ...ACID, glow: 1.2 }, 0.09); },

    "sky-radar": (d) => {
      d.head.add(cyl(0.02, 0.026, 0.3, 10), ALLOY, { at: [-0.22, 0.36, 0] });
      d.head.add(turned([[0, 0], [0.13, 0.03], [0.21, 0.1], [0.2, 0.11], [0.12, 0.05], [0, 0.025]], 22), ALLOY, { at: [-0.22, 0.5, 0], rot: [0, 0, -0.5] });
      d.head.add(ring(0.205, 0.013, 26), ORANGE, { at: [-0.17, 0.595, 0], rot: [0, 0, -0.5] }).add(ball(0.03, 10), ION, { at: [-0.16, 0.62, 0] });
    },
    "fast-pods": (d) => {
      // Feeds on both sides push the next salvo in.
      for (const s of SIDES) {
        d.head.add(box(0.26, 0.2, 0.09, 0.02), ALLOY, { at: [-0.06, 0.2, s * (d.bulk + 0.13)], rot: [0, 0, 0.3] });
        for (let i = 0; i < 3; i++) d.head.add(cyl(0.028, 0.028, 0.1, 10), i % 2 ? BRASS : ORANGE, { at: [-0.12 + i * 0.065, 0.3 + i * 0.02, s * (d.bulk + 0.13)], rot: [PI / 2, 0, 0] });
      }
    },
    "heavy-pods": (d) => {
      for (const s of SIDES) {
        d.barrel.add(cyl(0.06, 0.06, 0.26, 16), ALLOY, { at: [0.06, d.bulk * 0.9 + 0.05, s * d.bulk * 0.5], rot: AHEAD });
        d.barrel.add(ring(0.063, 0.014, 16), ORANGE, { at: [0.14, d.bulk * 0.9 + 0.05, s * d.bulk * 0.5], rot: [0, 0, PI / 2] });
        d.barrel.add(turned([[0.048, 0], [0.046, 0.05], [0, 0.13]], 14), TUNGSTEN, { at: [0.19, d.bulk * 0.9 + 0.05, s * d.bulk * 0.5], rot: AHEAD });
      }
    },
    "wide-pods": (d) => {
      for (const s of SIDES) {
        d.barrel.add(box(0.14, 0.2, 0.12, 0.018), ALLOY, { at: [0.04, 0, s * (d.bulk + 0.1)] }).add(box(0.03, 0.22, 0.14, 0.008), ORANGE, { at: [0.1, 0, s * (d.bulk + 0.1)] });
        for (const y of SIDES) d.barrel.add(ball(0.035, 11), { ...EMBER, glow: 1.6 }, { at: [0.12, y * 0.05, s * (d.bulk + 0.1)] });
      }
    },

    "stasis-port": port,
    "long-stasis": (d) => {
      // A clock face at the foot.
      d.base.add(cyl(0.17, 0.17, 0.05, 28), ALLOY, { at: [0.49, 0.26, 0], rot: AHEAD }).add(ring(0.17, 0.02, 30), ORANGE, { at: [0.51, 0.26, 0], rot: [0, 0, PI / 2] });
      for (let i = 0; i < 12; i += 1) d.base.add(box(0.012, 0.024, 0.012, 0.003), FROST, { at: [0.52, 0.26 + Math.cos(i * PI / 6) * 0.13, Math.sin(i * PI / 6) * 0.13], rot: [i * PI / 6, 0, 0] });
      d.base.add(box(0.012, 0.11, 0.016, 0.004), TUNGSTEN, { at: [0.525, 0.3, 0.02], rot: [0.4, 0, 0] }).add(box(0.012, 0.075, 0.018, 0.004), TUNGSTEN, { at: [0.525, 0.25, -0.03], rot: [1.9, 0, 0] });
    },
    "deep-stasis": (d) => {
      const y = d.barrelAt[1];
      d.head.add(gem(0.1), { color: 0x1c4fb8, rough: 0.05, glow: 0.5 }, { at: [0, y + d.bulk * 1.45 + 0.1, 0], scale: [0.8, 1.35, 0.8] });
      d.head.add(ring(0.12, 0.018, 24), ORANGE, { at: [0, y + d.bulk * 1.45 + 0.1, 0] });
      d.head.around(3, limb([[0.06, y - 0.1, 0], [d.bulk * 1.4, y, 0], [0.13, y + d.bulk * 1.45 + 0.08, 0]], 0.016, 0.016, 7, 14), ALLOY, { radius: 0 });
    },
    "weak-spot": (d) => {
      for (let i = 0; i < 3; i++) {
        const start = i * 2.094 + 0.5;
        d.base.around(1, cyl(0.02, 0.03, 0.26, 10), ALLOY, { radius: 0.5, at: [0, 0.18, 0], start });
        d.base.around(1, box(0.19, 0.09, 0.1, 0.02), ORANGE, { radius: 0.5, at: [0, 0.34, 0], start });
        d.base.around(1, cyl(0.032, 0.032, 0.03, 14), { color: 0xff5a4a, rough: 0.3, glow: 2.6 }, { radius: 0.6, at: [0, 0.34, 0], rot: AHEAD, start });
      }
    },
  },
};
