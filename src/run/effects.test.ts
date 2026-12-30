import { expect, test } from "vitest";
import { builderOf } from "../content/builders";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { parseMap } from "../content/maps";
import { MAX_MUTATION, MUTATIONS, MUTATION_KINDS, type MutationDef } from "../content/mutations";
import { PARTS, PART_IDS, PLAIN } from "../content/parts";
import { RELICS, modsOf } from "../content/relics";
import { silence, spawn, storm } from "../sim/aliens";
import { damage } from "../sim/combat";
import { attack } from "../sim/fire";
import { Game, STEP } from "../sim/game";
import { infect, waveOf } from "../sim/mutation";
import { pathLength } from "../sim/path";
import { buildPrice, towerStats } from "../sim/stats";
import type { Alien, AlienKind, CellKind, DamageType, Fit, Mission, PartId, RelicKind, Swarm, TowerKind } from "../sim/types";
import { DAMAGE_TYPES, type Run, canGather, choose, missionOf, repair, takeRelic } from "./run";
import { homeRun, onPaper } from "./sample";

/**
 * Every mutation, weapon part and relic does what its data say, in the right direction, and nothing else. How much is a matter of tuning and not asked here.
 * The tables hold every value there is, so a new one does not compile without its entry.
 */

/** One cell of every kind beside the path, the plain ones at the start. */
const map = parseMap("e", "E", ".....^.v.i.r.o.\nN=============C\n...............");
const cellOf = (kind: CellKind) => map.cells.indexOf(kind);
const PLACE = 3;

/** A running wave, with a tower of level 1 in row 0 and aliens on the path. */
function field(over: Partial<Mission>, tower?: { kind: TowerKind; x?: number }, ...aliens: [AlienKind, number][]) {
  const game = new Game({
    id: "e",
    name: "E",
    map,
    ore: 5000,
    core: 50,
    hpGrowth: 0,
    builder: tower && builderOf(tower.kind),
    waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 9999 }]],
    ...over,
  });
  if (tower) expect(game.command({ type: "build", tower: tower.kind, x: tower.x ?? PLACE, y: 0 }).ok).toBe(true);
  game.command({ type: "wave" });
  for (const t of game.state.towers) t.cooldown = 0;
  return { game, tower: game.state.towers[0], aliens: aliens.map(([kind, at]) => spawn(game, kind, at)) };
}
const run = (game: Game, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) game.tick();
};
/** What an alien loses to one hit. */
function hurt(game: Game, alien: Alien, type: DamageType = "kinetic", { amount = 100, source = 0, overTime = false } = {}) {
  alien.hp = alien.maxHp = 1e6;
  damage(game, alien, { amount, type, source, overTime });
  return 1e6 - alien.hp;
}
/** 1 for more, -1 for less, 0 for the same. */
const way = (from: number, to: number) => (Math.abs(to - from) < 1e-6 ? 0 : Math.sign(to - from));
/** How strong a slow is, from the share of speed it leaves: always some, never all or more than all. */
function chillOf(factor: number) {
  expect(factor).toBeGreaterThan(0);
  expect(factor).toBeLessThan(1);
  return 1 - factor;
}

