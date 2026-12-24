import { expect, test } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { SLOTS, partsFor } from "../content/parts";
import { towersOf } from "../content/builders";
import { type Run, buyPart, choose, leaveCamp, stopOf, takeRelic } from "../run/run";
import { homeRun, onPaper, wayInto } from "../run/sample";
import { rewardSteps } from "./screens";
import { canSpend, openBench, opensShop } from "./workshop";

const poor = (run: Run): Run => ({ ...run, genomes: { chitin: 0, spore: 0, synapse: 0 } });
const won = onPaper(homeRun(5), (r) => r.phase === "reward");
const map = takeRelic(won, won.offers[0]);

test("after a mission there is one page about it, then the relics; a boss also shows the next act", () => {
  expect(rewardSteps(won)).toEqual(["won", "relic"]);
  expect(rewardSteps(wayInto(2, 5))).toEqual(["won", "act", "relic"]);
});

test("the workshop opens on the way to a mission, and only when the player can pay for something", () => {
  expect(map.phase).toBe("map");
  expect(canSpend(map)).toBe(true);
  expect(opensShop(won, map)).toBe(true);
  expect(opensShop(won, poor(map))).toBe(false);
  // Buying something or coming back from the title is no reason to open it.
  expect(opensShop(map, map)).toBe(false);
  expect(opensShop(undefined, map)).toBe(false);
  expect(opensShop({ ...won, seed: won.seed + 1 }, map)).toBe(false);
});

test("it waits until after a camp", () => {
  const before = onPaper(homeRun(5), (r) => r.phase === "map" && stopOf(choose(r, 0))?.kind === "camp");
  const rich = { ...before, genomes: { chitin: 9, spore: 9, synapse: 9 } };
  expect(opensShop({ ...rich, phase: "reward" }, rich)).toBe(false);
  const camp = choose(rich, 0);
  expect(opensShop(camp, leaveCamp(camp))).toBe(true);
});

test("it starts at a tower and a place the player can pay for", () => {
  const [first, second] = towersOf(map);
  const one: Run = { ...map, hybrids: {}, genomes: { chitin: 1, spore: 0, synapse: 0 } };
  expect(openBench(one)).toMatchObject({ tower: first, place: SLOTS[0] });
  const paid = { ...buyPart(one, first, partsFor(first, SLOTS[0])[0]), hybrids: { [first]: GENOME_KINDS[0] }, genomes: one.genomes };
  expect(openBench(paid).tower).toBe(second);
  expect(openBench(poor(map)).tower).toBe(first);
});
