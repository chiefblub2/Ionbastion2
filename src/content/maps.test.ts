import { HOMES, stagesOf } from "./races";
import { expect, test } from "vitest";
import { pathDistance } from "../sim/path";
import { depositSize } from "./economy";
import { parseMap } from "./maps";

test("reads the path from nest to core", () => {
  const map = parseMap("t", "T", "N=.\n.=C");
  expect(map.path).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }]);
});

test.each([
  ["a gap", "N.=C", /dead end/],
  ["a branch", "N==C\n.=..", /branch/],
  ["a loose cell", "N=C\n...\n=..", /not connected/],
  ["uneven rows", "N=C\n..", /row 1/],
  ["no core", "N==", /needs one nest/],
])("rejects %s", (_, sketch, message) => {
  expect(() => parseMap("t", "T", sketch)).toThrow(message);
});

test("every map has deposits of different worth", () => {
  for (const missions of HOMES.map((_, i) => stagesOf(i + 1)))
    for (const { map } of missions) expect(new Set(map.deposits.map((d) => depositSize(pathDistance(map, d)))).size, map.name).toBeGreaterThan(1);
});
