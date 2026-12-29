import { expect, test } from "vitest";
import { ALIENS } from "../content/aliens";
import { parseMap } from "../content/maps";
import { builderOf } from "../content/builders";
import { kindsIn } from "../content/race";
import { modsOf } from "../content/relics";
import { moveAliens } from "./move";
import { layerOf, phaseOf } from "./alien";
import { hardshipOf, rangeNow, linkedTo, settle, spawn } from "./aliens";
import { damage } from "./combat";
import { attack } from "./fire";
import { Game, STEP } from "./game";
import { hold } from "./mutation";
import { dist, pointAt } from "./path";
import { statsOf } from "./stats";
import type { Alien, AlienKind, RelicKind, TowerKind } from "./types";

const map = parseMap("t", "T", "................i....r.\nN=====================C\n.......................");
function field(tower: TowerKind | undefined, at: { x: number; y: number }, ...aliens: [AlienKind, number][]) {
  const game = new Game({ id: "t", name: "T", map, ore: 5000, core: 50, hpGrowth: 0, builder: tower && builderOf(tower), waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 9999 }]] });
  if (tower) game.command({ type: "build", tower, ...at });
  game.command({ type: "wave" });
  return { game, aliens: aliens.map(([kind, d]) => spawn(game, kind, d)), tower: game.state.towers[0] };
}
const hurt = (game: Game, alien: Alien, amount: number, over = {}) => {
  const before = alien.hp;
  damage(game, alien, { amount, type: "kinetic", source: 0, ...over });
  return before - alien.hp;
};
const run = (game: Game, seconds: number, step = () => {}) => {
  for (let i = 0; i < seconds / STEP; i++) (step(), game.tick());
};
const BESIDE = { x: 5, y: 0 };

test("a Revenant freezes at its first death, is out of reach there, and dies for good the second time", () => {
  const { game, aliens: [dead] } = field(undefined, BESIDE, ["revenant", 5]);
  const { share, time } = ALIENS.revenant.rises!;
  hurt(game, dead, 1e4);
  expect(dead.hp).toBeCloseTo(dead.maxHp * share);
  expect(hurt(game, dead, 1e4)).toBe(0);
  const from = dead.distance;
  run(game, time - 0.1);
  expect(dead.distance).toBe(from);
  run(game, 0.3);
  expect(dead.distance).toBeGreaterThan(from);
  game.drain();
  hurt(game, dead, 1e4);
  expect(dead.hp).toBe(0);
  expect(game.drain().filter((e) => e.type === "death" && e.alien === dead.id)).toHaveLength(1);
});

test("an Ice Stalker leaps once when it is hurt", () => {
  const { game, aliens: [cat, calm] } = field(undefined, BESIDE, ["stalker", 3], ["stalker", 3]);
  hurt(game, cat, cat.maxHp * (1 - ALIENS.stalker.leap!.below) + 40);
  run(game, 1);
  const lead = cat.distance - calm.distance;
  expect(lead).toBeGreaterThan(ALIENS.stalker.leap!.cells * 0.6);
  run(game, 2);
  expect(cat.distance - calm.distance).toBeCloseTo(lead, 1);
});

test("callers hamper only towers in their reach, and only while they live", () => {
  for (const [kind, what] of [["rimecaller", "cold"], ["dustcaller", "dust"]] as const) {
    const { game, tower, aliens: [caller] } = field("railgun", BESIDE, [kind, 5]);
    expect(hardshipOf(game, tower)[what]).toBe(ALIENS[kind].aura!.share);
    caller.distance = 15;
    expect(hardshipOf(game, tower)[what]).toBe(0);
    caller.distance = 5;
    caller.hp = 0;
    expect(hardshipOf(game, tower)[what]).toBe(0);
  }
});

test("cold makes a tower fire slower, dust shortens its reach", () => {
  const shots = (caller?: AlienKind) => {
    const { game, aliens: [target] } = field("railgun", BESIDE, ["glacier", 5], ...(caller ? [[caller, 5.5] as [AlienKind, number]] : []));
    target.hp = target.maxHp = 1e6;
    let count = 0;
    for (let i = 0; i < 12 / STEP; i++) {
      target.distance = 5;
      if (game.state.aliens[1]) game.state.aliens[1].distance = 5.5;
      attack(game, STEP);
      count += game.drain().filter((e) => e.type === "rail").length;
    }
    return count;
  };
  expect(shots("rimecaller")).toBeLessThan(shots());
  // Far down the range a tower reaches only without dust.
  const far = (caller: boolean) => {
    const { game } = field("railgun", BESIDE, ["skitter", 7.7], ...(caller ? [["dustcaller", 5] as [AlienKind, number]] : []));
    if (caller) game.state.aliens[1].hp = 1e6;
    attack(game, STEP);
    return game.drain().some((e) => e.type === "rail" && e.hits.includes(game.state.aliens[0].id));
  };
  expect([far(false), far(true)]).toEqual([true, false]);
});