/** What a value of a part means for a tower that has it; more of the value is more of this. Nothing when the tower has no use for it. */
const PART: Record<keyof Fit, (parts: Mission["parts"], kind: TowerKind, level: number) => number | undefined> = {
  damage: (parts, kind, level) => towerStats({ parts }, { kind, level }).damage,
  rate: (parts, kind, level) => 1 / towerStats({ parts }, { kind, level }).interval,
  range: (parts, kind, level) => towerStats({ parts }, { kind, level }).range,
  port: (parts, kind, level) => towerStats({ parts }, { kind, level }).ports,
  // To build it and to upgrade it.
  price: (parts, kind, level) => buildPrice({ parts }, kind) + towerStats({ parts }, { kind, level }).cost,
  dps: (...of) => attackOf(...of).dps,
  // A beam has a width, lightning through links a reach.
  radius: (...of) => attackOf(...of).radius ?? attackOf(...of).width ?? (attackOf(...of).robots ? undefined : attackOf(...of).reach),
  minRange: (...of) => attackOf(...of).minRange,
  pierce: (...of) => attackOf(...of).pierce,
  jumps: (...of) => attackOf(...of).jumps,
  keep: (...of) => attackOf(...of).falloff,
  duration: (...of) => attackOf(...of).duration ?? attackOf(...of).time,
  // The less speed a slow leaves, the stronger it is. A Gravity Field pulls further instead.
  chill: (...of) => attackOf(...of).pull ?? (attackOf(...of).factor === undefined ? undefined : chillOf(attackOf(...of).factor!)),
  expose: (...of) => attackOf(...of).expose,
  count: (...of) => attackOf(...of).holds ?? attackOf(...of).count,
  speed: (parts, kind, level) => (attackOf(parts, kind, level).drones ? attackOf(parts, kind, level).speed : undefined),
  // With every hit in a row, and at most: both grow, or it is not the same any more.
  ramp: (...of) => attackOf(...of).ramp && attackOf(...of).ramp! * attackOf(...of).most!,
  bond: (...of) => attackOf(...of).haste ?? attackOf(...of).share ?? attackOf(...of).grow,
  hp: (...of) => attackOf(...of).hp,
  rebuild: (...of) => (attackOf(...of).rebuild === undefined ? undefined : 1 / attackOf(...of).rebuild!),
  armor: (parts, kind) => {
    const { game, tower, aliens: [a] } = field({ parts }, { kind }, ["bulwark", 5]);
    return hurt(game, a, "kinetic", { amount: 20, source: tower.id });
  },
  stun: (parts, kind) => {
    const { game, tower } = field({ parts }, { kind });
    silence(game, tower, 1, 2);
    return tower.stunned;
  },
};
const attackOf = (parts: Mission["parts"], kind: TowerKind, level: number) => towerStats({ parts }, { kind, level }).attack as unknown as Partial<Record<string, number>>;

test.each(PART_IDS)("the weapon part %s changes what it says, in that direction, and nothing else", (id: PartId) => {
  const { fit, tower } = PARTS[id];
  for (const kind of tower ? [tower] : TOWER_KINDS)
    for (let level = 1; level <= TOWERS[kind].levels.length; level++)
      for (const key of Object.keys(PART) as (keyof Fit)[]) {
        const [before, after] = [PART[key](undefined, kind, level), PART[key]({ [kind]: [id] }, kind, level)];
        const says = `${key} of ${kind} at level ${level}`;
        if (fit[key] !== undefined && tower) expect(before, says).toBeDefined();
        expect(way(before ?? 0, after ?? 0), says).toBe(before === undefined ? 0 : way(PLAIN[key], fit[key] ?? PLAIN[key]));
      }
});

test("a Shielded Base shortens stuns and storms, and leaves something of both", () => {
  const time = (parts?: Mission["parts"]) => {
    const { game, tower } = field({ parts }, { kind: "railgun" });
    silence(game, tower, 1, 2);
    for (const what of ["cold", "dust"] as const) storm(game, tower, { what, radius: 1, share: 0.3, time: 2 });
    return [tower.stunned!, tower.cold!.left, tower.dust!.left];
  };
  const plain = time();
  for (const [i, left] of time({ railgun: ["shield"] }).entries()) {
    expect(left).toBeLessThan(plain[i]);
    expect(left).toBeGreaterThan(0);
  }
});

