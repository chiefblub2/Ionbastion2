import { PLACES } from "../content/races";
import { stagesOf } from "../content/races";
import { expect, test } from "vitest";
import { RUN } from "../content/act";
import { ALIENS } from "../content/aliens";
import { HYBRIDS } from "../content/genomes";
import { modsOf, strongAfter } from "../content/relics";
import { moveAliens } from "../sim/move";
import { spawn } from "../sim/aliens";
import { damage } from "../sim/combat";
import { attack } from "../sim/fire";
import { Game, STEP } from "../sim/game";
import { damageFactor, graftsOf, towerFactor } from "../sim/mutation";
import { pathLength } from "../sim/path";
import type { Mission, TowerKind } from "../sim/types";
import { type Run, canSplice, choose, missionOf, splice, splicePrice, stepOf } from "./run";
import { onPaper, wayInto } from "./sample";
import { parseRun } from "./storage";

const CORTEX = PLACES.cortex.map;
const GULLET = PLACES.gullet.map;

const mission = (over: Partial<Mission> = {}): Mission => ({
  id: "t",
  name: "T",
  map: GULLET,
  ore: 9999,
  core: 20,
  hpGrowth: 0,
  waves: [[{ alien: "mite", count: 1, interval: 1, delay: 9999 }]],
  ...over,
});
const tower = (kind: TowerKind, at: { x: number; y: number }, id = 900) => ({ id, kind, x: at.x, y: at.y, level: 1, cooldown: 0, spent: 0, priority: "first" as const, damageDealt: 0, kills: 0 });
const cell = (kind: string) => {
  const i = GULLET.cells.indexOf(kind as never);
  return { x: i % GULLET.width, y: Math.floor(i / GULLET.width) };
};
/** Damage an alien takes from one hit of 100. */
function taken(game: Game, alien: ReturnType<typeof spawn>, type: "kinetic" | "shock" = "kinetic", source = 0) {
  const before = alien.hp;
  damage(game, alien, { amount: 100, type, source });
  return before - alien.hp;
}
const strong = (game: Game, kind: Parameters<typeof spawn>[1], distance: number) => {
  const alien = spawn(game, kind, distance);
  alien.hp = alien.maxHp = 1e6;
  return alien;
};

test("a tower on a nerve cell ignores every resistance and keeps the weaknesses", () => {
  const swarm = { plating: 3 };
  const at = { kind: "railgun", ...cell("nerve") } as const;
  expect(towerFactor(mission({ swarm }), { kind: "railgun", ...cell("build") })).toBeLessThan(1);
  expect(towerFactor(mission({ swarm }), at)).toBe(1);
  expect(towerFactor(mission({ swarm }), { ...at, kind: "acid" })).toBe(damageFactor(swarm, "acid"));
  const game = new Game(mission({ swarm }));
  game.state.towers.push(tower("railgun", cell("nerve")), tower("railgun", cell("build"), 901));
  const alien = strong(game, "skitter", 5);
  expect(taken(game, alien, "kinetic", 900)).toBeGreaterThan(taken(game, alien, "kinetic", 901));
});

test("a tower with two genomes uses both, the second at mutation I", () => {
  const two = mission({ hybrids: { railgun: "chitin" }, potent: ["railgun"], twins: { railgun: "synapse" } });
  expect(graftsOf(two, "railgun").map((g) => g.kind)).toEqual(["crack", "stun"]);
  expect(graftsOf(two, "railgun")[1]).toEqual(HYBRIDS.railgun.synapse);
  const game = new Game(two);
  const at = GULLET.path[8];
  game.state.towers.push(tower("railgun", at));
  const alien = strong(game, "gnawer", 8);
  const seen = new Set<string>();
  for (let i = 0; i < 900; i++) {
    alien.distance = 8;
    game.state.tick++;
    attack(game, STEP);
    if (alien.crack) seen.add("crack");
    if (alien.stun) seen.add("stun");
  }
  expect([...seen].sort()).toEqual(["crack", "stun"]);
});

