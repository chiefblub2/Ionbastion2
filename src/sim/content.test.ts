import { HOMES, RACE_IDS, stagesOf } from "../content/races";
import { expect, test } from "vitest";
import { ALIENS } from "../content/aliens";
import { parseMap } from "../content/maps";
import { DRILL } from "../content/economy";
import { modsOf } from "../content/relics";
import { builderOf } from "../content/builders";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { towerStats } from "./stats";
import { armorOf, isBelow, phaseOf } from "./alien";
import { spawn } from "./aliens";
import { damage, tickAcid } from "./combat";
import { attack } from "./fire";
import { Game, STEP } from "./game";
import { waveOf } from "./mutation";
import type { Alien, AlienKind, Mission, RelicKind, TowerKind } from "./types";

const map = parseMap("t", "T", "...............\nN=============C\n...............");
/** A running wave with one tower beside cell 5 and the given aliens standing on the path. */
function field(tower: TowerKind | undefined, ...aliens: [AlienKind, number][]) {
  const game = new Game({ id: "t", name: "T", map, ore: 5000, core: 50, hpGrowth: 0, builder: tower && builderOf(tower), waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 9999 }]] });
  if (tower) game.command({ type: "build", tower, x: 5, y: 0 });
  game.command({ type: "wave" });
  return { game, aliens: aliens.map(([kind, at]) => spawn(game, kind, at)), tower: game.state.towers[0] };
}
const run = (game: Game, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) game.tick();
};

test("towers hit only the layers they can reach", () => {
  // Mines are laid without a target, robots are built without one.
  for (const kind of TOWER_KINDS.filter((k) => TOWERS[k].levels[0].attack.kind !== "mines" && !("robots" in TOWERS[k].levels[0].attack))) {
    for (const alien of ["skitter", "drifter"] as const) {
      const { game, tower } = field(kind, [alien, 4]);
      attack(game, STEP);
      expect(tower.cooldown > 0, `${kind} at ${alien}`).toBe(TOWERS[kind].targets.includes(ALIENS[alien].layer));
    }
  }
});

test("armor softens hits but never stops them, acid ignores and halves it", () => {
  const { game, aliens: [bulwark] } = field(undefined, ["bulwark", 4]);
  const hit = (amount: number, overTime = false) => {
    const before = bulwark.hp;
    damage(game, bulwark, { amount, type: "kinetic", source: 0, overTime });
    return before - bulwark.hp;
  };
  expect(hit(20)).toBe(20 - armorOf(bulwark));
  expect(hit(1)).toBeGreaterThan(0);
  expect(hit(5, true)).toBe(5);
  const full = armorOf(bulwark);
  bulwark.acid = { dps: 1, left: 1, source: 0 };
  expect(armorOf(bulwark)).toBe(full / 2);
});

test("acid deals its whole damage over time and credits the tower", () => {
  const { game, aliens: [target], tower } = field("acid", ["bulwark", 4]);
  target.acid = { dps: 10, left: 2, source: tower.id };
  for (let i = 0; i < 90; i++) tickAcid(game, STEP);
  expect(target.maxHp - target.hp).toBeCloseTo(20);
  expect(target.acid).toBeUndefined();
  expect(tower.damageDealt).toBeCloseTo(20);
  expect(game.state.dealt.acid).toBeCloseTo(20);
});

test("lightning jumps to neighbours and fades", () => {
  const { game, aliens } = field("arc", ["bulwark", 5], ["gnawer", 4.5], ["gnawer", 4], ["gnawer", 0]);
  attack(game, STEP);
  const [, near, next, far] = aliens.map((a) => a.maxHp - a.hp);
  expect(near).toBeGreaterThan(next);
  expect(next).toBeGreaterThan(0);
  expect(far).toBe(0);
});

test("cryo slows, and the slow runs out", () => {
  const { game, aliens: [slowed] } = field("cryo", ["bulwark", 4.5]);
  run(game, 0.2);
  const pace = slowed.pace;
  expect(pace).toBeLessThan(1);
  game.command({ type: "sell", id: game.state.towers[0].id });
  run(game, 3);
  expect(slowed.pace).toBe(1);
});

test("a burst broodsac leaves mites behind", () => {
  const { game, aliens: [sac] } = field(undefined, ["broodsac", 4]);
  damage(game, sac, { amount: 1e6, type: "thermal", source: 0 });
  expect(game.state.aliens.filter((a) => a.kind === "mite")).toHaveLength(ALIENS.broodsac.split!.count);
});

