import { Vector3 } from "three";
import { fbm, hash01 } from "./noise";
import { type Finish, Parts, gem } from "./surface";

/** A boulder: a fine ball cut by random planes into hard faces, with ledges where its layers wear unevenly. */
export function lump(seed: number, detail = 5) {
  const g = gem(1, detail);
  const p = g.attributes.position;
  const v = new Vector3();
  const cuts = Array.from({ length: 13 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 13;
    const a = i * 2.4 + hash01(seed, i, 60) * 1.6;
    const r = Math.sqrt(1 - y * y);
    return { n: new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), d: 0.58 + hash01(seed, i, 61) * 0.34 };
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1.12;
    for (const { n, d } of cuts) {
      const c = v.dot(n);
      if (c > 0.05) r = Math.min(r, d / c);
    }
    const ledge = (v.y * r * 3.2 + fbm(v.x * 2 + seed, v.z * 2, seed, 2) * 1.4) % 1;
    r *= 0.95 + 0.05 * Math.min(1, Math.abs(ledge) * 4) + 0.07 * (fbm(v.x * 5 + seed * 7 + v.y * 4, v.z * 5 + v.y * 5.3 + seed, seed, 3) - 0.5);
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  g.computeVertexNormals();
  return g;
}

/** A leaning tooth of rock in broken layers, for the edge of the land. */
export function crag(seed: number, color: number) {
  const p = new Parts();
  const finish: Finish = { color, rough: 0.9, skin: "rock", grain: 0.5 };
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4 + seed;
    const r = i ? 0.42 : 0;
    const h = i ? 0.55 + hash01(i, seed, 80) * 0.6 : 1.7;
    p.add(lump(seed + i * 7, i ? 2 : 3), finish, { at: [Math.cos(a) * r, h * 0.42, Math.sin(a) * r], scale: [0.42 - i * 0.03, h * 0.62, 0.36], rot: [(hash01(i, seed, 81) - 0.5) * 0.4, a, 0.18] });
  }
  return p.build();
}
