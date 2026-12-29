import { BufferAttribute, BufferGeometry } from "three";

/** Which numbers of an attribute corners share out when they become one: places, directions and wear. The third of `skin` says which surface it is. */
const MEAN: Record<string, number[]> = { position: [0, 1, 2], normal: [0, 1, 2], skin: [0, 1, 3] };

/** Which of six directions a normal points most. Two sides of a thin leg must not melt into one. */
function side(x: number, y: number, z: number) {
  const [a, b, c] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  const axis = a >= b && a >= c ? 0 : b >= c ? 1 : 2;
  return axis * 2 + Number([x, y, z][axis] > 0);
}

/** One pass: corners in the same cube of `cell` that look alike, move alike and face the same way become their mean. */
function weld(g: BufferGeometry, cell: number) {
  const { position: at, normal } = g.attributes;
  const index = g.index!.array;
  /** What must be the same for two corners to be one. */
  const marks = Object.entries(g.attributes).flatMap(([name, a]) => Array.from({ length: a.itemSize }, (_, k) => k).filter((k) => !MEAN[name]?.includes(k)).map((k) => ({ a, k })));
  const known = new Map<string, number>();
  const into = new Uint32Array(at.count);
  const first: number[] = [];
  const counts: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const n = [normal.getX(i), normal.getY(i), normal.getZ(i)] as const;
    const p = [at.getX(i), at.getY(i), at.getZ(i)];
    const key = [...p.map((v) => Math.floor(v / cell)), side(...n), ...marks.map(({ a, k }) => Math.round(a.getComponent(i, k) * 8))].join();
    let to = known.get(key);
    if (to === undefined) {
      known.set(key, (to = first.length));
      first.push(i);
      counts.push(0);
    }
    into[i] = to;
    counts[to]++;
  }
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [into[index[i]], into[index[i + 1]], into[index[i + 2]]];
    if (a !== b && b !== c && a !== c) kept.push(a, b, c);
  }
  return { first, counts, into, kept };
}

const made = new WeakMap<BufferGeometry, BufferGeometry>();
/** The same model with about `share` of its triangles, for the low quality: seen from the height of the camera it is the same. The model must have an index. */
export function coarse(g: BufferGeometry, share = 0.4): BufferGeometry {
  if (!g.index || g.index.count < 900) return g;
  const old = made.get(g);
  if (old) return old;
  g.computeBoundingSphere();
  const size = g.boundingSphere!.radius;
  const most = g.index.count * share;
  let cell = size * 0.015;
  let model = weld(g, cell);
  while (model.kept.length > most && cell < size * 0.12) model = weld(g, (cell *= 1.3));
  const out = new BufferGeometry();
  for (const name of Object.keys(g.attributes)) {
    const from = g.attributes[name];
    const n = from.itemSize;
    const values = new Float32Array(model.first.length * n);
    const mean = MEAN[name] ?? [];
    model.first.forEach((i, to) => {
      for (let k = 0; k < n; k++) if (!mean.includes(k)) values[to * n + k] = from.getComponent(i, k);
    });
    model.into.forEach((to, i) => {
      for (const k of mean) values[to * n + k] += from.getComponent(i, k) / model.counts[to];
    });
    out.setAttribute(name, new BufferAttribute(values, n));
  }
  const normal = out.attributes.normal as BufferAttribute;
  for (let i = 0; i < normal.count; i++) {
    const long = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) || 1;
    normal.setXYZ(i, normal.getX(i) / long, normal.getY(i) / long, normal.getZ(i) / long);
  }
  out.setIndex(model.kept);
  made.set(g, out);
  return out;
}
