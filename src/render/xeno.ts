import { BufferAttribute, type BufferGeometry, Color, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GENOMES } from "../content/genomes";
import { MUTATION_KINDS } from "../content/mutations";
import type { Genome, MutationKind, Swarm, TowerKind } from "../sim/types";
import { BONE, FLESH } from "./palette";
import type { Design } from "./models";
import { type Finish, Parts, ball, gem, limb, ring, slab, turned } from "./surface";

type Spot = [number, number, number];

/** Lets a genome take over a tower: roots around its foot, organs on its back, and something that holds the barrel. All of it stays close to the foot: what reaches further makes the whole foot smaller (`keepToCell`). More of it with every level. `guest`: a second genome, which finds the roots of the first. */
export function grow({ base, head, barrel, headY, barrelAt, muzzle, docks }: Design, kind: TowerKind, genome: Genome, level: number, guest = false) {
  const glow: Finish = { color: new Color(GENOMES[genome].color).getHex(), rough: 0.2, glow: genome === "spore" ? 0.5 : 1.2 };
  const skin: Finish = { ...FLESH, color: 0x52265a };
  const horn: Finish = { ...BONE, color: 0xd9c19c };
  const tall = kind === "arc" || kind === "cryo" || !!docks;
  const at = (a: number, r: number, y: number): Spot => [Math.cos(a) * r, y, Math.sin(a) * r];
  // Roots reach over the ground and grip the foot.
  if (!guest) for (let i = 0; i < 6 + level; i++) {
    const a = (i / (6 + level)) * 6.283 + 0.3;
    base.add(limb([at(a + 0.35, 0.56, -0.03), at(a + 0.15, 0.5, 0.06), at(a, 0.43, 0.15), at(a - 0.3, 0.3, 0.22 + (i % 3) * 0.06)], 0.045, 0.022, 6, 9), skin);
  }
  if (genome === "chitin") {
    // Overlapping scales close around the foot, great horns stand over them.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      base.add(
        slab([[-0.05, -0.04], [0.07, 0], [0.05, 0.2 + level * 0.03], [-0.06, 0.33 + level * 0.04]], 0.27, 0.025),
        i % 3 ? { color: 0x4b3129, rough: 0.28, skin: "chitin" } : horn,
        { at: at(a, 0.44, 0.03), rot: [0, -a, 0.3] }
      );
    }
    const horns = 2 + level;
    for (let i = 0; i < horns; i++) {
      const a = (i / horns) * 6.283 + 0.5;
      const h = 0.5 + level * 0.1 + (tall ? 0.25 : 0);
      base.add(limb([at(a, 0.44, 0.05), at(a, 0.52, h * 0.45), at(a, 0.48, h * 0.8), at(a, 0.36, h)], 0.065, 0.006, 7, 10), horn);
    }
    if (tall) base.around(6, ball(0.05, 9), glow, { radius: 0.43, at: [0, 0.3, 0], start: 0.2 });
    else for (const side of [-1, 1]) {
      // Jaws hold the barrel.
      const wide = kind === "mortar" || kind === "flak" ? 0.34 : 0.17;
      barrel.add(
        limb(
          [[muzzle * 0.25, -0.05, side * wide * 0.8], [muzzle * 0.7, 0, side * (wide + 0.13)], [muzzle + 0.08, 0, side * (wide + 0.06)], [muzzle + 0.24, 0, side * wide * 0.45]],
          0.062,
          0.008,
          7,
          12
        ),
        horn
      );
      for (let k = 0; k < 3; k++) barrel.add(limb([[muzzle * 0.72 + k * 0.11, 0, side * (wide + 0.11 - k * 0.02)], [muzzle * 0.76 + k * 0.12, 0, side * (wide + 0.0)]], 0.026, 0.003, 5, 3), horn);
      head.add(limb([[-0.2, 0.2, side * 0.12], [-0.42, 0.42, side * 0.2], [-0.34, 0.72 + level * 0.04, side * 0.24]], 0.065, 0.006, 7, 9), horn);
    }
  } else if (genome === "spore") {
    // Sacs sit around the foot, low enough to leave the weapon free; caps on stalks stand between them.
    for (let i = 0; i < 6 + level * 2; i++) {
      const a = i * 2.4;
      const r = 0.05 + ((i * 5) % 4) * 0.011 + level * 0.004;
      base.add(ball(r, 10), i % 2 ? skin : glow, { at: at(a, 0.45 + (i % 2) * 0.05, r * 0.8), scale: [1, 1.15, 1] });
    }
    for (let i = 0; i < 2 + level; i++) {
      const a = (i / (2 + level)) * 6.283 + 0.9;
      const h = 0.34 + (i % 2) * 0.16 + level * 0.05 + (tall ? 0.15 : 0);
      base.add(limb([at(a, 0.4, 0.05), at(a, 0.46, h * 0.6), at(a, 0.46, h)], 0.03, 0.022, 6, 8), skin);
      base.add(turned([[0, 0.09], [0.06, 0.06], [0.1, -0.02], [0.08, -0.03], [0, 0.01]], 14), { ...skin, color: 0x7a3f86 }, { at: at(a, 0.46, h) });
      base.add(ring(0.077, 0.014, 16), glow, { at: at(a, 0.46, h - 0.02) });
    }
    if (!tall) {
      for (let i = 0; i < 3 + level; i++) head.add(ball(0.095 - (i % 3) * 0.018, 12), i % 3 === 2 ? skin : glow, { at: [-0.28 - (i % 2) * 0.07, 0.2 + Math.floor(i / 2) * 0.1, ((i % 3) - 1) * 0.14] });
      for (let k = 0; k < 3; k++) barrel.add(ball(0.055 - k * 0.009, 9), glow, { at: [muzzle * (0.35 + k * 0.2), 0.1 - k * 0.012, (k % 2 ? 1 : -1) * 0.06] });
    }
  } else {
    // Nerves rise high over the tower and bend inwards, each with a spark at its end.
    const count = 3 + level;
    const h = 0.72 + level * 0.07 + (tall ? headY * 0.45 : 0);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283 + 0.5;
      const up = h * (i % 2 ? 0.84 : 1);
      base.add(limb([at(a, 0.42, 0.03), at(a + 0.1, 0.5, up * 0.4), at(a + 0.3, 0.48, up * 0.8), at(a + 0.55, 0.38, up)], 0.038, 0.014, 6, 12), skin);
      base.add(ball(0.052, 11), glow, { at: at(a + 0.55, 0.38, up) });
      base.add(limb([at(a, 0.43, 0.06), at(a + 0.08, 0.53, up * 0.4), at(a + 0.3, 0.51, up * 0.78)], 0.012, 0.012, 4, 9), glow);
    }
    if (!tall) {
      // A folded brain sits behind the breech and holds the barrel by a coiled nerve.
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) head.add(ball(0.115 - i * 0.012, 11), { ...skin, color: 0x9a5aa8 }, { at: [-0.24 - i * 0.09, 0.32 - i * 0.03, side * 0.065], scale: [0.8, 1, 0.9] });
      head.add(limb([[-0.12, 0.42, 0], [-0.26, 0.45, 0], [-0.46, 0.34, 0]], 0.022, 0.012, 5, 8), glow);
      const wide = kind === "mortar" ? 0.24 : kind === "flak" ? 0.1 : 0.12;
      barrel.add(limb(Array.from({ length: 13 }, (_, i): Spot => [muzzle * (0.12 + i * 0.062), Math.cos(i * 1.1) * wide, Math.sin(i * 1.1) * wide]), 0.022, 0.012, 5, 48), glow);
    } else for (let i = 0; i < 3; i++) base.add(limb([at(i * 2.1, 0.4, 0.1), at(i * 2.1 + 1.2, 0.3, barrelAt[1] + headY * 0.4), at(i * 2.1 + 2.4, 0.22, headY * 0.8)], 0.024, 0.01, 5, 14), glow);
  }
}