/** How far an alien with this share of its HP walks in a second. */
function walked(swarm: Swarm, share: number) {
  const { game, aliens: [a] } = field({ swarm }, undefined, ["gnawer", 2]);
  a.hp = a.maxHp * share;
  run(game, 1);
  return a.distance - 2;
}
/** What is left of everything that holds aliens: slow, stun by a genome, stun by a robot, pull. */
function held(swarm: Swarm) {
  const cold = field({ swarm }, { kind: "cryo" }, ["gnawer", PLACE]);
  attack(cold.game, STEP);
  const nerve = field({ swarm, hybrids: { railgun: "synapse" } }, { kind: "railgun" }, ["gnawer", PLACE]);
  infect(nerve.game.mission, { ...nerve.tower, charged: true }, nerve.aliens[0]);
  const robot = field({ swarm }, { kind: "baton" }, ["gnawer", PLACE - 1]);
  const [guarded] = robot.aliens;
  for (let i = 0; i < 20 / STEP && !guarded.stun; i++) {
    guarded.hp = guarded.maxHp;
    robot.game.tick();
  }
  const gravity = field({ swarm }, { kind: "gravity" }, ["gnawer", PLACE]);
  attack(gravity.game, STEP);
  return [chillOf(cold.aliens[0].slow!.factor), nerve.aliens[0].stun!.left, guarded.stun!.left, gravity.aliens[0].drag!.left];
}

type Effect = Exclude<keyof MutationDef, "name" | "genome" | "resists" | "weakTo" | "act">;
/** What a value of a mutation means in a fight; more of the value is more of each of these. */
const MUTATION: Record<Effect, (swarm: Swarm) => number[]> = {
  speed: (swarm) => [walked(swarm, 1)],
  hp: (swarm) => [field({ swarm }, undefined, ["bulwark", 2]).aliens[0].maxHp],
  regrow: (swarm) => {
    const { game, aliens: [a] } = field({ swarm }, undefined, ["gnawer", 2]);
    a.hp = a.maxHp * 0.6;
    run(game, 1);
    return [a.hp / a.maxHp];
  },
  // Damage over time ignores armor, so the difference is what the armor takes.
  armor: (swarm) => {
    const { game, aliens: [a] } = field({ swarm }, undefined, ["gnawer", 2]);
    return [hurt(game, a, "kinetic", { overTime: true }) - hurt(game, a)];
  },
  more: (swarm) => [waveOf({ waves: [[{ alien: "gnawer", count: 20, interval: 1, delay: 0 }]], swarm }, 0)[0].count],
  thaw: (swarm) => held(swarm).map((left) => -left),
  // Beside what every alien of the swarm is faster.
  rush: (swarm) => [walked(swarm, 0.4) / walked(swarm, 1)],
};

test.each(MUTATION_KINDS)("the mutation %s changes what it says, more with every level, and nothing else", (kind) => {
  const def = MUTATIONS[kind];
  for (let level = 1; level <= MAX_MUTATION; level++) {
    const [before, after]: Swarm[] = [level > 1 ? { [kind]: level - 1 } : {}, { [kind]: level }];
    for (const effect of Object.keys(MUTATION) as Effect[]) {
      const [was, is] = [MUTATION[effect](before), MUTATION[effect](after)];
      for (const [i, value] of is.entries()) expect(way(was[i], value), `${effect} ${i} at level ${level}`).toBe(way(0, def[effect] ?? 0));
    }
    for (const type of DAMAGE_TYPES) {
      const taken = (swarm: Swarm) => {
        const { game, aliens: [a] } = field({ swarm }, undefined, ["gnawer", 2]);
        return hurt(game, a, type, { overTime: true });
      };
      expect(way(taken(before), taken(after)), `${type} damage at level ${level}`).toBe(def.resists === type ? -1 : def.weakTo === type ? 1 : 0);
    }
  }
});

const withRelic = (relic?: RelicKind): Partial<Mission> => (relic ? { mods: modsOf([relic]) } : {});
/** Damage and acid of every tower with a damage type. */
const powerOf = (type: DamageType) => (relic?: RelicKind) =>
  TOWER_KINDS.filter((kind) => TOWERS[kind].type === type).flatMap((kind) => {
    const { damage: hit, attack: sort } = towerStats(withRelic(relic), { kind, level: 1 });
    return "dps" in sort ? [hit, sort.dps] : [hit];
  });
