import { BufferAttribute, type BufferGeometry, Color, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GENOMES } from "../content/genomes";
import { MUTATION_KINDS } from "../content/mutations";
import type { Genome, MutationKind, Swarm, TowerKind } from "../sim/types";
import { BONE, FLESH } from "./palette";
import { type Finish, Parts, ball, limb, slab, turned } from "./surface";

/** Living tissue that a genome grows around a tower: `base` stands still, `head` turns along, always behind the barrel. */
export function growth(kind: TowerKind, genome: Genome, headY: number) {
  const light = new Color(GENOMES[genome].color).getHex();
  const glow: Finish = { color: light, rough: 0.25, glow: 1.5 };
  const skin: Finish = { ...FLESH, color: 0x4a2350 };
  const base = new Parts();
  // Roots grip the foundation.
  for (let i = 0; i < 7; i++) {
    const a = i * 0.898 + 0.3;
    const h = 0.2 + (i % 3) * 0.07;
    const at = (r: number, y: number, turn: number): [number, number, number] => [Math.cos(a + turn) * r, y, Math.sin(a + turn) * r];
    base.add(limb([at(0.53, 0.0, 0.25), at(0.46, 0.12, 0.1), at(0.34, 0.2, -0.1), at(0.25, h + 0.12, -0.35)], 0.042, 0.014, 6, 9), skin);
    if (genome === "chitin") base.add(slab([[-0.06, 0], [0.07, 0], [0.03, 0.12], [-0.07, 0.2]], 0.09, 0.012), i % 2 ? BONE : glow, { at: at(0.4, 0.13, 0), rot: [0, -a, -0.35] });
    else if (genome === "spore") base.add(ball(0.05 + (i % 3) * 0.018, 10), glow, { at: at(0.4, 0.17, 0.05) });
    else {
      base.add(limb([at(0.42, 0.12, 0), at(0.47, 0.28, 0.08), at(0.42, 0.42 + (i % 2) * 0.1, 0.02)], 0.018, 0.007, 5, 8), skin);
      base.add(ball(0.03, 8), glow, { at: at(0.42, 0.43 + (i % 2) * 0.1, 0.02) });
    }
  }
  const head = new Parts();
  // The coil and the crystal have nothing to hold on to up there.
  if (kind === "arc" || kind === "cryo") return { base: base.build() };
  for (const [i, z] of [-0.15, 0, 0.15].entries()) {
    const x = -0.24 - (i === 1 ? 0.07 : 0);
    if (genome === "chitin") head.add(limb([[x, 0.05, z], [x - 0.12, 0.24, z * 1.5], [x - 0.04, 0.46, z * 1.9]], 0.05, 0.006, 6, 8), i === 1 ? glow : BONE);
    else if (genome === "spore") head.add(ball(0.085 - Math.abs(z) * 0.15, 12), glow, { at: [x, 0.24 + (i === 1 ? 0.07 : 0), z] }).add(ball(0.09, 10), skin, { at: [x, 0.13, z] });
    else head.add(limb([[x, 0.08, z], [x - 0.14, 0.3, z * 1.4], [x - 0.05, 0.52, z * 2]], 0.028, 0.009, 6, 8), skin).add(ball(0.038, 10), glow, { at: [x - 0.05, 0.53, z * 2] });
  }
  return { base: base.build(), head: headY ? head.build() : undefined };
}

/** What a mutation adds at one spot of an alien's back; `s` is its size. */
const MARKS: Record<MutationKind, (p: Parts, at: [number, number, number], s: number, i: number) => void> = {
  plating: (p, [x, y, z], s) => p.add(slab([[-0.34, -0.05], [0.3, -0.03], [0.22, 0.09], [-0.3, 0.16]], 0.5, 0.02), { color: 0x9aa7b4, metal: 0.8, rough: 0.35, skin: "chitin" as const }, { at: [x, y, z], scale: s, rot: [z * 1.4 / s, 0, 0.1] }),
  heatscale: (p, [x, y, z], s) => p.add(turned([[0.17, -0.05], [0.12, 0.1], [0, 0.42]], 5), { color: 0xff5a1c, rough: 0.5, glow: 0.75 }, { at: [x, y, z], scale: s, rot: [z * 1.2 / s, 0, 0.7] }),
  insulation: (p, [x, y, z], s, i) => p.add(ball(0.2 + (i % 2) * 0.05, 8), { color: 0xe6d089, rough: 0.95 }, { at: [x, y, z], scale: [s, s * 0.6, s] }),
  mucus: (p, [x, y, z], s, i) => p.add(ball(0.15 + (i % 3) * 0.04, 8), { color: 0x7ee06a, rough: 0.04, glow: 0.3 }, { at: [x, y - 0.03 * s, z * 1.15], scale: [s * 1.1, s * 0.8, s] }),
  frenzy: (p, [x, y, z], s) => p.add(limb([[0, -0.05, 0], [-0.2, 0.28, 0], [-0.62, 0.42, 0]], 0.06, 0.006, 5, 6), { color: 0xff2a3c, rough: 0.35, glow: 1.1 }, { at: [x, y, z], scale: s, rot: [z * 1.3 / s, 0, 0] }),
  carapace: (p, [x, y, z], s) => {
    for (const [k, size] of [[0, 1], [1, 0.72], [2, 0.46]]) p.add(ball(0.19 * size, 9), { color: k % 2 ? 0x6d5a4a : 0xb59a78, metal: 0.1, rough: 0.6 }, { at: [x - k * 0.07 * s, y + k * 0.05 * s, z], scale: [s * 0.9, s * 0.4, s] });
  },
  overbrood: (p, [x, y, z], s, i) => {
    for (let k = 0; k < 4; k++) p.add(ball(0.075 + ((i + k) % 3) * 0.02, 7), { color: 0xffb14a, rough: 0.25, glow: 0.7 }, { at: [x + Math.cos(k * 1.7) * 0.1 * s, y + 0.03 * s, z + Math.sin(k * 1.7) * 0.1 * s], scale: s });
  },
  regrowth: (p, [x, y, z], s) => {
    p.add(limb([[0, -0.05, 0], [0.05, 0.16, 0], [-0.04, 0.32, 0]], 0.045, 0.02, 5, 5), FLESH, { at: [x, y, z], scale: s });
    p.add(ball(0.09, 7), { color: 0xffc2e4, rough: 0.3, glow: 0.9 }, { at: [x - 0.04 * s, y + 0.34 * s, z], scale: s });
  },
};

/** Grows the swarm's mutations onto the back of a body: more of them with every level. */
export function mutate(body: BufferGeometry, size: number, swarm: Swarm) {
  const kinds = MUTATION_KINDS.filter((k) => swarm[k]);
  if (!kinds.length) return body;
  body.computeBoundingBox();
  const { min, max } = body.boundingBox!;
  const pos = body.attributes.position;
  const v = new Vector3();
  /** Height of the back at a point: the highest vertex close by. */
  const top = (x: number, z: number) => {
    let y = min.y;
    for (let i = 0; i < pos.count; i += 2) {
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
      MARKS[kind](p, [x, top(x, z) - size * 0.05, z], size, i);
      n++;
    }
  }
  const extra = p.build();
  for (const g of [body, extra]) if (!g.attributes.limb) g.setAttribute("limb", new BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  return mergeGeometries([body, extra])!;
}