test("the range a player is shown under dust is the one the tower has", () => {
  const { game, tower, aliens: [target, caller] } = field("railgun", BESIDE, ["skitter", 7.7], ["dustcaller", 5]);
  const full = statsOf(game, tower).range;
  expect(rangeNow(game, tower)).toBeCloseTo(full * (1 - ALIENS.dustcaller.aura!.share));
  caller.hp = 0;
  expect(rangeNow(game, tower)).toBe(full);
  caller.hp = 1e6;
  for (target.distance = 5; target.distance < 9; target.distance += 0.05) {
    tower.cooldown = 0;
    game.drain();
    attack(game, STEP);
    const hit = game.drain().some((e) => e.type === "rail" && e.hits[0] === target.id);
    if (hit) expect(dist(tower, pointAt(game.mission.map, target.distance))).toBeLessThanOrEqual(rangeNow(game, tower));
  }
});

test("offspring belongs to the wave of its parent, also when the next one was called early", () => {
  const born = (last: number) => {
    const { game, aliens: [parent] } = field(undefined, BESIDE, ["carrier", 5]);
    game.mission.hpGrowth = 0.3;
    game.state.wave = last;
    hurt(game, parent, 1e6);
    return game.state.aliens.filter((a) => a.kind === ALIENS.carrier.split!.alien).map((a) => [a.wave, a.maxHp]);
  };
  expect(born(1).length).toBeGreaterThan(0);
  expect(born(4)).toEqual(born(1));
});

test("a Frostwing's death chills towers nearby for a while", () => {
  const { game, tower, aliens: [bird] } = field("railgun", BESIDE, ["frostwing", 5]);
  hurt(game, bird, 1e4);
  expect(hardshipOf(game, tower).cold).toBe(ALIENS.frostwing.remains!.share);
  run(game, ALIENS.frostwing.remains!.time + 0.2);
  expect(hardshipOf(game, tower).cold).toBe(0);
});

test("armor that breaks, armor that grows, and a limit per hit", () => {
  const { game, aliens: [ice, bone, stone] } = field(undefined, BESIDE, ["glacier", 5], ["boneguard", 5], ["scarab", 5]);
  const first = (a: Alien) => hurt(game, a, 40);
  const [iceBefore, boneBefore] = [first(ice), first(bone)];
  ice.hp = ice.maxHp * 0.4;
  bone.hp = bone.maxHp * 0.4;
  expect(first(ice)).toBeGreaterThan(iceBefore);
  expect(first(bone)).toBeLessThan(boneBefore);
  expect(hurt(game, stone, 1e5)).toBeCloseTo(stone.maxHp * ALIENS.scarab.cap!);
});

test("a Locust flies part of its way", () => {
  const { period, above } = ALIENS.locust.glide!;
  const at = (distance: number) => layerOf({ kind: "locust", distance });
  expect([at(0.5), at(period - above / 2), at(period + 0.5)]).toEqual(["ground", "air", "ground"]);
});

test("a Skimmer is fast until something hits it", () => {
  const { game, aliens: [one, two] } = field(undefined, BESIDE, ["skimmer", 2], ["skimmer", 2]);
  hurt(game, two, 1);
  moveAliens(game, STEP);
  expect(one.distance).toBeGreaterThan(two.distance);
  two.hp = two.maxHp;
  const [a, b] = [one.distance, two.distance];
  moveAliens(game, STEP);
  expect(one.distance - a).toBeGreaterThan(two.distance - b);
});

test("a weaker slow never takes away the extra damage of another", () => {
  const { game, aliens: [a] } = field(undefined, BESIDE, ["glacier", 5]);
  hold(game.mission, a, { factor: 0.7, duration: 1, expose: 0.2 });
  hold(game.mission, a, { factor: 0.5, duration: 1, expose: 0 });
  expect(a.slow).toMatchObject({ factor: 0.5, expose: 0.2 });
});

