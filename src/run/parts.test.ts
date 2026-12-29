import { stagesOf } from "../content/races";
import { expect, test } from "vitest";
import { RUN } from "../content/act";
import { GENOME_KINDS } from "../content/genomes";
import { PARTS, PART_IDS, SLOTS, partsFor } from "../content/parts";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { shopRows } from "../ui/facts";
import { canSpend, tryOn, workshopHtml } from "../ui/workshop";
import { towerStats } from "../sim/stats";
import { spawn } from "../sim/aliens";
import { damage } from "../sim/combat";
import { Game } from "../sim/game";
import type { Mission, PartId } from "../sim/types";
import { newJournal, replay } from "./journal";
import { type Run, buyPart, canSplice, fitPart, inWorkshop, missionOf, owns, partPrice } from "./run";
import { onPaper, homeRun } from "./sample";
import { parseRun } from "./storage";

const rich = (over: Partial<Run> = {}): Run => ({ ...homeRun(7), genomes: { chitin: 2, spore: 5, synapse: 3 }, ...over });
const total = (run: Run) => GENOME_KINDS.reduce((sum, g) => sum + run.genomes[g], 0);

test("every tower has a choice in every slot", () => {
  for (const tower of TOWER_KINDS) for (const slot of SLOTS) expect(partsFor(tower, slot).length).toBeGreaterThan(1);
});

test("a part changes something, and only for its tower", () => {
  for (const id of PART_IDS) {
    const { tower } = PARTS[id];
    for (const kind of TOWER_KINDS) {
      const level = 3;
      const plain = towerStats({}, { kind, level });
      const parts = { [tower ?? "railgun"]: [id] };
      const changed = JSON.stringify(shopRows(towerStats({ parts }, { kind, level }), 100)) !== JSON.stringify(shopRows(plain, 100));
      if (kind !== (tower ?? "railgun")) expect(changed, `${id} on ${kind}`).toBe(false);
    }
    expect(Object.keys(PARTS[id].fit).length).toBeGreaterThan(0);
  }
});

test("a part costs genomes of the type there is most of, every further one of a tower more; what was bought is switched for free", () => {
  const run = rich();
  const long = buyPart(run, "railgun", "long-rail");
  expect(long.genomes).toEqual({ ...run.genomes, spore: run.genomes.spore - RUN.parts[0] });
  expect(partPrice(long, "railgun")).toBeGreaterThan(partPrice(run, "railgun"));
  expect(partPrice(long, "mortar")).toBe(partPrice(run, "mortar"));
  expect(buyPart(long, "railgun", "long-rail")).toBe(long);
  expect(buyPart(long, "mortar", "slugs")).toBe(long);
  const twin = buyPart(long, "railgun", "twin-rail");
  expect(total(long) - total(twin)).toBe(partPrice(long, "railgun"));
  expect(twin.parts?.railgun).toEqual(["twin-rail"]);
  expect(owns(twin, "railgun", "long-rail")).toBe(true);
  const back = fitPart(twin, "railgun", "long-rail");
  expect(back.parts?.railgun).toEqual(["long-rail"]);
  expect(total(back)).toBe(total(twin));
  expect(fitPart(back, "railgun", "long-rail").parts?.railgun ?? []).toEqual([]);
  expect(fitPart(back, "railgun", "darts")).toBe(back);
  const poor = rich({ genomes: { chitin: 0, spore: 0, synapse: 0 } });
  expect(buyPart(poor, "railgun", "long-rail")).toBe(poor);
  expect(canSpend(poor)).toBe(false);
  expect(canSpend(run)).toBe(true);
});

test("the workshop is open on the map and in camps, never during a mission", () => {
  const run = rich();
  expect(inWorkshop(run)).toBe(true);
  expect(canSplice(run, "railgun", "spore")).toBe(true);
  const mission: Run = { ...run, phase: "mission" };
  expect(inWorkshop(mission)).toBe(false);
  expect(buyPart(mission, "railgun", "long-rail")).toBe(mission);
  expect(canSplice(mission, "railgun", "spore")).toBe(false);
});

test("fitted parts reach the mission and survive a reload", () => {
  const run = buyPart(buyPart(rich(), "railgun", "darts"), "railgun", "mount");
  expect(parseRun(JSON.stringify(run))).toEqual(JSON.parse(JSON.stringify(run)));
  expect(parseRun(JSON.stringify({ ...run, parts: { railgun: ["nope"] } }))).toBeUndefined();
  expect(missionOf(onPaper({ ...run, genomes: { chitin: 0, spore: 0, synapse: 0 } }, (r) => r.phase === "mission")).parts?.railgun).toEqual(run.parts?.railgun);
  expect("parts" in missionOf(onPaper(rich({ genomes: { chitin: 0, spore: 0, synapse: 0 } }), (r) => r.phase === "mission"))).toBe(false);
});

test("Piercing Rounds ignore a share of the armor", () => {
  const lost = (parts?: Mission["parts"]) => {
    const game = new Game({ ...stagesOf(1)[0], ...(parts && { parts }) });
    game.state.towers.push({ id: 900, kind: "railgun", x: 0, y: 0, level: 1, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 });
    const alien = spawn(game, "bulwark", 5);
    damage(game, alien, { amount: 20, type: "kinetic", source: 900 });
    return alien.maxHp - alien.hp;
  };
  expect(lost({ railgun: ["darts"] })).toBeGreaterThan(lost());
});

test("a mission with parts replays to the same state", () => {
  const mission: Mission = { ...stagesOf(1)[0], parts: { railgun: ["twin-rail", "darts", "frame"], mortar: ["heavy-shells"] } };
  const game = new Game(mission);
  const journal = newJournal(mission);
  const { map } = mission;
  const at = map.cells.findIndex((c, i) => c === "build" && i > map.width * 4);
  for (const command of [{ type: "build", tower: "railgun", x: at % map.width, y: Math.floor(at / map.width) }, { type: "wave" }] as const) {
    expect(game.command(command).ok).toBe(true);
    journal.entries.push([game.state.tick, command]);
  }
  for (let i = 0; i < 600; i++) game.tick();
  Object.assign(journal, { tick: game.state.tick, hash: game.hash() });
  expect(replay(mission, journal)?.hash()).toBe(game.hash());
  expect(replay({ ...mission, parts: {} }, journal)).toBeUndefined();
});

test("the workshop shows what a part would do before it is paid", () => {
  const run = rich();
  const bench = { tower: "railgun" as const, place: "barrel" as const, pick: "long-rail" as PartId, level: 1 };
  expect(tryOn(run, bench).parts?.railgun).toEqual(["long-rail"]);
  expect(run.parts).toBeUndefined();
  const html = workshopHtml(run, bench, () => "", "");
  expect(html).toMatch(/Install · 1 Spore/);
  expect(html).toMatch(/<span>Range<\/span><b>[\d.]+<\/b><em class="better">/);
  expect(html).toMatch(/<em class="worse">/);
  expect(workshopHtml({ ...run, genomes: { chitin: 0, spore: 0, synapse: 0 } }, bench, () => "", "")).toMatch(/Needs 1 genome/);
  expect(TOWERS.railgun.name).toBe("Railgun");
});