test("menders heal others but not themselves", () => {
  const { game, aliens: [mender, hurt] } = field(undefined, ["mender", 4], ["gnawer", 4.3]);
  mender.hp = hurt.hp = 50;
  run(game, 1.5);
  expect(hurt.hp).toBeGreaterThan(50);
  expect(mender.hp).toBe(50);
});

test("a burrower underground cannot be targeted", () => {
  const { game, aliens: [worm], tower } = field("railgun", ["burrower", 5]);
  expect(isBelow(worm)).toBe(true);
  attack(game, STEP);
  expect(tower.cooldown).toBe(0);
  worm.distance = 3;
  attack(game, STEP);
  expect(tower.cooldown).toBeGreaterThan(0);
});

test("the Matriarch changes phase, lays brood and silences towers", () => {
  const { game, aliens: [boss], tower } = field("railgun", ["matriarch", 1]);
  const first = phaseOf(boss);
  run(game, 8);
  expect(game.state.aliens.length).toBeGreaterThan(1);
  expect(tower.stunned).toBeUndefined();
  damage(game, boss, { amount: boss.maxHp * 0.5, type: "acid", source: 0, overTime: true });
  expect(phaseOf(boss)).not.toBe(first);
  expect(game.drain().some((e) => e.type === "phase")).toBe(true);
  let silenced = false;
  for (let i = 0; i < 300; i++) {
    game.tick();
    silenced ||= !!tower.stunned;
  }
  expect(silenced).toBe(true);
});

test("every alien appears, and each act ends with its boss", () => {
  const missions = RACE_IDS.flatMap((race) => stagesOf(1, race));
  expect([...new Set(missions.flatMap((m) => m.waves.flat().map((g) => g.alien)))].sort()).toEqual(Object.keys(ALIENS).sort());
  for (const missions of RACE_IDS.flatMap((race) => HOMES.map((_, i) => stagesOf(i + 1, race)))) {
    const bosses = missions.flatMap((m, i) => m.waves.flatMap((w, j) => w.filter((g) => ALIENS[g.alien].phases).map(() => [i, j])));
    expect(bosses).toEqual([[missions.length - 1, missions.at(-1)!.waves.length - 1]]);
  }
});

test("a tower on a heat vent fires faster, and only that", () => {
  const vents = parseMap("v", "V", "v^.\nN=C\n...");
  const at = (x: number) => towerStats({ map: vents }, { kind: "railgun", level: 1, x, y: 0 });
  expect(at(0).interval).toBeLessThan(at(2).interval);
  expect({ ...at(0), interval: 0 }).toEqual({ ...at(2), interval: 0 });
  expect(at(1).range).toBeGreaterThan(at(0).range);
});

/** The same field with rules a run brings along. */
function rules(over: Partial<Mission>, tower: TowerKind | undefined, ...aliens: [AlienKind, number][]) {
  const game = new Game({ id: "t", name: "T", map, ore: 5000, core: 50, hpGrowth: 0, waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 9999 }]], ...over });
  if (tower) game.command({ type: "build", tower, x: 5, y: 0 });
  game.command({ type: "wave" });
  return { game, aliens: aliens.map(([kind, at]) => spawn(game, kind, at)), tower: game.state.towers[0] };
}
const relic = (r: RelicKind) => ({ mods: modsOf([r]) });
const hurt = (game: Game, alien: Alien, amount = 10, over = {}) => {
  const before = alien.hp;
  damage(game, alien, { amount, type: "kinetic", source: 0, ...over });
  return before - alien.hp;
};

test("a crust swallows a number of hits, however strong, and keeps acid out", () => {
  const { game, aliens: [back] } = field(undefined, ["slagback", 4]);
  const hits = back.crust!;
  expect(hurt(game, back, 5, { overTime: true })).toBe(0);
  for (let i = 0; i < hits; i++) expect(hurt(game, back, 1e4)).toBe(0);
  expect(hurt(game, back)).toBeGreaterThan(0);
});

test("a Cinderling's death silences nearby towers, cold leaves an Emberwing alone", () => {
  const { game, aliens: [cinder], tower } = field("railgun", ["cinderling", 5]);
  hurt(game, cinder, 1e4);
  expect(tower.stunned).toBeGreaterThan(0);
  const cold = field("cryo", ["emberwing", 5], ["drifter", 5]);
  attack(cold.game, STEP);
  expect(cold.aliens.map((a) => !!a.slow)).toEqual([false, true]);
});

