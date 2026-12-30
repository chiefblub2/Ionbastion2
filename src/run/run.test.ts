import { towerStats } from "../sim/stats";
import { homeRun, onPaper } from "./sample";
import { HOMES, PLACES, RACE_IDS } from "../content/races";
import { ACTS } from "../content/act";
import { RUN } from "../content/act";
import { expect, test } from "vitest";
import { GENOME_KINDS, HYBRIDS } from "../content/genomes";
import { ANSWER, HYBRID_PIERCE, MAX_MUTATION, MUTATIONS, MUTATION_KINDS, RESIST_CAP } from "../content/mutations";
import { BASE_MODS, RELICS, RELIC_KINDS, modsOf, strongAfter } from "../content/relics";
import { builderOf } from "../content/builders";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { vary } from "../content/vary";
import { spawn } from "../sim/aliens";
import { damage } from "../sim/combat";
import { attack } from "../sim/fire";
import { Game, STEP } from "../sim/game";
import { damageFactor } from "../sim/mutation";
import { pathDistance } from "../sim/path";
import { streamOf } from "../sim/rng";
import type { DamageType } from "../sim/types";
import { newJournal, replay } from "./journal";
import { type Outcome, type Run, actOf, canRenew, canSplice, choose, chooseRace, newRun, racesFor, finishMission, gather, leaveCamp, missionOf, newsOf, renewOffers, repair, splice, takeRelic } from "./run";
import { parseRun } from "./storage";

const REACH = PLACES["hollow-reach"].map;

const outcome = (type: DamageType, over: Partial<Outcome> = {}): Outcome => ({ status: "won", core: 15, kills: 1, mined: 1, dealt: { kinetic: 0, thermal: 0, shock: 0, acid: 0, [type]: 9 }, ...over });
/** Plays on paper up to the first camp. */
function atCamp(seed = 5): Run {
  let run = choose(homeRun(seed), 0);
  run = finishMission(run, outcome("kinetic"));
  run = choose(takeRelic(run, run.offers[0]), 1);
  run = finishMission(run, outcome("kinetic"));
  return choose(takeRelic(run, run.offers[0]), 0);
}

test("the swarm answers the damage that hurt it most, one mission later", () => {
  for (const type of Object.keys(ANSWER) as DamageType[]) {
    const run = finishMission(choose(homeRun(3), 0), outcome(type));
    expect(run.adapting).toBe(ANSWER[type]);
    const next = choose(takeRelic(run, run.offers[0]), 0);
    expect(next.swarm[ANSWER[type]]).toBeGreaterThanOrEqual(1);
    expect(damageFactor(next.swarm, type)).toBeLessThan(1);
  }
});

test("resistance is capped, every mutation has a weak side, hybrids cut through", () => {
  const worst = Object.fromEntries(MUTATION_KINDS.map((k) => [k, MAX_MUTATION]));
  for (const kind of MUTATION_KINDS) {
    const m = MUTATIONS[kind];
    expect(m.weakTo || (m.hp ?? 0) < 0 || (m.speed ?? 0) < 0).toBeTruthy();
    if (!m.resists) continue;
    expect(damageFactor(worst, m.resists)).toBeGreaterThanOrEqual(1 - RESIST_CAP);
    expect(damageFactor({ [kind]: 1 }, m.weakTo!)).toBeGreaterThan(1);
    expect(damageFactor({ [kind]: 1 }, m.resists, HYBRID_PIERCE)).toBeGreaterThan(damageFactor({ [kind]: 1 }, m.resists));
  }
});

test("every hybrid marks what it hits", () => {
  const map = { ...REACH };
  for (const tower of TOWER_KINDS) {
    for (const genome of GENOME_KINDS) {
      const game = new Game({
        id: "t",
        name: "T",
        map,
        ore: 9999,
        core: 20,
        hpGrowth: 0,
        toughness: 50,
        builder: builderOf(tower),
        hybrids: { [tower]: genome },
        waves: [[{ alien: "mite", count: 1, interval: 1, delay: 9999 }]],
      });
      game.command({ type: "build", tower, x: 6, y: 2 });
      game.command({ type: "wave" });
      const aliens = [11, 11.5, 12].map((d) => spawn(game, TOWERS[tower].targets.includes("ground") ? "gnawer" : "drifter", d));
      const mark = HYBRIDS[tower][genome].kind;
      let marked = false;
      for (let i = 0; i < 1200 && !marked; i++) {
        aliens.forEach((a, k) => (a.distance = 11 + k / 2));
        game.tick();
        marked = aliens.some((a) => a[mark]);
      }
      expect(marked, `${genome} ${tower}`).toBe(true);
    }
  }
});

