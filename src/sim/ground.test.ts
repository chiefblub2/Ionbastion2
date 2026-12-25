import { expect, test } from "vitest";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { BASE_MODS } from "../content/relics";
import { RACES } from "../content/races";
import { Game } from "./game";
import { boostsFor, groundOf } from "./ground";
import type { CellKind, Mission } from "./types";

const missions = Object.values(RACES).flatMap((r) => r.stages.map((s) => s.map));
const on = (cell: CellKind, over: Partial<Mission> = {}) => {
  const map = missions.find((m) => m.cells.includes(cell))!;
  const i = map.cells.indexOf(cell);
  const at = { x: i % map.width, y: Math.floor(i / map.width) };
  return (kind: (typeof TOWER_KINDS)[number]) => groundOf({ map, ...over }, { kind, ...at });
};

test("raised cells and vents help every tower, plain cells none", () => {
  for (const kind of TOWER_KINDS) {
    expect(on("raised")(kind)?.helps).toBe(true);
    expect(on("vent")(kind)?.helps).toBe(true);
    expect(on("build")(kind)).toBeUndefined();
  }
});

test("ruins and nerve cells help only towers that can kill", () => {
  for (const kind of TOWER_KINDS) for (const cell of ["ruin", "nerve"] as const) expect(on(cell)(kind)?.helps).toBe(!!TOWERS[kind].type);
  expect(on("ruin", { hybrids: { cryo: "spore" } })("cryo")?.helps).toBe(true);
  expect(on("ruin", { hybrids: { cryo: "chitin" } })("cryo")?.helps).toBe(false);
  // A tower that ignores all resistances already gains nothing.
  expect(on("nerve", { hybrids: { railgun: "chitin" } })("railgun")?.helps).toBe(true);
  expect(on("nerve", { hybrids: { railgun: "chitin" }, mods: { ...BASE_MODS, kindred: true } })("railgun")?.helps).toBe(false);
});

test("ice does nothing for a tower that slows more by itself, until the bonus is doubled", () => {
  expect(on("ice")("railgun")?.helps).toBe(true);
  expect(on("ice")("cryo")?.helps).toBe(false);
  expect(on("ice", { mods: { ...BASE_MODS, ground: 2 } })("cryo")?.helps).toBe(true);
});

test("a cell with a tower on it is no longer offered", () => {
  const map = RACES.colony.stages[0].map;
  const game = new Game({ id: "t", name: "t", map, waves: RACES.colony.stages[0].waves, ore: 9999, core: 20 } as Mission);
  const cells = () => boostsFor(game, "railgun").flatMap((b) => b.at);
  const before = cells();
  expect(before.length).toBe(map.cells.filter((c) => c === "raised").length);
  expect(game.command({ type: "build", tower: "railgun", ...before[0] }).ok).toBe(true);
  expect(cells()).toHaveLength(before.length - 1);
  expect(cells()).not.toContainEqual(before[0]);
});