test("an Ashweaver shields its neighbours until it dies, never itself", () => {
  const { game, aliens: [weaver, near, far] } = field(undefined, ["ashweaver", 5], ["gnawer", 5.5], ["gnawer", 11]);
  expect(hurt(game, near)).toBeLessThan(hurt(game, far));
  expect(hurt(game, weaver)).toBe(10);
  hurt(game, weaver, 1e4);
  expect(hurt(game, near)).toBe(10);
});

test("the Pyre Tyrant grows its crust again, dives and burns drills", () => {
  const ore = parseMap("o", "O", "....o..........\nN=============C\n...............");
  const { game, aliens: [boss] } = rules({ map: ore }, "railgun", ["tyrant", 1]);
  game.command({ type: "drill", x: 4, y: 0 });
  const crust = boss.crust!;
  delete boss.crust;
  run(game, ALIENS.tyrant.phases![0].crust!.every + 0.2);
  expect(boss.crust).toBeGreaterThan(crust / 2);
  boss.hp = boss.maxHp * 0.5;
  boss.distance = 5.5;
  expect(isBelow(boss)).toBe(true);
  boss.hp = boss.maxHp * 0.2;
  expect(isBelow(boss)).toBe(false);
  boss.distance = 3;
  const { hp } = game.state.drills[0];
  run(game, ALIENS.tyrant.phases![2].heat!.every);
  expect(game.state.drills[0]?.hp ?? 0).toBeLessThan(hp);
  expect(game.drain().some((e) => e.type === "heat")).toBe(true);
});

test("Carapace armors everyone, Overbrood sends more but weaker aliens and no second boss", () => {
  const { game, aliens: [a] } = rules({ swarm: { carapace: 2 } }, undefined, ["gnawer", 4]);
  expect(hurt(game, a, 20)).toBeLessThan(20);
  const waves = [[{ alien: "gnawer" as const, count: 10, interval: 1, delay: 0 }, { alien: "matriarch" as const, count: 1, interval: 1, delay: 0 }]];
  const [crowd, boss] = waveOf({ waves, swarm: { overbrood: 2 } }, 0);
  expect(crowd.count).toBeGreaterThan(10);
  expect(boss.count).toBe(1);
  expect(rules({ swarm: { overbrood: 1 } }, undefined, ["gnawer", 4]).aliens[0].hp).toBeLessThan(ALIENS.gnawer.hp);
});

test("the top level follows the mission, and every level is better than the last", () => {
  for (const maxLevel of [undefined, 4]) {
    const { game, tower } = rules({ maxLevel }, "railgun");
    let ups = 1;
    while (game.command({ type: "upgrade", id: tower.id }).ok) ups++;
    expect(ups).toBe(maxLevel ?? 3);
  }
  for (const kind of TOWER_KINDS) {
    const { levels } = TOWERS[kind];
    expect(levels).toHaveLength(4);
    for (let i = 1; i < 4; i++) {
      expect(levels[i].range).toBeGreaterThan(levels[i - 1].range);
      expect(levels[i].damage / levels[i].interval).toBeGreaterThanOrEqual(levels[i - 1].damage / levels[i - 1].interval);
    }
  }
});

