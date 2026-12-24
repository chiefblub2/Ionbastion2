import { expect, test } from "vitest";
import { ALIENS } from "../content/aliens";
import { BUILDERS } from "../content/builders";
import { PARTS } from "../content/parts";
import { PLACES } from "../content/races";
import { TOWERS } from "../content/towers";
import { spawn } from "./aliens";
import { fitted, sumOf } from "./fit";
import { Game, STEP } from "./game";
import { dist, pointAt } from "./path";
import { PATIENCE, type Squad } from "./troops";
import type { AlienKind, Mission, PartId, TowerKind } from "./types";

const { map } = PLACES["hollow-reach"];
const mission: Mission = { id: "t", name: "t", map, ore: 1e5, core: 20, hpGrowth: 0, waves: [[{ alien: "bulwark", count: 1, interval: 0, delay: 1e4 }], []], builder: "commander" };
const cells = map.cells.flatMap((c, i) => (["path", "rock", "deposit"].includes(c) ? [] : [{ x: i % map.width, y: Math.floor(i / map.width) }]));
const near = map.path.findIndex((q, i) => i > 12 && cells.some((c) => dist(c, q) === 1));
const specOf = (kind: TowerKind) => TOWERS[kind].levels[0].attack as Squad;
/** The towers stand together beside the path, the wave runs and the robots are at their posts. */
function camp(kinds: TowerKind[], over: Partial<Mission> = {}) {
  const game = new Game({ ...mission, ...over });
  const spots = [...cells].sort((a, b) => dist(a, map.path[near]) - dist(b, map.path[near]) || a.y - b.y || a.x - b.x);
  kinds.forEach((tower, i) => game.command({ type: "build", tower, ...spots[i] }));
  game.command({ type: "wave" });
  const run = (seconds: number, until = () => false) => { for (let i = 0; i < seconds / STEP && !until(); i++) game.tick(); };
  run(4);
  return { game, state: game.state, towers: game.state.towers, run, add: (a: AlienKind, ahead = 2) => spawn(game, a, (game.state.robots[0]?.post ?? near) - ahead) };
}

test("robots take posts on the path in range and never share one", () => {
  const { state, towers } = camp(["trooper", "shieldbot", "trooper"]);
  expect(state.robots.length).toBe(specOf("trooper").robots * 2 + specOf("shieldbot").robots);
  for (const r of state.robots) {
    const tower = towers.find((t) => t.id === r.tower)!;
    expect(dist(tower, pointAt(map, r.post))).toBeLessThanOrEqual(TOWERS[tower.kind].levels[0].range);
    for (const o of state.robots) if (o !== r) expect(Math.abs(o.post - r.post)).toBeGreaterThan(0.4);
  }
});

test("a robot holds only as many aliens as it may, the others walk past", () => {
  const { state, run, add } = camp(["shieldbot"]);
  const { holds } = specOf("shieldbot");
  const all = Array.from({ length: holds + 2 }, () => add("bulwark", 1));
  run(2.5);
  expect(all.filter((a) => a.held).length).toBe(holds);
  const [still, free] = [all.find((a) => a.held)!, all.find((a) => !a.held)!];
  expect(still.distance).toBeLessThan(state.robots[0].distance);
  expect(free.distance).toBeGreaterThan(still.distance);
});

test("flyers and burrowed aliens pass robots on the ground, jets hold flyers", () => {
  const ground = camp(["shieldbot"]);
  const flyer = ground.add("drifter", 1);
  ground.run(4);
  expect(flyer.distance).toBeGreaterThan(ground.state.robots[0].distance);
  const air = camp(["jet"]);
  const [held, walker] = [air.add("drifter", 1), air.add("bulwark", 1)];
  air.run(1.5);
  expect(held.held).toBeDefined();
  expect(walker.held).toBeUndefined();
});