/** What a mutation adds at one spot of an alien's back; `s` is its size. */
const MARKS: Record<MutationKind, (p: Parts, at: [number, number, number], s: number, i: number) => void> = {
  plating: (p, [x, y, z], s) => {
    // Two domed scales, one shoved under the other.
    for (const [k, w] of [[0, 1], [1, 0.8]])
      p.add(
        ball(0.2, 6),
        { color: 0x9aa7b4, metal: 0.8, rough: 0.3, skin: "chitin" as const },
        { at: [x - k * 0.13 * s, y - k * 0.02 * s, z], scale: [s * 0.95 * w, s * 0.42, s * 1.05 * w], rot: [(z * 1.1) / s, 0, 0.22] }
      );
  },
  heatscale: (p, [x, y, z], s) => p.add(turned([[0.17, -0.05], [0.12, 0.1], [0, 0.42]], 5), { color: 0xff5a1c, rough: 0.5, glow: 0.75 }, { at: [x, y, z], scale: s, rot: [z * 1.2 / s, 0, 0.7] }),
  insulation: (p, [x, y, z], s, i) => p.add(ball(0.2 + (i % 2) * 0.05, 8), { color: 0xe6d089, rough: 0.95 }, { at: [x, y, z], scale: [s, s * 0.6, s] }),
  mucus: (p, [x, y, z], s, i) => p.add(ball(0.15 + (i % 3) * 0.04, 8), { color: 0xa6d83a, rough: 0.04, glow: 0.3 }, { at: [x, y - 0.03 * s, z * 1.15], scale: [s * 1.1, s * 0.8, s] }),
  frenzy: (p, [x, y, z], s) =>
    p.add(limb([[0, -0.05, 0], [-0.2, 0.28, 0], [-0.62, 0.42, 0]], 0.06, 0.006, 5, 6), { color: 0xff2a3c, rough: 0.35, glow: 1.1 }, { at: [x, y, z], scale: s, rot: [z * 1.3 / s, 0, 0] }),
  carapace: (p, [x, y, z], s) => {
    for (const [k, size] of [[0, 1], [1, 0.72], [2, 0.46]])
      p.add(ball(0.19 * size, 9), { color: k % 2 ? 0x6d5a4a : 0xb59a78, metal: 0.1, rough: 0.6 }, { at: [x - k * 0.07 * s, y + k * 0.05 * s, z], scale: [s * 0.9, s * 0.4, s] });
  },
  overbrood: (p, [x, y, z], s, i) => {
    for (let k = 0; k < 4; k++)
      p.add(ball(0.075 + ((i + k) % 3) * 0.02, 7), { color: 0xffb14a, rough: 0.25, glow: 0.7 }, { at: [x + Math.cos(k * 1.7) * 0.1 * s, y + 0.03 * s, z + Math.sin(k * 1.7) * 0.1 * s], scale: s });
  },
  // Frost that grows out of the hide, and swollen veins under pressure.
  coldblood: (p, [x, y, z], s, i) => {
    for (let k = 0; k < 3; k++)
      p.add(
        gem(0.1 - k * 0.02),
        { color: 0x86bfe0, metal: 0.1, rough: 0.12, glow: 0.18 },
        { at: [x + (k - 1) * 0.1 * s, y + 0.06 * s, z + ((i + k) % 2 ? 0.05 : -0.05) * s], scale: [s * 0.7, s * (2.1 - k * 0.4), s * 0.7], rot: [z / s, 0, (k - 1) * -0.4] }
      );
  },
  bloodlust: (p, [x, y, z], s) => {
    p.add(limb([[0.24, -0.02, 0.04], [0.1, 0.07, -0.05], [-0.08, 0.07, 0.06], [-0.26, -0.02, -0.03]], 0.034, 0.016, 6, 9), { color: 0xa81420, rough: 0.12, glow: 0.3 }, { at: [x, y, z], scale: s });
    p.add(limb([[0, 0.02, 0], [0.08, 0.05, 0.12], [0, -0.02, 0.24]], 0.022, 0.008, 5, 5), { color: 0x6a0a12, rough: 0.2 }, { at: [x, y, z], scale: s });
  },
  regrowth: (p, [x, y, z], s) => {
    p.add(limb([[0, -0.05, 0], [0.05, 0.16, 0], [-0.04, 0.32, 0]], 0.045, 0.02, 5, 5), FLESH, { at: [x, y, z], scale: s });
    p.add(ball(0.09, 7), { color: 0xffc2e4, rough: 0.3, glow: 0.9 }, { at: [x - 0.04 * s, y + 0.34 * s, z], scale: s });
  },
};