test("infested aliens hurt their neighbours when they die, cracked ones take more", () => {
  const game = new Game({ id: "t", name: "T", map: REACH, ore: 0, core: 20, hpGrowth: 0, waves: [[]] });
  const [a, b] = [spawn(game, "gnawer", 5), spawn(game, "gnawer", 5.5)];
  a.spores = { share: 0.3, radius: 1, left: 1, source: 0 };
  damage(game, a, { amount: 1e5, type: "kinetic", source: 0 });
  expect(b.maxHp - b.hp).toBeCloseTo(a.maxHp * 0.3);
  const before = b.hp;
  b.crack = { share: 0.5, left: 1 };
  damage(game, b, { amount: 10, type: "kinetic", source: 0 });
  expect(before - b.hp).toBeCloseTo(15);
});

test("a camp gives either repairs or genomes, and mutations cost only genomes", () => {
  const camp = atCamp();
  expect(camp.phase).toBe("camp");
  const genome = GENOME_KINDS.find((g) => camp.genomes[g])!;
  const spliced = splice(camp, "railgun", genome);
  expect(spliced.hybrids.railgun).toBe(genome);
  expect(spliced).toEqual({ ...camp, hybrids: spliced.hybrids, genomes: { ...camp.genomes, [genome]: camp.genomes[genome] - RUN.spliceGenomes } });
  expect(canSplice({ ...camp, genomes: { chitin: 0, spore: 0, synapse: 0 } }, "railgun", genome)).toBe(false);
  const gathered = gather(camp, genome);
  expect(gathered.genomes[genome]).toBe(camp.genomes[genome] + RUN.campGenomes);
  expect(repair(gathered)).toBe(gathered);
  expect(gather(gathered, genome)).toBe(gathered);
  const repaired = repair(camp);
  expect(repaired.core).toBeGreaterThan(camp.core);
  expect(gather(repaired, genome)).toBe(repaired);
  expect(canSplice(repaired, "railgun", genome)).toBe(true);
  expect(choose(leaveCamp(spliced), 0).phase).toBe("mission");
});

test("the core carries over, a loss ends the run, the boss opens the second act", () => {
  let run = leaveCamp(atCamp());
  run = choose(run, 0);
  expect(missionOf(run)).toMatchObject({ coreLeft: run.core });
  expect(new Game(missionOf(run)).state).toMatchObject({ core: run.core });
  expect(finishMission(run, outcome("acid", { status: "lost", core: 0 })).phase).toBe("lost");
  run = finishMission(run, outcome("acid"));
  run = choose(leaveCamp(choose(takeRelic(run, run.offers[0]), 0)), 0);
  const act = finishMission(run, outcome("acid", { core: 6 }));
  expect(act.phase).toBe("act");
  expect(act.core).toBeGreaterThan(6);
  expect(act.offers.every((r) => RELICS[r].strong)).toBe(true);
  const second = takeRelic(act, act.offers[0]);
  expect(second).toMatchObject({ act: 2, column: 0, phase: "race", hybrids: run.hybrids, genomes: act.genomes });
  expect(missionOf(choose(chooseRace(second, racesFor(second)[0]), 0)).maxLevel).toBeGreaterThan(3);
});

/** Wins on paper until the run ends or `until` holds. */
function paper(run: Run, until: (r: Run) => boolean = () => false): Run {
  while (run.phase !== "won" && !until(run)) {
    if (run.phase === "race") run = chooseRace(run, racesFor(run)[1]);
    else if (run.phase === "map") run = choose(run, 0);
    else if (run.phase === "mission") run = finishMission(run, outcome("shock"));
    else if (run.phase === "camp") run = leaveCamp(run);
    else run = takeRelic(run, run.offers[0]);
  }
  return run;
}

test("a run has three acts, and only the later ones bring new mutations", () => {
  for (const seed of [1, 2, 3]) {
    const end = paper(homeRun(seed));
    expect(end).toMatchObject({ act: ACTS.length, phase: "won" });
    expect(end.log).toHaveLength(ACTS.length * 4);
    expect(new Set(end.relics).size).toBe(end.relics.length);
    const wilds = (act: number) => actOf({ seed, act, races: HOMES }).flat().flatMap((s) => (s.kind === "mission" && s.wild ? [s.wild.kind] : []));
    expect(wilds(1).some((k) => MUTATIONS[k].act)).toBe(false);
  }
});