test("hits from an ice cell slow, kills from a ruin pay more", () => {
  const cell = (x: number, alien: AlienKind) => {
    const { game, aliens: [a] } = field("railgun", { x, y: 0 }, [alien, x]);
    if (alien === "larva") a.hp = 1;
    const ore = game.state.ore;
    attack(game, STEP);
      return { slowed: !!a.slow, paid: game.state.ore - ore, alive: a.hp > 0 };
  };
  expect(cell(16, "glacier").slowed).toBe(true);
  expect(cell(12, "glacier").slowed).toBe(false);
  const [plain, ruin] = [cell(12, "larva"), cell(21, "larva")];
  expect(plain.alive || ruin.alive).toBe(false);
  expect(ruin.paid).toBeGreaterThan(plain.paid);
});

test("the waves of a mission name everyone who can show up", () => {
  expect(kindsIn([[{ alien: "warden", count: 1, interval: 1, delay: 0 }]]).sort()).toEqual(["frostling", "frostwing", "revenant", "warden"]);
  expect(kindsIn([[{ alien: "carrier", count: 1, interval: 1, delay: 0 }]])).toContain(ALIENS.carrier.split!.alien);
});

test("an alien dies once, even when a neighbour dies of its share and bursts onto it", () => {
  for (const relics of [[], ["chain"]] as RelicKind[][]) {
    const { game, aliens: [, carrier, larva] } = field(undefined, BESIDE, ["binder", 5], ["carrier", 5.1], ["larva", 5.2]);
    game.mission.mods = modsOf(relics);
    carrier.hp = 20;
    larva.hp = 1;
    larva.maxHp = 400;
    if (!relics.length) larva.spores = { share: 2, radius: 1.1, left: 4, source: 0 };
    game.drain();
    const { ore } = game.state;
    hurt(game, carrier, 10);
    const deaths = game.drain().filter((e) => e.type === "death");
    const dead = deaths.map((e) => e.alien);
    expect(dead).toEqual(expect.arrayContaining([carrier.id, larva.id]));
    expect(new Set(dead).size).toBe(dead.length);
    expect(game.state.ore - ore).toBe(deaths.reduce((sum, e) => sum + e.bounty, 0));
    expect(game.state.aliens.filter((a) => a.kind === ALIENS.carrier.split!.alien)).toHaveLength(ALIENS.carrier.split!.count);
  }
});

test("a boss that regenerates never falls back into the phase before", () => {
  for (const kind of (Object.keys(ALIENS) as AlienKind[]).filter((k) => ALIENS[k].phases)) {
    const { phases } = ALIENS[kind];
    const { game, aliens: [boss] } = field(undefined, BESIDE, [kind, 2]);
    game.mission.swarm = { regrowth: 3 };
    boss.hp = boss.maxHp;
    const seen: number[] = [];
    for (let i = 1; i < phases!.length; i++) {
      // Just past the threshold, then time to regenerate and a scratch, again and again.
      boss.hp = boss.maxHp * phases![i].below + 1;
      for (let n = 0; n < 10; n++) {
        boss.crust = undefined;
        damage(game, boss, { amount: 20, type: "kinetic", source: 0, overTime: true });
        expect(phaseOf(boss), kind).toBe(phases![i]);
        boss.distance = 2;
        run(game, 1);
        expect(phaseOf(boss), kind).toBe(phases![i]);
      }
      seen.push(...game.drain().flatMap((e) => (e.type === "phase" ? [e.phase] : [])));
    }
    expect(seen).toEqual([2, 3]);
  }
});

test("a Binder finds the same neighbours in the middle of a tick as at any other time", () => {
  const { game, aliens } = field(undefined, BESIDE, ["binder", 4], ["ravager", 4.4], ["binder", 5], ["carrier", 5.1], ["shade", 6], ["ravager", 9]);
  const links = () => game.state.aliens.map((a) => linkedTo(game, a).others.map((o) => o.id));
  const free = links();
  expect(free.flat().length).toBeGreaterThan(0);
  settle(game);
  expect(links()).toEqual(free);
  // Whoever dies or is born after that counts at once.
  damage(game, aliens[3], { amount: 1e6, type: "acid", source: 0, overTime: true, shared: true });
  damage(game, aliens[0], { amount: 1e6, type: "acid", source: 0, overTime: true });
  const settled = links();
  game.state.aliens = [...game.state.aliens];
  expect(settled).toEqual(links());
  expect(settled.flat()).toContain(game.state.aliens.at(-1)!.id);
  expect(settled.flat()).not.toContain(aliens[3].id);
});
