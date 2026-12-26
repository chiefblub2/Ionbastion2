import { Mesh, Vector3 } from "three";
import { expect, test } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { SLOTS, partsFor } from "../content/parts";
import { TOWER_KINDS } from "../content/towers";
import type { Genes } from "../sim/mutation";
import { modelClock } from "./model-clock";
import { FOOT, WIDE, createModel } from "./models";

const built = modelClock("cell");

/** How far the foot reaches from the middle, and the head to the side and back while it looks along +x. */
function reach({ root, base, head }: ReturnType<typeof createModel>) {
  root.updateMatrixWorld(true);
  const p = new Vector3();
  const most = (of: typeof root, value: (p: Vector3) => number) => {
    let most = 0;
    of.traverse((o) => {
      const at = "geometry" in o ? (o as never as { geometry: { attributes: { position: { count: number } } } }).geometry.attributes.position : undefined;
      for (let i = 0; i < (at?.count ?? 0); i++) most = Math.max(most, value(p.fromBufferAttribute(at as never, i).applyMatrix4(o.matrixWorld)));
    });
    return most;
  };
  return { foot: most(base, (v) => Math.hypot(v.x, v.z)), top: most(head, (v) => Math.max(Math.abs(v.z), -v.x)) };
}

test("a foot leaves room for its neighbour", () => void expect(FOOT).toBeLessThan(0.5));

// Building models takes its time, so the towers share the genomes out among them.
const towers = TOWER_KINDS.flatMap((kind, n) => {
  const parts = SLOTS.map((s) => partsFor(kind, s)[0]);
  const grown: Genes = { genome: GENOME_KINDS[n % 3], second: true, twin: GENOME_KINDS[(n + 1) % 3], parts };
  return [{ kind, level: 4, with: parts.join(" + "), genes: { parts } as Genes }, { kind, level: 4, with: `${parts.join(" + ")}, ${grown.genome} II and ${grown.twin}`, genes: grown }];
});
test.each(towers)("$kind at level $level with $with stays on its cell", ({ kind, level, genes }) => {
  const model = built(`${kind} ${level}`, () => createModel(kind, level, genes));
  const { foot, top } = reach(model);
  expect(foot, "foot").toBeLessThanOrEqual(FOOT + 1e-3);
  expect(top, "head").toBeLessThanOrEqual(WIDE + 1e-3);
});

test.each([1, 2, 3, 4].flatMap((level) => [0, 0.4, 1.1].map((seconds) => ({ level, seconds }))))("the drill at level $level stays on its cell after $seconds s of work", ({ level, seconds }) => {
  const p = new Vector3();
  const { root, gears } = built(`drill ${level}`, () => createModel("drill", level));
  for (const g of gears!) g.move(g.piece, seconds, 1, 1);
  root.updateMatrixWorld(true);
  let most = 0;
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const at = o.geometry.attributes.position;
    for (let i = 0; i < at.count; i++) most = Math.max(most, Math.abs(p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).x), Math.abs(p.z));
  });
  expect(most).toBeLessThanOrEqual(0.5);
});