test("before every act the player picks one of two races, and meets none twice", () => {
  const seen = new Set<string>();
  for (let seed = 1; seed < 30; seed++) {
    const start = newRun(seed);
    expect(start).toMatchObject({ phase: "race", races: [] });
    expect(parseRun(JSON.stringify(start))).toEqual(start);
    const offers = racesFor(start);
    expect(new Set(offers).size).toBe(RUN.races);
    offers.forEach((r) => seen.add(r));
    const other = RACE_IDS.find((r) => !offers.includes(r))!;
    expect(chooseRace(start, other)).toBe(start);
    expect(chooseRace(start, offers[1])).toMatchObject({ phase: "map", races: [offers[1]] });
  }
  expect(seen.size).toBe(RACE_IDS.length);
  const end = paper(newRun(6));
  expect(new Set(end.races).size).toBe(ACTS.length);
  expect(newRun(6, { first: true })).toMatchObject({ phase: "map", races: ["colony"] });
});

test("a stored run needs its builder and a race for every act; older formats are dropped", () => {
  const run = atCamp();
  expect(parseRun(JSON.stringify(run))).toEqual(run);
  for (const change of [{ v: 1 }, { races: [] }, { races: ["nobody"] }, { builder: "nobody" }]) expect(parseRun(JSON.stringify({ ...run, ...change }))).toBeUndefined();
  const act = paper(homeRun(4), (r) => r.phase === "act");
  expect(parseRun(JSON.stringify(act))).toEqual(act);
  expect(parseRun(JSON.stringify({ ...act, act: ACTS.length + 1 }))).toBeUndefined();
});

test("the Field Crew does both jobs of a camp, each repair once", () => {
  const camp: Run = { ...atCamp(), relics: ["crew"], core: 5 };
  const genome = GENOME_KINDS.find((g) => camp.genomes[g])!;
  const both = repair(gather(camp, genome));
  expect(both.core).toBeGreaterThan(5);
  expect(both.genomes[genome]).toBe(camp.genomes[genome] + RUN.campGenomes);
  expect(repair(both)).toBe(both);
  expect(gather(repair(camp), genome)).toEqual(both);
});

test("offers never repeat an owned relic, and every relic changes something", () => {
  const run = finishMission({ ...choose(homeRun(9), 0), relics: RELIC_KINDS.slice(0, 6) }, outcome("shock"));
  expect(new Set(run.offers).size).toBe(run.offers.length);
  expect(run.offers.some((r) => run.relics.includes(r))).toBe(false);
  for (const r of [...RELIC_KINDS, ...strongAfter(9).filter((r) => r !== "crew")]) expect(RELICS[r].core || JSON.stringify(modsOf([r])) !== JSON.stringify(BASE_MODS), r).toBeTruthy();
  const at = { kind: "railgun", level: 1, x: 6, y: 2 } as const;
  expect(towerStats({ map: REACH, mods: modsOf(["tungsten"]) }, at).damage).toBeGreaterThan(towerStats({ map: REACH }, at).damage);
});

test("varied maps keep path, amounts and distances", () => {
  const varied = vary(REACH, streamOf(4, "x"));
  const worth = (m: typeof REACH) => m.deposits.map((d) => Math.min(4, Math.round(pathDistance(m, d)))).sort();
  expect(varied.path).toEqual(REACH.path);
  expect(worth(varied)).toEqual(worth(REACH));
  expect([...varied.cells].sort()).toEqual([...REACH.cells].sort());
  expect(varied.cells).not.toEqual(REACH.cells);
  for (const d of varied.deposits) expect(varied.cells[d.y * varied.width + d.x]).toBe("deposit");
  expect(actOf({ seed: 77, act: 2, races: HOMES })).toEqual(actOf({ seed: 77, act: 2, races: HOMES }));
});

test("a mission saved while two waves overlap goes on in the same state", () => {
  const mission = missionOf(choose(homeRun(12), 0));
  const game = new Game(mission);
  const journal = newJournal(mission);
  for (let wave = 0; wave < 2; wave++) {
    const { tick } = game.state;
    expect(game.command({ type: "wave" }).ok).toBe(true);
    journal.entries.push([tick, { type: "wave" }]);
    while (game.state.spawns.length) game.tick();
  }
  expect(game.state.status).toBe("wave");
  expect(game.state.wave).toBe(2);
  Object.assign(journal, { tick: game.state.tick, hash: game.hash() });
  expect(replay(mission, JSON.parse(JSON.stringify(journal)))?.hash()).toBe(game.hash());
});

test("a journal rebuilds a mission exactly, and a foreign one is refused", () => {
  const mission = missionOf(choose(homeRun(12), 0));
  const game = new Game(mission);
  const journal = newJournal(mission);
  const give = (c: Parameters<Game["command"]>[0]) => {
    const tick = game.state.tick;
    if (game.command(c).ok) journal.entries.push([tick, c]);
  };
  const free = mission.map.cells.flatMap((_, i) => (game.blocked(i % 20, Math.floor(i / 20)) ? [] : [i]));
  give({ type: "build", tower: "railgun", x: free[40] % 20, y: Math.floor(free[40] / 20) });
  give({ type: "wave" });
  for (let i = 0; i < 400; i++) game.tick();
  give({ type: "build", tower: "cryo", x: free[50] % 20, y: Math.floor(free[50] / 20) });
  for (let i = 0; i < 100; i++) game.tick();
  Object.assign(journal, { tick: game.state.tick, hash: game.hash() });
  expect(replay(mission, JSON.parse(JSON.stringify(journal)))?.hash()).toBe(game.hash());
  expect(replay(mission, { ...journal, hash: 1 })).toBeUndefined();
  expect(replay({ ...mission, id: "other" }, journal)).toBeUndefined();
});

