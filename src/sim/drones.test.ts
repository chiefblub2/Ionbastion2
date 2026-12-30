import { expect, test } from "vitest";
import { PLACES } from "../content/races";
import { HYBRIDS } from "../content/genomes";
import { TOWERS } from "../content/towers";
import { spawn } from "./aliens";
import { Game, STEP } from "./game";
import { dist } from "./path";
import type { AlienKind, Graft, Mission, TowerKind } from "./types";

const { map } = PLACES["hollow-reach"];
const mission: Mission = { id: "t", name: "t", map, ore: 1e5, core: 20, hpGrowth: 0, waves: [[{ alien: "bulwark", count: 1, interval: 0, delay: 1e4 }], []], builder: "pilot" };
/** A running wave with one tower beside the path and aliens `off` cells from the place next to it. */
function field(kind: TowerKind, aliens: [AlienKind, number][] = [], over: Partial<Mission> = {}) {
  const game = new Game({ ...mission, ...over });
  const spot = map.cells
    .flatMap((c, i) => (c === "build" ? [{ x: i % map.width, y: Math.floor(i / map.width) }] : []))
    .find((p) => map.path.slice(12).some((q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1))!;
  expect(game.command({ type: "build", tower: kind, ...spot })).toMatchObject({ ok: true });
  game.command({ type: "wave" });
  const near = map.path.findIndex((q, i) => i >= 12 && Math.abs(spot.x - q.x) + Math.abs(spot.y - q.y) === 1);
  const all = aliens.map(([a, off]) => spawn(game, a, near + off));
  return { game, near, all, tower: game.state.towers[0], run: (seconds: number) => { for (let i = 0; i < seconds / STEP; i++) game.tick(); } };
}
const spec = (kind: TowerKind) => TOWERS[kind].levels[0].attack as unknown as { drones: number; count: number; ramp: number; most: number };

test("a tower sends its drones one by one, never more than it has, and they come home when nothing is left", () => {
  const { game, all, run } = field("fighter", [["bulwark", 0]]);
  run(0.1);
  expect(game.state.drones).toHaveLength(1);
  run(1.5);
  expect(game.state.drones).toHaveLength(spec("fighter").drones);
  expect(new Set(game.state.drones.map((d) => d.slot)).size).toBe(spec("fighter").drones);
  expect(all[0].hp).toBeLessThan(all[0].maxHp);
  game.state.aliens = [];
  run(4);
  expect(game.state.drones).toEqual([]);
});

test("drones stay in the range of their tower", () => {
  const { game, tower, run } = field("fighter", [["bulwark", -3], ["skitter", -2], ["gnawer", 0]]);
  for (let i = 0; i < 40; i++) {
    run(0.5);
    for (const d of game.state.drones) expect(dist(d, tower)).toBeLessThan(TOWERS.fighter.levels[0].range + 0.6);
  }
});

test("a bomber drops its bombs towards the nest and hurts a row of aliens", () => {
  const { game, all, run } = field("bomber", [["bulwark", 0], ["bulwark", -0.6], ["bulwark", -1.2]]);
  let bombs = 0;
  for (let i = 0; i < 90; i++) { run(STEP); bombs += game.drain().filter((e) => e.type === "drone").length; }
  expect(bombs).toBe(spec("bomber").count);
  expect(all.every((a) => a.hp < a.maxHp)).toBe(true);
});

test("a Shock Drone keeps its target and hits it harder every time, up to its limit", () => {
  const { game, all, run } = field("shocker", [["gnawer", 0], ["skitter", 0.4]]);
  all[0].hp = all[0].maxHp = 1e5;
  all[0].stun = { left: 1e4, rest: 0 };
  const hits: number[] = [];
  for (let i = 0; i < 400 && hits.length < 16; i++) {
    run(STEP);
    hits.push(...game.drain().flatMap((e) => (e.type === "hit" && e.damage === "shock" ? [(expect(e.alien).toBe(all[0].id), e.amount)] : [])));
  }
  expect(hits[1]).toBeCloseTo(hits[0] * (1 + spec("shocker").ramp));
  expect(Math.max(...hits)).toBeCloseTo(hits[0] * (1 + spec("shocker").most));
});

test("a Spray Drone goes on to whoever has no acid yet", () => {
  const { all, run } = field("sprayer", [["bulwark", 0], ["bulwark", -1.8]]);
  const sprayed = new Set<number>();
  for (let i = 0; i < 30; i++) { run(0.1); for (const a of all) if (a.acid) sprayed.add(a.id); }
  expect(sprayed.size).toBe(2);
});

test("Hunters leave walkers alone, a Tractor Drone slows everyone around its target", () => {
  const hunters = field("hunter", [["bulwark", 0]]);
  hunters.run(1);
  expect(hunters.game.state.drones).toEqual([]);
  const { all, run } = field("tractor", [["bulwark", 0], ["gnawer", -0.4], ["drifter", 0.3]]);
  run(1.5);
  expect(all.every((a) => a.slow)).toBe(true);
});

test("drones leave with their tower, hang still while it is stunned and are home after the wave", () => {
  const { game, tower, run } = field("fighter", [["bulwark", 0]]);
  run(1);
  const [x, y] = [game.state.drones[0].x, game.state.drones[0].y];
  tower.stunned = 0.5;
  run(0.4);
  expect([game.state.drones[0].x, game.state.drones[0].y]).toEqual([x, y]);
  game.command({ type: "sell", id: tower.id });
  expect(game.state.drones).toEqual([]);
  const other = field("fighter", [["bulwark", 0]]);
  other.run(1);
  other.game.state.aliens = [];
  other.game.state.spawns = [];
  other.game.tick();
  expect(other.game.state.drones).toEqual([]);
});

test("the same commands give the same flights", () => {
  const [a, b] = [0, 1].map(() => {
    const f = field("sprayer", [["gnawer", 0], ["skitter", -1], ["bulwark", -2]]);
    f.run(6);
    return f.game.hash();
  });
  expect(a).toBe(b);
});

test("only every so many bombs stun, however many are in the air", () => {
  const { game, run } = field("bomber", [["bulwark", 0], ["bulwark", -1]], { hybrids: { bomber: "synapse" } });
  game.command({ type: "upgrade", id: game.state.towers[0].id });
  game.command({ type: "upgrade", id: game.state.towers[0].id });
  for (const a of game.state.aliens) a.hp = a.maxHp = 1e7;
  const seen = new Map<number, boolean>();
  for (let i = 0; i < 40 / STEP; i++) {
    run(STEP);
    for (const s of game.state.shells) {
      // What a bomb does is settled when it is dropped.
      if (seen.has(s.id)) expect(!!s.charged).toBe(seen.get(s.id));
      seen.set(s.id, !!s.charged);
    }
  }
  const { every } = HYBRIDS.bomber.synapse as Extract<Graft, { kind: "stun" }>;
  expect(seen.size).toBeGreaterThan(every * 3);
  expect([...seen.values()].filter(Boolean).length).toBe(Math.floor(seen.size / every));
});

test("cold makes bombers start less often but does not spread their bombs", () => {
  const gap = (cold: boolean) => {
    const { game, tower, run } = field("bomber", [["bulwark", 0]]);
    if (cold) tower.cold = { share: 0.4, left: 99 };
    game.state.aliens[0].hp = game.state.aliens[0].maxHp = 1e7;
    const at: number[] = [];
    game.drain();
    for (let i = 0; i < 12 / STEP && at.length < 2; i++) {
      run(STEP);
      at.push(...game.drain().flatMap((e) => (e.type === "drone" ? [e.to.x + e.to.y] : [])));
    }
    return Math.abs(at[1] - at[0]);
  };
  expect(gap(true)).toBeCloseTo(gap(false));
});
