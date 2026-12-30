import { expect, test } from "vitest";
import { PLACES } from "../content/races";
import { modsOf } from "../content/relics";
import { TOWERS } from "../content/towers";
import { spawn } from "./aliens";
import { Game, STEP } from "./game";
import { pathLength } from "./path";
import type { AlienKind, Mission, TowerKind } from "./types";

const { map } = PLACES["hollow-reach"];
const mission: Mission = { id: "t", name: "t", map, ore: 1e5, core: 20, hpGrowth: 0, waves: [[{ alien: "bulwark", count: 1, interval: 0, delay: 1e4 }], []], builder: "trapper" };
/** A running wave with one tower beside the path and aliens at a distance from the nest. */
function field(kind: TowerKind, aliens: [AlienKind, number][] = [], over: Partial<Mission> = {}) {
  const game = new Game({ ...mission, ...over });
  const spot = map.cells
    .flatMap((c, i) => (c === "build" ? [{ x: i % map.width, y: Math.floor(i / map.width) }] : []))
    .find((p) => map.path.slice(6).some((q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1))!;
  expect(game.command({ type: "build", tower: kind, ...spot })).toMatchObject({ ok: true });
  game.command({ type: "wave" });
  const near = map.path.findIndex((q, i) => i >= 6 && Math.abs(spot.x - q.x) + Math.abs(spot.y - q.y) === 1);
  const all = aliens.map(([a, off]) => spawn(game, a, near + off));
  return { game, near, all, run: (seconds: number) => { for (let i = 0; i < seconds / STEP; i++) game.tick(); } };
}

test("a blade cuts the aliens behind its target, each once, until it breaks", () => {
  const row: [AlienKind, number][] = [0, -0.3, -0.6, -0.9, -1.2].map((d) => ["bulwark", d]);
  const { game, all, run } = field("saw", row);
  const { attack } = TOWERS.saw.levels[0];
  run(1);
  const cut = all.filter((a) => a.hp < a.maxHp);
  expect(cut).toHaveLength(attack.kind === "saw" ? attack.count : 0);
  expect(new Set(cut.map((a) => a.hp)).size).toBe(1);
  expect(game.state.traps).toEqual([]);
});

test("mines pile up to their limit, stay for the next wave, go off under walkers and leave with their tower", () => {
  const { game, near, run } = field("minelayer");
  run(30);
  const { attack, damage } = TOWERS.minelayer.levels[0];
  const { traps } = game.state;
  expect(traps).toHaveLength(attack.kind === "mines" ? attack.count : 0);
  for (const t of traps) expect(traps.every((o) => o === t || Math.abs(o.distance - t.distance) > 0.4)).toBe(true);
  spawn(game, "drifter", near - 1);
  run(1);
  expect(game.state.traps.length).toBe(traps.length);
  const [walker] = [spawn(game, "bulwark", Math.min(...traps.map((t) => t.distance)) - 0.4)];
  run(1);
  expect(walker.hp).toBeLessThan(walker.maxHp);
  expect(walker.maxHp - walker.hp).toBeLessThan(damage * 3);
  game.state.aliens = [];
  game.state.spawns = [];
  const left = game.state.traps.length;
  game.tick();
  expect(game.state.status).toBe("ready");
  expect(game.state.traps).toHaveLength(left);
  game.command({ type: "sell", id: game.state.towers[0].id });
  expect(game.state.traps).toEqual([]);
});

test("a gate empties its charges quickly and is full again for the next wave", () => {
  const { game, all: [boss], run } = field("gate", [["matriarch", -0.5]]);
  const { attack, interval } = TOWERS.gate.levels[0];
  const count = attack.kind === "gate" ? attack.count : 0;
  run(count * 0.25);
  const tower = game.state.towers[0];
  expect(boss.hp).toBeLessThan(boss.maxHp);
  expect(tower.charge!.left).toBeLessThan(count / 2);
  game.state.aliens = [];
  run(interval * 2);
  expect(tower.charge!.left).toBeGreaterThan(0);
  game.state.spawns = [];
  run(STEP);
  expect(tower.charge).toBeUndefined();
});

test("a shot repeated by a relic costs a gate no charge", () => {
  const hits = (over: Partial<Mission>) => {
    const { game, run } = field("gate", [["matriarch", -0.5]], over);
    run(0.1);
    return { left: game.state.towers[0].charge!.left, dealt: game.state.towers[0].damageDealt };
  };
  const [once, twice] = [hits({}), hits({ mods: { ...modsOf([]), twice: 1 } })];
  expect(twice.left).toBe(once.left);
  expect(twice.dealt).toBeCloseTo(once.dealt * 2);
});

test("a cloud burns whoever walks through, and nobody after it is gone", () => {
  const { game, all: [a], run } = field("vent", [["bulwark", -0.5]]);
  run(0.5);
  expect(a.acid).toBeDefined();
  expect(game.state.traps.some((t) => t.kind === "cloud")).toBe(true);
  game.state.towers = [];
  run(8);
  expect(game.state.traps).toEqual([]);
  expect(a.acid).toBeUndefined();
});

test("a harpooned flyer can be hit by ground towers until it is up again", () => {
  const { game, all: [flyer], run } = field("harpoon", [["emberwing", -1]], { toughness: 50 });
  run(0.2);
  expect(flyer.down).toBeDefined();
  game.state.towers[0].kind = "saw";
  game.state.towers[0].cooldown = 0;
  const { hp } = flyer;
  run(1);
  expect(flyer.hp).toBeLessThan(hp);
  run(2);
  expect(flyer.down).toBeUndefined();
});

test("gravity drags an alien back, but never holds it for ever; bosses hardly move", () => {
  const { all: [a, boss], run } = field("gravity", [["bulwark", 0.3], ["matriarch", 0.3]]);
  const [from, far] = [a.distance, boss.distance];
  run(0.4);
  expect(from - a.distance).toBeGreaterThan(0.5);
  expect(far - boss.distance).toBeLessThan((from - a.distance) / 2);
  expect(a.slow?.expose).toBeGreaterThan(0);
  const back = a.distance;
  run(2);
  expect(a.distance).toBeGreaterThan(back);
  expect(a.drag!.until).toBeGreaterThan(from);
  run(120);
  expect(a.distance).toBeGreaterThan(pathLength(map) - 0.1);
});

test("a mission refuses the towers of another builder", () => {
  const game = new Game(mission);
  const at = game.mission.map.cells.findIndex((c) => c === "build");
  expect(game.command({ type: "build", tower: "railgun", x: at % map.width, y: Math.floor(at / map.width) })).toEqual({ ok: false, reason: "not-yours" });
});

test("a gate under fire makes a charge in every interval, whatever the pause between two shocks", () => {
  const { game, run } = field("gate");
  const { interval } = TOWERS.gate.levels[0];
  const shocks = (seconds: number) => {
    const before = game.state.towers[0].damageDealt;
    for (let i = 0; i < seconds / STEP; i++) {
      // Somebody new in the gate all the time.
      game.state.aliens = [];
      spawn(game, "bulwark", spot);
      game.tick();
      hits += Number(game.state.aliens.some((a) => a.hp < a.maxHp));
    }
    return game.state.towers[0].damageDealt - before;
  };
  let hits = 0;
  const spot = map.path.findIndex((q, i) => i >= 6 && Math.abs(game.state.towers[0].x - q.x) + Math.abs(game.state.towers[0].y - q.y) === 1);
  run(STEP);
  shocks(20);
  hits = 0;
  shocks(interval * 20);
  expect(Math.abs(hits - 20)).toBeLessThanOrEqual(1);
});

test("a short net never cuts a longer one short", () => {
  // The harpoon aims at the one in the air and catches its neighbour, too.
  const { all: [flyer, caught], run } = field("harpoon", [["drifter", 0], ["drifter", 0]]);
  caught.down = { left: 60, time: 60 };
  for (const a of [flyer, caught]) a.hp = a.maxHp = 1e6;
  run(0.5);
  expect(flyer.down).toBeDefined();
  expect(caught.hp).toBeLessThan(caught.maxHp);
  expect(caught.down!.left).toBeGreaterThan(50);
});
