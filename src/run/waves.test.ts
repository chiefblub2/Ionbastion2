import { ACTS } from "../content/act";
import { SPECIALS } from "../content/race";
import { HOMES, RACES, RACE_IDS, stagesOf } from "../content/races";
import { expect, test } from "vitest";
import { RUN } from "../content/act";
import { GENOME_KINDS, HYBRIDS, second } from "../content/genomes";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { spawn } from "../sim/aliens";
import { damage } from "../sim/combat";
import { attack } from "../sim/fire";
import { Game, STEP } from "../sim/game";
import { graftOf } from "../sim/mutation";
import type { Graft } from "../sim/types";
import { type Run, actOf, canSplice, choose, missionOf, splice, splicePrice } from "./run";
import { wayInto, homeRun } from "./sample";
import { parseRun } from "./storage";
import { waveHp } from "../content/race";
import { wavesOf } from "./waves";

const total = (waves: Parameters<typeof waveHp>[0][]) => waves.reduce((sum, w) => sum + waveHp(w), 0);
const at = (seed: number, act: number, column: number) => ({ seed, act, column, races: HOMES });

test("a run meets the waves of its act, whatever race it chose", () => {
  for (const race of RACE_IDS)
    for (const act of [1, 2, 3])
      for (let stage = 0; stage < 4; stage++) {
        const { waves, specials } = wavesOf({ ...at(7, act, 1), races: HOMES.map((h, i) => (i === act - 1 ? race : h)) }, stage, 0);
        const home = stagesOf(act)[stage].waves;
        waves.forEach((w, i) => { if (!specials.some((s) => s.wave === i)) expect(Math.abs(waveHp(w) / waveHp(home[i]) - 1), `${race} in act ${act}`).toBeLessThan(0.3); });
      }
});

test("every wave list of a mission is about equally strong, wave by wave", () => {
  // Wherever a race turns up, its waves are as strong as those the act was tuned with. A few big ones cannot be split evenly.
  for (const act of ACTS.map((_, i) => i + 1))
    for (const race of RACE_IDS)
      stagesOf(act, race).forEach(({ waves, others, name }, stage) => {
        const home = stagesOf(act)[stage].waves;
        for (const list of [waves, ...others]) {
          expect(list).toHaveLength(home.length);
          expect(Math.abs(total(list) / total(home) - 1), `${name} in act ${act}`).toBeLessThan(0.06);
          list.forEach((w, i) => expect(Math.abs(waveHp(w) / waveHp(home[i]) - 1), `${name} in act ${act}, wave ${i + 1}`).toBeLessThan(race === HOMES[act - 1] ? 0.2 : 0.3));
        }
      });
});

test("the same seed gives the same waves, other seeds other lists and special waves", () => {
  const seen = new Set<string>();
  for (let seed = 1; seed < 40; seed++) {
    expect(wavesOf(at(seed, 1, 1), 1, 0)).toEqual(wavesOf(at(seed, 1, 1), 1, 0));
    seen.add(JSON.stringify(wavesOf(at(seed, 1, 1), 1, 0)));
  }
  expect(seen.size).toBeGreaterThan(12);
});

test("a special wave comes in the second half, never last, and has the health of the wave it replaces", () => {
  const kinds = new Set<string>();
  for (let seed = 1; seed < 40; seed++)
    for (const act of ACTS.map((_, i) => i + 1))
      actOf(at(seed, act, 0)).forEach((stops, column) =>
        stops.forEach((stop, lane) => {
          if (!("stage" in stop)) return;
          const { waves, specials } = wavesOf(at(seed, act, column), stop.stage, lane);
          expect(specials).toHaveLength(act === 1 && !column ? 0 : 1);
          for (const { wave, kind } of specials) {
            kinds.add(kind);
            expect(wave).toBeGreaterThanOrEqual(waves.length / 2);
            expect(wave).toBeLessThan(waves.length - 1);
            const allowed = RACES[HOMES[act - 1]].specials[kind]!;
            expect(waves[wave].every((g) => allowed.includes(g.alien))).toBe(true);
            const { waves: usual, others } = stagesOf(act)[stop.stage];
            expect([usual, ...others].some((l) => Math.abs(waveHp(waves[wave]) / waveHp(l[wave]) - 1) < 0.12)).toBe(true);
          }
        }),
      );
  expect(kinds.size).toBe(Object.keys(SPECIALS).length);
});