/** What a mutation does to the hide: its colour, and how metallic and rough it turns. */
const HIDES: Record<MutationKind, { color: number; metal: number; rough: number }> = {
  plating: { color: 0x8796a6, metal: 0.75, rough: 0.34 },
  heatscale: { color: 0xa8300c, metal: 0, rough: 0.55 },
  insulation: { color: 0xd6bf7c, metal: 0, rough: 0.95 },
  mucus: { color: 0x5f7f1c, metal: 0, rough: 0.08 },
  frenzy: { color: 0xa00f24, metal: 0, rough: 0.35 },
  regrowth: { color: 0xb8648f, metal: 0, rough: 0.4 },
  carapace: { color: 0x7d6246, metal: 0.05, rough: 0.7 },
  overbrood: { color: 0xb0701c, metal: 0, rough: 0.3 },
  coldblood: { color: 0x6f9fb8, metal: 0.05, rough: 0.2 },
  bloodlust: { color: 0x6e0f16, metal: 0, rough: 0.18 },
};

/** Dyes the hide in bands, one per mutation in turn; every level covers more of it. Light and bone keep their colour. */
function dye(body: BufferGeometry, kinds: MutationKind[], swarm: Swarm, size: number) {
  const { position, color, surf } = body.attributes;
  const [c, to] = [new Color(), new Color()];
  for (let i = 0; i < position.count; i++) {
    c.fromBufferAttribute(color as BufferAttribute, i);
    if (surf.getZ(i) > 0 || c.g > 0.35) continue;
    const place = position.getX(i) / size + Math.sin((position.getZ(i) / size) * 5) * 0.12;
    const kind = kinds[((Math.floor(place * 3.2) % kinds.length) + kinds.length) % kinds.length];
    const hide = HIDES[kind];
    const deep = Math.min(0.9, 0.45 + swarm[kind]! * 0.17);
    c.lerp(to.set(hide.color), deep);
    color.setXYZ(i, c.r, c.g, c.b);
    surf.setXY(i, surf.getX(i) + (hide.metal - surf.getX(i)) * deep, surf.getY(i) + (hide.rough - surf.getY(i)) * deep);
  }
}

