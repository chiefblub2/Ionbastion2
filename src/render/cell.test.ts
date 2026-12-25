import { Mesh, Vector3 } from "three";
import { expect, test } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { SLOTS, partsFor } from "../content/parts";
import { TOWER_KINDS } from "../content/towers";
import type { Genes } from "../sim/mutation";
import type { TowerKind } from "../sim/types";
import { FOOT, WIDE, createModel } from "./models";

/** How far the foot reaches from the middle, and the head to the side and back while it looks along +x. */
function reach(kind: TowerKind, level: number, genes: Genes) {
  const { root, base, head } = createModel(kind, level, genes);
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

test("towers side by side never grow into each other, whatever is on them", () => {
  expect(FOOT).toBeLessThan(0.5);
  for (const [n, kind] of TOWER_KINDS.entries()) {
    const full = SLOTS.map((s) => partsFor(kind, s)[0]);
    // Building models takes its time, so the towers share the genomes out among them.
    for (const genes of [{ parts: full }, { genome: GENOME_KINDS[n % 3], second: true, twin: GENOME_KINDS[(n + 1) % 3], parts: full }]) {
      const { foot, top } = reach(kind, 4, genes);
      expect(foot, `${kind} ${genes.parts} foot`).toBeLessThanOrEqual(FOOT + 1e-3);
      expect(top, `${kind} ${genes.parts} head`).toBeLessThanOrEqual(WIDE + 1e-3);
    }
  }
}, 30_000);

test("the drill stays on its cell at every level, wherever its pieces are", () => {
  const p = new Vector3();
  for (const level of [1, 2, 3, 4]) {
    const { root, gears } = createModel("drill", level);
    for (const t of [0, 0.4, 1.1]) {
      for (const g of gears!) g.move(g.piece, t, 1, 1);
      root.updateMatrixWorld(true);
      let most = 0;
      root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const at = o.geometry.attributes.position;
        for (let i = 0; i < at.count; i++) most = Math.max(most, Math.abs(p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).x), Math.abs(p.z));
      });
      expect(most, `level ${level}`).toBeLessThanOrEqual(0.5);
    }
  }
});