test("the very first mission keeps the waves its hints talk about", () => {
  for (let seed = 1; seed < 9; seed++) expect(missionOf(choose(homeRun(seed, { first: true }), 0)).waves).toEqual(stagesOf(1)[0].waves);
});

const camp = (over: Partial<Run> = {}): Run => ({
  ...wayInto(2, 5), phase: "camp", act: 2, races: HOMES.slice(0, 2), campUsed: undefined, hybrids: { railgun: "chitin" }, potent: undefined,
  genomes: { chitin: 9, spore: 9, synapse: 9 }, ...over,
});

test("a second dose costs more, needs the second act and is lost with the genome", () => {
  const run = camp();
  expect(splicePrice(run, "railgun", "chitin")).toBe(RUN.second);
  expect(canSplice({ ...run, act: 1 }, "railgun", "chitin")).toBe(false);
  // Its own type pays first, others fill in, but one of its own is needed.
  expect(canSplice(camp({ genomes: { chitin: 0, spore: 9, synapse: 9 } }), "railgun", "chitin")).toBe(false);
  expect(canSplice(camp({ genomes: { chitin: 1, spore: RUN.second - 2, synapse: 0 } }), "railgun", "chitin")).toBe(false);
  expect(splice(camp({ genomes: { chitin: 1, spore: RUN.second, synapse: 0 } }), "railgun", "chitin").genomes).toEqual({ chitin: 0, spore: 1, synapse: 0 });
  const strong = splice(run, "railgun", "chitin");
  expect(strong.potent).toEqual(["railgun"]);
  expect(strong.genomes.chitin).toBe(9 - RUN.second);
  expect(canSplice(strong, "railgun", "chitin")).toBe(false);
  expect(parseRun(JSON.stringify(strong))?.potent).toEqual(["railgun"]);
  const other = splice(strong, "railgun", "spore");
  expect(other.hybrids.railgun).toBe("spore");
  expect(other.potent ?? []).not.toContain("railgun");
});

test("level II of every mutation is stronger, and the tower uses it", () => {
  const power = (g: Graft) => (g.kind === "crack" ? g.share * g.time : g.kind === "spores" ? g.share * g.radius : g.time / g.every);
  for (const tower of TOWER_KINDS)
    for (const genome of GENOME_KINDS) {
      const graft = HYBRIDS[tower][genome];
      expect(power(second(graft))).toBeGreaterThan(power(graft) * 1.2);
      expect(graftOf({ hybrids: { [tower]: genome }, potent: [tower] }, tower)).toEqual(second(graft));
      expect(graftOf({ hybrids: { [tower]: genome } }, tower)).toEqual(graft);
    }
});

test("aliens in a Cryo Field take more damage from every tower, more with every level", () => {
  const hit = (level: number) => {
    const game = new Game({ ...stagesOf(1)[0] });
    const alien = spawn(game, "gnawer", 3);
    alien.hp = alien.maxHp = 1e6;
    if (level) game.state.towers.push({ id: 900, kind: "cryo", ...game.mission.map.path[3], level, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 });
    attack(game, STEP);
    const before = alien.hp;
    damage(game, alien, { amount: 1000, type: "thermal", source: 0 });
    return before - alien.hp;
  };
  const taken = [0, ...TOWERS.cryo.levels.map((_, i) => i + 1)].map(hit);
  taken.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(taken[i]));
});