test("stored runs survive, damaged ones read as none", () => {
  const run = atCamp();
  expect(parseRun(JSON.stringify(run))).toEqual(run);
  for (const bad of [null, "", "{}", "[]", JSON.stringify({ ...run, relics: ["nope"] }), JSON.stringify({ ...run, column: 99 }), JSON.stringify({ ...run, v: 3 })]) expect(parseRun(bad), String(bad)).toBeUndefined();
});

test("a hybrid's paralysis never locks an alien for good", () => {
  const game = new Game({
    id: "t",
    name: "T",
    map: REACH,
    ore: 9999,
    core: 20,
    hpGrowth: 0,
    toughness: 99,
    hybrids: { railgun: "synapse" },
    waves: [[{ alien: "mite", count: 1, interval: 1, delay: 9999 }]],
  });
  for (const x of [5, 6, 7]) for (const y of [1, 2]) game.command({ type: "build", tower: "railgun", x, y });
  game.command({ type: "wave" });
  const alien = spawn(game, "bulwark", 10);
  for (let i = 0; i < 300; i++) game.tick();
  expect(alien.distance).toBeGreaterThan(11);
  attack(game, STEP);
});

test("the swarm tells where a mutation comes from, before and after deploying", () => {
  const map = takeRelic(finishMission(choose(homeRun(5), 0), outcome("shock")), finishMission(choose(homeRun(5), 0), outcome("shock")).offers[0]);
  const [stop] = actOf(map)[map.column];
  const news = newsOf(map, stop);
  expect(news.learned && MUTATIONS[news.learned].resists).toBe("shock");
  expect(news.wild).toBeDefined();
  expect(newsOf(choose(map, 0), stop)).toEqual(news);
  expect(newsOf(homeRun(5), actOf(homeRun(5))[0][0])).toEqual({});
});

/** What a reload makes of a run. */
const reload = (run: object) => parseRun(JSON.stringify(run))!;
const plain = (run: Run) => JSON.parse(JSON.stringify(run)) as Run;

test("a lost choice of relics is put back as it was, and nothing else changes", () => {
  const won = finishMission(choose(homeRun(42), 0), outcome("thermal"));
  const boss = onPaper(homeRun(42), (r) => r.phase === "act");
  for (const run of [won, boss]) {
    expect(run.offers).toHaveLength(RUN.offers);
    expect(reload({ ...run, offers: [] })).toEqual(plain(run));
    // Saves of older versions do not say what the relics were drawn from.
    expect(reload({ ...run, offers: undefined, pool: undefined }).offers).toEqual(run.offers);
    // What is still there keeps its place; doubles, unknown relics and those the player has are replaced.
    const [a, b, c] = run.offers;
    expect(reload({ ...run, offers: [c, a] }).offers).toEqual([c, a, b]);
    expect(reload({ ...run, offers: [c, b, a] }).offers).toEqual([c, b, a]);
    expect(reload({ ...run, offers: [b, b, "nonsense", null] }).offers).toEqual([b, a, c]);
  }
  const mended = reload({ ...won, offers: [] });
  const on = takeRelic(mended, mended.offers[0]);
  expect(on).toMatchObject({ column: won.column + 1, phase: "map", genomes: won.genomes, relics: [won.offers[0]] });
  expect(on.log).toHaveLength(won.log.length);
  expect(takeRelic(on, mended.offers[1])).toBe(on);
});

test("a choice that cannot be put back leads on in another way", () => {
  const won = finishMission(choose(homeRun(42), 0), outcome("thermal"));
  // Drawn from other relics than there are today.
  const stuck = reload({ ...won, offers: [], pool: 1 });
  expect(stuck.offers).toEqual([]);
  const renewed = renewOffers(stuck);
  expect(renewed.offers).toHaveLength(RUN.offers);
  expect(renewed).toMatchObject({ phase: "reward", log: won.log, genomes: won.genomes });
  expect(renewOffers(renewed)).toBe(renewed);
  // None is left.
  const rich = { ...stuck, relics: [...RELIC_KINDS] };
  expect(canRenew(rich)).toBe(false);
  expect(renewOffers(rich)).toMatchObject({ phase: "map", column: won.column + 1, relics: rich.relics });
});
