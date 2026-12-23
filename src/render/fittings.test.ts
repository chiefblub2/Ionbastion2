import { expect, test } from "vitest";
import { PARTS, PART_IDS } from "../content/parts";
import { TOWER_KINDS } from "../content/towers";
import { pieceOf } from "./models";

test("every part can be seen on its tower, at every level", () => {
  for (const id of PART_IDS)
    for (const kind of PARTS[id].tower ? [PARTS[id].tower] : TOWER_KINDS)
      for (const level of [1, 4]) {
        const shapes = Object.values(pieceOf(kind, level, { parts: [id] }, id));
        expect(shapes.length, `${id} on ${kind}`).toBeGreaterThan(0);
        for (const shape of shapes) expect(shape.attributes.position.array.every(Number.isFinite), `${id} on ${kind}`).toBe(true);
      }
}, 30_000);