/** What aliens resistant to a tower lose to its hits. */
const through = (over: Partial<Mission>, x?: number) => {
  const { game, tower, aliens: [a] } = field({ swarm: { plating: 3 }, ...over }, { kind: "railgun", x }, ["gnawer", 5]);
  return hurt(game, a, "kinetic", { source: tower.id });
};
/** The ore of a drill in some seconds, from a deposit as it is or an empty one. */
function drilled(relic?: RelicKind, empty = false) {
  const { game } = field(withRelic(relic));
  expect(game.command({ type: "drill", x: cellOf("deposit"), y: 0 }).ok).toBe(true);
  if (empty) game.state.deposits[0].left = 0;
  run(game, 30);
  return game.state.mined;
}
/** The core after an alien has reached it. */
function reached(relic: RelicKind | undefined, core: number, who: AlienKind = "gnawer") {
  const { game } = field({ core, ...withRelic(relic) }, undefined, [who, pathLength(map) - 0.001]);
  game.tick();
  return game.state.core;
}
/** The ore for killing an alien, by a tower on a cell or by nobody. */
function paid(relic?: RelicKind, x?: number) {
  const { game, tower, aliens: [a] } = field(withRelic(relic), x === undefined ? undefined : { kind: "railgun", x }, ["bulwark", 5]);
  damage(game, a, { amount: 1e9, type: "kinetic", source: tower?.id ?? 0 });
  return game.state.income.kills;
}
const camp = onPaper(homeRun(5), (r) => r.phase === "camp");

/** What the player gains from a relic: each of these is more with it than without. */
const GAIN: Record<RelicKind, (relic?: RelicKind) => number[]> = {
  tungsten: powerOf("kinetic"),
  thermite: powerOf("thermal"),
  capacitor: powerOf("shock"),
  catalyst: powerOf("acid"),
  optics: (relic) => TOWER_KINDS.map((kind) => towerStats(withRelic(relic), { kind, level: 1 }).range),
  prefab: (relic) => TOWER_KINDS.flatMap((kind) => [-buildPrice(withRelic(relic), kind), -towerStats(withRelic(relic), { kind, level: 2 }).cost]),
  bits: (relic) => [drilled(relic), field(withRelic(relic)).game.state.deposits[0].total],
  hull: (relic) => {
    const { game } = field(withRelic(relic));
    game.command({ type: "drill", x: cellOf("deposit"), y: 0 });
    return [game.state.drills[0].hp];
  },
  supply: (relic) => {
    const { game } = field(withRelic(relic));
    game.state.spawns = [];
    game.tick();
    return [game.state.ore];
  },
  stockpile: (relic) => [missionOf(choose({ ...homeRun(5), relics: relic ? [relic] : [] }, 0)).ore],
  salvage: (relic) => {
    const { game, tower } = field(withRelic(relic), { kind: "railgun" });
    game.command({ type: "sell", id: tower.id });
    return [game.state.ore];
  },
  bulkhead: (relic) => {
    const run: Run = { ...onPaper(homeRun(5), (r) => r.phase === "reward"), core: 5, offers: ["bulkhead", "optics"] };
    const { core, maxCore } = takeRelic(run, relic ?? "optics");
    return [core, maxCore];
  },
  overcharger: (relic) => {
    const { game } = field({ toughness: 500, ...withRelic(relic) }, { kind: "railgun" }, ["bulwark", PLACE]);
    run(game, 6);
    return [game.drain().filter((e) => e.type === "rail").length];
  },
  crew: (relic) => [Number(canGather(repair({ ...camp, core: 5, relics: relic ? [relic] : [] })))],
  ground: (relic) => {
    const at = (cell: CellKind) => towerStats({ map, ...withRelic(relic) }, { kind: "railgun", level: 1, x: cellOf(cell), y: 0 });
    const ice = field(withRelic(relic), { kind: "railgun", x: cellOf("ice") }, ["gnawer", 5]);
    infect(ice.game.mission, ice.tower, ice.aliens[0]);
    expect(at("vent").interval).toBeGreaterThan(0);
    return [at("raised").range, 1 / at("vent").interval, chillOf(ice.aliens[0].slow!.factor), paid(relic, cellOf("ruin"))];
  },
  chain: (relic) => {
    const { game, aliens: [first, next] } = field(withRelic(relic), undefined, ["bulwark", 5], ["bulwark", 5.4]);
    damage(game, first, { amount: 1e9, type: "kinetic", source: 0 });
    return [next.maxHp - next.hp];
  },
  bore: (relic) => [drilled(relic, true)],
  kindred: (relic) => [through({ hybrids: { railgun: "spore" }, ...withRelic(relic) })],
  light: (relic) => [reached(relic, 1)],
  freeze: (relic) => {
    const { game, aliens: [a] } = field(withRelic(relic), undefined, ["gnawer", 5]);
    a.slow = { factor: 0.5, left: 9 };
    return [hurt(game, a)];
  },
  veterans: (relic) => {
    const { tower: { level, kind, spent } } = field(withRelic(relic), { kind: "railgun" });
    const full = TOWERS[kind].levels.slice(0, level).reduce((sum, l) => sum + l.cost, 0);
    return [level, full - spent];
  },
  bypass: (relic) => [through(withRelic(relic), cellOf("raised"))],
  finisher: (relic) => {
    const { game, aliens: [a] } = field(withRelic(relic), undefined, ["gnawer", 5]);
    a.hp = a.maxHp * 0.1;
    damage(game, a, { amount: 1, type: "kinetic", source: 0 });
    return [-a.hp];
  },
  barrier: (relic) => [reached(relic, 50)],
  bounty: (relic) => [paid(relic)],
};

