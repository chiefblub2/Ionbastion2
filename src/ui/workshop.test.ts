import { expect, test } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { SLOTS, partsFor } from "../content/parts";
import { towersOf } from "../content/builders";
import { type Run, buyPart, choose, leaveCamp, splice, stopOf, takeRelic } from "../run/run";
import { homeRun, onPaper, wayInto } from "../run/sample";
import { rewardSteps } from "./screens";
import { shopGuideOf } from "./guide";
import { canSpend, openBench, opensShop, workshopHtml } from "./workshop";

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

test("it starts at a tower without a genome when the player can pay for one, then at a part", () => {
  const [first, second] = towersOf(map);
  const one: Run = { ...map, hybrids: {}, genomes: { chitin: 1, spore: 0, synapse: 0 } };
  expect(openBench(one)).toMatchObject({ tower: first, place: "genome" });
  expect(openBench({ ...one, hybrids: { [first]: GENOME_KINDS[0] } })).toMatchObject({ tower: second, place: "genome" });
  const grown = { ...one, hybrids: Object.fromEntries(towersOf(map).map((t) => [t, GENOME_KINDS[0]])) };
  expect(openBench(grown)).toMatchObject({ tower: first, place: SLOTS[0] });
  expect(openBench({ ...buyPart(grown, first, partsFor(first, SLOTS[0])[0]), genomes: one.genomes }).tower).toBe(second);
  expect(openBench(poor(map))).toMatchObject({ tower: first, place: "genome" });
});

test("the three genomes are in sight whatever slot is open, and say what they do", () => {
  for (const place of ["genome", ...SLOTS] as const) {
    const html = workshopHtml(map, { tower: towersOf(map)[0], place, level: 1 }, () => "", "");
    for (const g of GENOME_KINDS) expect(html).toContain(`data-pick="${g}"`);
  }
});

test("the first visit leads from a tower over a genome to the purchase, then on", () => {
  const run: Run = { ...map, hybrids: {}, owned: {}, parts: {}, genomes: { chitin: 1, spore: 0, synapse: 0 } };
  const bench = { ...openBench(run), guide: true, auto: true };
  const hint = (over = {}, r = run) => shopGuideOf(r, { ...bench, ...over });
  expect(hint()).toMatchObject({ at: "racks", step: 1 });
  expect(hint({ looked: true })).toMatchObject({ at: "genes", step: 2 });
  expect(hint({ looked: true }).text).toContain("Chitin");
  expect(hint({ looked: true, pick: "spore" })).toMatchObject({ id: "shop-price", at: "genes" });
  expect(hint({ looked: true, pick: "chitin" })).toMatchObject({ at: "go", step: 3 });
  const grown = splice(run, bench.tower, "chitin");
  expect(hint({ looked: true }, grown)).toMatchObject({ id: "shop-done", at: "close" });
  expect(hint({ looked: true }, { ...grown, genomes: run.genomes })).toMatchObject({ id: "shop-more", at: "slots" });
  // Looking at what is fitted or cannot be paid for does not ask for another purchase.
  for (const pick of ["chitin", "spore"]) expect(hint({ looked: true, pick }, grown).id).toBe("shop-done");
  const part = partsFor(bench.tower, SLOTS[0])[0];
  expect(hint({ looked: true, pick: part }, buyPart(run, bench.tower, part)).id).toBe("shop-done");
  expect(hint({}, poor(run)).at).toBe("close");
  expect(workshopHtml(run, bench, () => "", "", hint())).toContain("lesson");
  expect(workshopHtml(run, bench, () => "", "")).not.toMatch(/lesson|hinted/);
});