/** Grows the swarm's mutations onto the back of a body: more of them with every level. */
export function mutate(body: BufferGeometry, size: number, swarm: Swarm) {
  const kinds = MUTATION_KINDS.filter((k) => swarm[k]);
  if (!kinds.length) return body;
  dye(body, kinds, swarm, size);
  body.computeBoundingBox();
  const { min, max } = body.boundingBox!;
  const pos = body.attributes.position;
  const v = new Vector3();
  /** Height of the back at a point: the highest vertex close by. */
  const top = (x: number, z: number) => {
    let y = min.y;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (Math.abs(v.x - x) < size * 0.16 && Math.abs(v.z - z) < size * 0.16) y = Math.max(y, v.y);
    }
    return y;
  };
  const p = new Parts();
  const small = size < 0.2;
  let n = 0;
  for (const kind of kinds) {
    const count = small ? 1 + swarm[kind]! : 2 + swarm[kind]! * 2;
    for (let i = 0; i < count; i++) {
      // Spots spread evenly along the back; kinds shift against each other.
      const t = (n * 0.618 + 0.21) % 1;
      const x = min.x + (max.x - min.x) * (0.2 + 0.48 * t);
      const z = (((n * 0.755) % 1) - 0.5) * size * 0.95;
      MARKS[kind](p, [x, top(x, z) - size * 0.05, z], size * (1.12 + swarm[kind]! * 0.13), i);
      n++;
    }
  }
  const extra = p.build();
  for (const g of [body, extra]) if (!g.attributes.limb) g.setAttribute("limb", new BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  return mergeGeometries([body, extra])!;
}
