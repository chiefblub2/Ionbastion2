import { expect, test } from "vitest";
import { ALIENS } from "../content/aliens";
import { parseMap } from "../content/maps";
import { MISSIONS } from "../content/missions";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { armorOf, isBelow, phaseOf, spawn } from "./aliens";
import { attack, damage, tickAcid, towerStats } from "./combat";
import { Game, STEP } from "./game";
import type { AlienKind, TowerKind } from "./types";

const map = parseMap("t", "T", "...............\nN=============C\n...............");
/** A running wave with one tower beside cell 5 and the given aliens standing on the path. */
function field(tower: TowerKind | undefined, ...aliens: [AlienKind, number][]) {
  const game = new Game({ id: "t", name: "T", map, ore: 5000, core: 50, hpGrowth: 0, waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 9999 }]] });
  if (tower) game.command({ type: "build", tower, x: 5, y: 0 });
  game.command({ type: "wave" });
  return { game, aliens: aliens.map(([kind, at]) => spawn(game, kind, at)), tower: game.state.towers[0] };
}
const run = (game: Game, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) game.tick();
};

test("towers hit only the layers they can reach", () => {
  for (const kind of TOWER_KINDS) {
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

test("every alien appears in the act, and the boss comes last", () => {
  const seen = new Set(MISSIONS.flatMap((m) => m.waves.flat().map((g) => g.alien)));
  expect([...seen].sort()).toEqual(Object.keys(ALIENS).sort());
  const bosses = MISSIONS.flatMap((m, i) => m.waves.flatMap((w, j) => w.filter((g) => ALIENS[g.alien].phases).map(() => [i, j])));
  expect(bosses).toEqual([[MISSIONS.length - 1, MISSIONS.at(-1)!.waves.length - 1]]);
});

test("a tower on a heat vent fires faster, and only that", () => {
  const vents = parseMap("v", "V", "v^.\nN=C\n...");
  const at = (x: number) => towerStats({ map: vents }, { kind: "railgun", level: 1, x, y: 0 });
  expect(at(0).interval).toBeLessThan(at(2).interval);
  expect({ ...at(0), interval: 0 }).toEqual({ ...at(2), interval: 0 });
  expect(at(1).range).toBeGreaterThan(at(0).range);
});
