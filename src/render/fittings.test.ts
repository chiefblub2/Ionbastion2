import { expect, test } from "vitest";
import { PARTS, PART_IDS } from "../content/parts";
import { TOWER_KINDS } from "../content/towers";
import { modelClock } from "./model-clock";
import { pieceOf } from "./models";

const built = modelClock("fittings");
const fitted = PART_IDS.flatMap((part) => (PARTS[part].tower ? [PARTS[part].tower] : TOWER_KINDS).flatMap((kind) => [1, 4].map((level) => ({ part, kind, level }))));

test.each(fitted)("$part can be seen on $kind at level $level", ({ part, kind, level }) => {
  const shapes = Object.values(built(`${part} on ${kind} ${level}`, () => pieceOf(kind, level, { parts: [part] }, part)));
  expect(shapes.length).toBeGreaterThan(0);
  for (const shape of shapes) expect(shape.attributes.position.array.every(Number.isFinite)).toBe(true);
});