test.each(Object.keys(RELICS) as RelicKind[])("the relic %s gives what it says", (relic) => {
  const [without, having] = [GAIN[relic](), GAIN[relic](relic)];
  expect(without.length).toBeGreaterThan(0);
  for (const [i, gain] of having.entries()) expect(gain, `value ${i}`).toBeGreaterThan(without[i]);
});

test("a relic for one damage type leaves the others alone", () => {
  for (const [relic, own] of [["tungsten", "kinetic"], ["thermite", "thermal"], ["capacitor", "shock"], ["catalyst", "acid"]] as const)
    for (const type of DAMAGE_TYPES) if (type !== own) expect(powerOf(type)(relic), `${relic} on ${type}`).toEqual(powerOf(type)());
});

test("a Finishing Shot and a Core Shield do nothing against bosses", () => {
  const { game, aliens: [weak] } = field(withRelic("finisher"), undefined, ["matriarch", 5]);
  weak.hp = weak.maxHp * 0.1;
  damage(game, weak, { amount: 1, type: "kinetic", source: 0, overTime: true });
  expect(weak.hp).toBeGreaterThan(0);
  expect(reached("barrier", 50, "matriarch")).toBeLessThan(50);
});

test("bosses are slowed and stunned, but less than others", () => {
  const [gnawer, boss] = (["gnawer", "matriarch"] as const).map((who) => {
    const cold = field({}, { kind: "cryo" }, [who, PLACE]);
    attack(cold.game, STEP);
    const nerve = field({ hybrids: { railgun: "synapse" } }, { kind: "railgun" }, [who, PLACE]);
    infect(nerve.game.mission, { ...nerve.tower, charged: true }, nerve.aliens[0]);
    return [chillOf(cold.aliens[0].slow!.factor), nerve.aliens[0].stun!.left];
  });
  for (const [i, left] of boss.entries()) {
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(gnawer[i]);
  }
});