const camp = (over: Partial<Run> = {}): Run => ({
  ...onPaper(wayInto(3, 5), (r) => r.act === 3 && r.phase === "camp"),
  hybrids: { railgun: "chitin" },
  potent: undefined,
  twins: undefined,
  genomes: { chitin: 20, spore: 20, synapse: 20 },
  ...over,
});

test("camps of the third act add a second genome and never touch the first", () => {
  const run = camp();
  expect(stepOf({ ...run, act: 2 }, "railgun", "spore")).toBe("replace");
  expect(stepOf(run, "mortar", "spore")).toBe("mutate");
  expect(splicePrice(run, "railgun", "spore")).toBe(RUN.twin);
  const strong = splice(run, "railgun", "chitin");
  const two = splice(strong, "railgun", "spore");
  expect(two).toMatchObject({ hybrids: { railgun: "chitin" }, potent: ["railgun"], twins: { railgun: "spore" } });
  expect(canSplice(two, "railgun", "spore")).toBe(false);
  expect(splice(two, "railgun", "synapse").twins).toEqual({ railgun: "synapse" });
  expect(parseRun(JSON.stringify(two))).toEqual(JSON.parse(JSON.stringify(two)));
  expect(parseRun(JSON.stringify({ ...two, twins: { railgun: "nope" } }))).toBeUndefined();
  const next = onPaper(two, (r) => r.phase === "mission");
  expect(missionOf(next).twins).toEqual({ railgun: "spore" });
});

test("a Ravager speeds up as it loses HP", () => {
  const game = new Game(mission());
  const alien = spawn(game, "ravager", 3);
  moveAliens(game, STEP);
  const calm = alien.pace;
  alien.hp = alien.maxHp / 4;
  moveAliens(game, STEP);
  expect(alien.pace).toBeGreaterThan(calm * 1.5);
});

test("a Shade takes full damage only while something holds it", () => {
  const game = new Game(mission());
  const alien = strong(game, "shade", 5);
  const veiled = taken(game, alien);
  alien.slow = { factor: 0.6, left: 1 };
  expect(veiled).toBeCloseTo(taken(game, alien) * (1 - ALIENS.shade.veil!));
  delete alien.slow;
  alien.stun = { left: 1, immune: 0 } as never;
  expect(taken(game, alien)).toBeGreaterThan(veiled);
});

test("a Binder spreads damage over its neighbours, without changing the sum, until it dies", () => {
  const game = new Game(mission());
  const [a, b, c] = [5, 5.4, 5.8].map((d) => strong(game, "gnawer", d));
  const binder = strong(game, "binder", 5.5);
  const alone = strong(game, "gnawer", 15);
  const hp = [a, b, c].map((x) => x.hp);
  damage(game, a, { amount: 100, type: "kinetic", source: 0 });
  const lost = [a, b, c].map((x, i) => hp[i] - x.hp);
  expect(lost[0]).toBeGreaterThan(lost[1]);
  expect(lost[1]).toBeCloseTo(lost[2]);
  const free = taken(game, alone);
  expect(lost.reduce((x, y) => x + y)).toBeCloseTo(free);
  expect(binder.hp).toBe(binder.maxHp);
  damage(game, binder, { amount: 1e9, type: "kinetic", source: 0 });
  expect(taken(game, a)).toBeCloseTo(free);
});

