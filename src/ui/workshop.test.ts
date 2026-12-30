import { expect, test } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { SLOTS, partsFor } from "../content/parts";
import { towersOf } from "../content/builders";
import { type Run, buyPart, choose, leaveCamp, splice, stopOf, takeRelic } from "../run/run";
import { homeRun, onPaper, wayInto } from "../run/sample";
import { rewardSteps } from "./screens";
import { shopGuideOf } from "./guide";
import { placeBy } from "./tour";
import { type Bench, canSpend, openBench, opensShop, workshopHtml } from "./workshop";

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

test("the tour goes from field to field: genomes, tower, genome, values, purchase, parts, way on", () => {
  const run: Run = { ...map, hybrids: {}, owned: {}, parts: {}, genomes: { chitin: 1, spore: 0, synapse: 0 } };
  let bench: Bench = { ...openBench(run), guide: true, auto: true };
  const hint = (over: Partial<Bench> = {}, r = run) => shopGuideOf(r, { ...bench, ...over });
  const next = () => (bench = { ...bench, read: [...(bench.read ?? []), hint()!.id] });
  expect(hint()).toMatchObject({ at: "genomes", step: 1, next: true });
  next();
  expect(hint()).toMatchObject({ at: "racks", step: 2 });
  bench = { ...bench, looked: true };
  expect(hint()).toMatchObject({ at: "genes", step: 3 });
  expect(hint()!.text).toContain("Chitin");
  expect(hint({ pick: "spore" })).toMatchObject({ id: "shop-price", at: "genes" });
  bench = { ...bench, pick: "chitin" };
  expect(hint()).toMatchObject({ at: "values", step: 4, next: true });
  next();
  expect(hint()).toMatchObject({ at: "go", step: 5 });
  const grown = splice(run, bench.tower, "chitin");
  bench = { ...bench, pick: undefined, looked: undefined };
  const parts = hint({}, grown)!;
  expect(parts).toMatchObject({ at: "slots", step: 6, next: true });
  expect(hint({ read: [parts.id] }, grown)).toMatchObject({ at: "close", step: 7 });
  expect(hint({ read: [parts.id] }, { ...grown, genomes: run.genomes })!.text).toContain("1 genome left");
  // Whoever goes on alone after the purchase is left alone.
  expect(hint({ looked: true }, grown)).toBeUndefined();
  // With nothing to spend there is only one thing to say.
  expect(hint({ read: [] }, poor(run))).toMatchObject({ id: "shop-empty", next: true });
  expect(hint({ read: ["shop-empty"] }, poor(run))).toBeUndefined();
});

test("a text of the tour stands beside its field and never leaves the screen", () => {
  const text = { width: 300, height: 120 };
  const fields = {
    racks: { left: 16, top: 84, width: 172, height: 380 },
    genes: { left: 880, top: 84, width: 384, height: 160 },
    close: { left: 1160, top: 24, width: 92, height: 38 },
    go: { left: 890, top: 573, width: 362, height: 48 },
  };
  const view = { width: 1280, height: 720 };
  expect(Object.values(fields).map((f) => placeBy(f, text, view).side)).toEqual(["right", "left", "below", "left"]);
  // The towers at the foot of a mission stay in sight; phones held sideways have them at the side.
  expect(placeBy({ left: 200, top: 610, width: 80, height: 90 }, text, view).side).toBe("above");
  expect(placeBy({ left: 720, top: 330, width: 146, height: 44 }, text, { width: 874, height: 378 }).side).toBe("left");
  // Upright there is only room above and below.
  const upright = { width: 402, height: 740 };
  expect(placeBy({ left: 12, top: 78, width: 378, height: 64 }, text, upright).side).toBe("below");
  expect(placeBy({ left: 12, top: 380, width: 378, height: 90 }, text, upright).side).toBe("above");
  for (const f of Object.values(fields)) {
    const { left, top } = placeBy(f, text, view);
    expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
    expect(left + text.width).toBeLessThanOrEqual(view.width);
    expect(top + text.height).toBeLessThanOrEqual(view.height);
  }
});