test("a held alien wears its robot down; the tower builds a new one", () => {
  const { state, run, add, towers } = camp(["crawler"]);
  const [first] = state.robots;
  const { robots, hp, rebuild } = specOf("crawler");
  first.hurt = hp - 1;
  const alien = add("bulwark", 0.5);
  run(3, () => !state.robots.includes(first));
  expect(state.robots.length).toBe(robots - 1);
  expect(alien.held).toBeUndefined();
  expect(towers[0].lost).toBe(1);
  // It burst: the alien is hurt and in acid.
  expect(alien.hp).toBeLessThan(alien.maxHp);
  expect(alien.acid).toBeDefined();
  alien.hp = 0;
  run(rebuild + 0.2);
  expect(state.robots.length).toBe(robots);
  expect(towers[0].lost).toBeUndefined();
});

test("nothing holds an alien for ever, not even robots that deal no damage", () => {
  const { state, run, add } = camp(["shieldbot", "shieldbot", "shieldbot", "shieldbot"]);
  const alien = add("skitter", 1);
  alien.hp = alien.maxHp = 1e6;
  const from = alien.distance;
  run(PATIENCE * 5);
  expect(alien.distance).toBeGreaterThan(from + 2);
  run(300, () => state.status !== "wave" || !state.aliens.includes(alien));
  expect(state.aliens.includes(alien)).toBe(false);
});

test("bosses walk through robots and destroy them", () => {
  const { state, run, add, towers } = camp(["shieldbot"]);
  const kind = (Object.keys(ALIENS) as AlienKind[]).find((k) => ALIENS[k].phases)!;
  const boss = add(kind, 1.5);
  run(20, () => !!towers[0].lost);
  expect(towers[0].lost).toBe(1);
  expect(boss.held).toBeUndefined();
  expect(state.aliens).toContain(boss);
});

test("a Shock Guard stuns with every few hits", () => {
  const { run, add } = camp(["baton"]);
  const alien = add("bulwark", 0.6);
  alien.hp = alien.maxHp = 1e6;
  run(PATIENCE - 1, () => !!alien.stun);
  expect(alien.stun!.left).toBeGreaterThan(0);
});

test("robots go with their tower, and are whole again after a wave", () => {
  const { game, state, towers, run } = camp(["trooper", "shieldbot"]);
  game.command({ type: "sell", id: towers[0].id });
  expect(state.robots.every((r) => r.tower === state.towers[0].id)).toBe(true);
  state.robots[0].hurt = 50;
  state.spawns = [];
  run(0.1);
  expect(state.status).toBe("ready");
  expect(state.robots.length).toBe(1);
  expect(state.robots[0].hurt).toBe(0);
});

test("no weapon part makes robots weaker or slower to rebuild", () => {
  for (const kind of BUILDERS.commander.towers) {
    const plain = TOWERS[kind].levels[0].attack as Squad;
    for (const [id, part] of Object.entries(PARTS)) {
      if (part.tower !== kind) continue;
      const own = fitted(plain, sumOf([id as PartId]), 1) as Squad;
      expect(own.hp, id).toBeGreaterThanOrEqual(plain.hp);
      expect(own.rebuild, id).toBeLessThanOrEqual(plain.rebuild);
      if (part.fit.hp) expect(own.hp, id).toBeGreaterThan(plain.hp);
    }
  }
});

test("after an upgrade the robots already out there may walk as far as new ones", () => {
  const { game, state, towers: [tower] } = camp(["trooper"]);
  const before = state.robots.map((r) => r.to - r.from);
  expect(game.command({ type: "upgrade", id: tower.id }).ok).toBe(true);
  expect(game.command({ type: "upgrade", id: tower.id }).ok).toBe(true);
  state.robots.forEach((r, i) => expect(r.to - r.from).toBeGreaterThan(before[i]));
});

test("a crawler that explodes stuns nobody, whatever its last bite was", () => {
  const { state, towers: [tower], run, add } = camp(["crawler"], { hybrids: { crawler: "synapse" } });
  const alien = add("bulwark", 0.5);
  alien.hp = alien.maxHp = 1e6;
  run(20, () => !!alien.held);
  tower.shots = 1;
  tower.charged = true;
  const robot = state.robots.find((r) => r.id === alien.held?.by)!;
  robot.wait = 99;
  for (const r of state.robots) r.wait = 99;
  robot.hurt = 1e6;
  run(STEP);
  expect(state.robots).not.toContain(robot);
  expect(alien.hp).toBeLessThan(alien.maxHp);
  expect(alien.stun).toBeUndefined();
});