test("strong relics change the rules they name", () => {
  // Overcharger: more shots in the same time.
  const shots = (over: Partial<Mission>) => {
    const { game } = rules({ toughness: 500, ...over }, "railgun", ["bulwark", 5]);
    run(game, 9);
    return game.drain().filter((e) => e.type === "rail").length;
  };
  expect(shots(relic("overcharger"))).toBeGreaterThan(shots({}));
  // High Ground doubles both kinds of special cell.
  const special = parseMap("v", "V", "v^.\nN=C\n...");
  const at = (x: number, r?: RelicKind) => towerStats({ map: special, mods: r && modsOf([r]) }, { kind: "railgun", level: 1, x, y: 0 });
  expect(at(2).interval - at(0, "ground").interval).toBeCloseTo(2 * (at(2).interval - at(0).interval));
  expect(at(1, "ground").range - at(2).range).toBeCloseTo(2 * (at(1).range - at(2).range));
  // Chain Reaction hurts neighbours, and a neighbour that dies of it sets off nothing more.
  const burst = rules(relic("chain"), undefined, ["bulwark", 5], ["mite", 5.4], ["bulwark", 6.4]);
  hurt(burst.game, burst.aliens[0], 1e4);
  expect(burst.aliens[1].hp).toBeLessThanOrEqual(0);
  expect(burst.aliens[2].hp).toBe(burst.aliens[2].maxHp);
  // Kindred Flesh, Deep Freeze.
  const swarm = { plating: 3 };
  const through = (over: Partial<Mission>) => {
    const { game, aliens: [a], tower } = rules({ swarm, hybrids: { railgun: "spore" }, ...over }, "railgun", ["gnawer", 9]);
    return hurt(game, a, 20, { source: tower.id });
  };
  expect(through(relic("kindred"))).toBeCloseTo(20);
  expect(through({})).toBeLessThan(20);
  const cold = rules(relic("freeze"), undefined, ["gnawer", 4]);
  cold.aliens[0].slow = { factor: 0.5, left: 9 };
  expect(hurt(cold.game, cold.aliens[0])).toBeGreaterThan(10);
  // Veteran Crews.
  const [plain, veteran] = [rules({}, "railgun"), rules(relic("veterans"), "railgun")];
  expect(veteran.tower.level).toBe(plain.tower.level + 1);
  // Dearer than one level, cheaper than both.
  const [one, two] = TOWERS.railgun.levels;
  expect(veteran.tower.spent).toBeGreaterThan(one.cost);
  expect(veteran.tower.spent).toBeLessThan(one.cost + two.cost);
});

test("Deep Bore keeps empty ore deposits going", () => {
  const ore = parseMap("o", "O", "....o....\nN=======C\n.........");
  const mined = (over: Partial<Mission>) => {
    const { game } = rules({ map: ore, ...over }, undefined);
    game.command({ type: "drill", x: 4, y: 0 });
    game.state.deposits[0].left = 0;
    run(game, 20);
    return game.state.mined;
  };
  expect(mined({})).toBe(0);
  expect(mined(relic("bore"))).toBeGreaterThan(0);
});

test("Last Light saves the core once, but not from a boss", () => {
  const { game, aliens: [first, second, late] } = rules({ core: 1, ...relic("light") }, undefined, ["skitter", 13.9], ["skitter", 13.8], ["skitter", 2]);
  run(game, 0.2);
  expect(first.hp).toBe(0);
  expect(game.state).toMatchObject({ core: 1, status: "wave" });
  expect(second.stun?.left).toBeGreaterThan(0);
  expect(late.stun?.left).toBeGreaterThan(0);
  run(game, 9);
  expect(game.state.status).toBe("lost");
  const boss = rules({ core: 5, ...relic("light") }, undefined, ["matriarch", 13.95]);
  run(boss.game, 1);
  expect(boss.game.state.status).toBe("lost");
  // Nor does anyone who arrives right behind it.
  const followed = rules({ core: 5, ...relic("light") }, undefined, ["matriarch", 13.95], ["skitter", 13.95]);
  run(followed.game, 1);
  expect(followed.game.state).toMatchObject({ core: 0, status: "lost" });
});

test("every drill level opens more of its deposit, also an empty one, and only once", () => {
  const ore = parseMap("o", "O", "....o.o..\nN=======C\n.........");
  for (const x of [4, 6]) {
    const { game } = rules({ map: ore, maxLevel: 4 }, undefined);
    const { id } = game.command({ type: "drill", x, y: 0 }) as { id: number };
    const deposit = game.state.deposits.find((d) => d.x === x)!;
    const first = deposit.total;
    deposit.left = 0;
    let total = first;
    while (game.command({ type: "upgrade", id }).ok) {
      expect(deposit.total).toBeGreaterThan(total);
      expect(deposit.left).toBe(deposit.total - first);
      total = deposit.total;
    }
    // Selling and starting over opens nothing twice.
    game.command({ type: "sell", id });
    const again = game.command({ type: "drill", x, y: 0 }) as { id: number };
    while (game.command({ type: "upgrade", id: again.id }).ok);
    expect(deposit.total).toBe(total);
  }
});

test("a better drill never empties its deposit sooner than a new one, and Diamond Bits bring more ore", () => {
  for (let i = 1; i < DRILL.length; i++) expect(DRILL[i].depth / DRILL[i].rate).toBeGreaterThan(0.9);
  const ore = parseMap("o", "O", "....o....\nN=======C\n.........");
  expect(rules({ map: ore, ...relic("bits") }, undefined).game.state.deposits[0].total).toBeGreaterThan(rules({ map: ore }, undefined).game.state.deposits[0].total);
});