test("the Hive Mind becomes resistant to whatever hurt it most, and drops it again in its last phase", () => {
  const game = new Game(mission({ map: CORTEX }));
  const boss = strong(game, "hivemind", 5);
  const phases = ALIENS.hivemind.phases!;
  const wait = (type: "kinetic" | "shock") => {
    for (let i = 0; i < (phases[1].adapt!.every + 0.5) / STEP; i++) {
      damage(game, boss, { amount: 60, type, source: 0 });
      game.state.aliens = [boss];
      moveAliens(game, STEP);
    }
  };
  wait("kinetic");
  expect(boss.guard).toBeUndefined();
  boss.hp = boss.maxHp * 0.6;
  wait("kinetic");
  expect(boss.guard).toBe("kinetic");
  expect(taken(game, boss)).toBeLessThan(taken(game, boss, "shock") / 2);
  wait("shock");
  expect(boss.guard).toBe("shock");
  expect(game.drain().filter((e) => e.type === "adapt").map((e) => e.damage)).toEqual(["kinetic", "shock"]);
  boss.hp = boss.maxHp * 0.2;
  moveAliens(game, STEP);
  expect(boss.guard).toBeUndefined();
  expect(boss.adapt).toBeUndefined();
});

test("Cold Blood weakens slows, Bloodlust drives wounded aliens", () => {
  const slowed = (swarm: Mission["swarm"]) => {
    const game = new Game(mission({ swarm }));
    game.state.towers.push(tower("cryo", GULLET.path[8]));
    const alien = strong(game, "gnawer", 8);
    attack(game, STEP);
    return alien.slow!.factor;
  };
  expect(slowed({ coldblood: 2 })).toBeGreaterThan(slowed({}));
  expect(slowed({ coldblood: 2 })).toBeLessThan(1);
  const pace = (hp: number) => {
    const game = new Game(mission({ swarm: { bloodlust: 2 } }));
    const alien = spawn(game, "gnawer", 5);
    alien.hp = alien.maxHp * hp;
    moveAliens(game, STEP);
    return alien.pace;
  };
  expect(pace(0.4)).toBeGreaterThan(pace(0.6));
  expect(pace(0.6)).toBe(pace(1));
});

test("the strong relics of the second boss do what they say", () => {
  const extra = strongAfter(2).filter((r) => !strongAfter(1).includes(r));
  expect(extra).toHaveLength(4);
  const swarm = { plating: 3 };
  const raised = { kind: "railgun", ...cell("raised") } as const;
  expect(towerFactor(mission({ swarm, mods: modsOf(["bypass"]) }), raised)).toBeGreaterThan(towerFactor(mission({ swarm }), raised));

  const finisher = new Game(mission({ mods: modsOf(["finisher"]) }));
  const weak = strong(finisher, "gnawer", 5);
  weak.hp = weak.maxHp * 0.05;
  damage(finisher, weak, { amount: 1, type: "kinetic", source: 0 });
  expect(weak.hp).toBe(0);

  const paid = (relics: Parameters<typeof modsOf>[0]) => {
    const game = new Game(mission({ mods: modsOf(relics) }));
    damage(game, spawn(game, "gnawer", 5), { amount: 1e9, type: "kinetic", source: 0 });
    return game.state.income.kills;
  };
  expect(paid(["bounty"])).toBeGreaterThan(paid([]));

  const shield = new Game(mission({ mods: modsOf(["barrier"]) }));
  const leak = () => {
    shield.state.aliens = [];
    spawn(shield, "gnawer", pathLength(GULLET) - 0.001);
    moveAliens(shield, STEP);
  };
  const { barrier } = modsOf(["barrier"]);
  for (let i = 0; i < barrier!; i++) leak();
  expect(shield.state.core).toBe(20);
  leak();
  expect(shield.state.core).toBeLessThan(20);
});

test("every new alien and mutation meets the player in the third act", () => {
  const met = new Set(stagesOf(3).flatMap((m) => [m.waves, ...m.others].flat(2).map((g) => g.alien)));
  for (const kind of ["ravager", "shade", "carrier", "binder", "hivemind"] as const) expect(met).toContain(kind);
  const wild = new Set<string>();
  for (let seed = 1; seed < 30; seed++) for (const k of Object.keys(choose(onPaper(wayInto(3, seed), (r) => r.phase === "map" && r.act === 3 && r.column > 3), 0).swarm)) wild.add(k);
  expect(wild).toContain("coldblood");
  expect(wild).toContain("bloodlust");
});
