import { expect, test } from "vitest";
import { ALIENS } from "../content/aliens";
import { BUILDERS } from "../content/builders";
import { PARTS } from "../content/parts";
import { parseMap } from "../content/maps";
import { PLACES } from "../content/races";
import { TOWERS } from "../content/towers";
import { spawn } from "./aliens";
import { fitted, sumOf } from "./fit";
import { Game, STEP } from "./game";
import { RECOVERY } from "./mutation";
import { dist, pathLength, pointAt } from "./path";
import { PATIENCE, type Squad, placeOf } from "./troops";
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

/** A straight path with towers beside it, so a cell and a distance are the same number. Robots are at their posts. */
const line = parseMap("l", "L", "....................\nN==================C\n....................");
const end = pathLength(line);
function lane(kinds: TowerKind[], x = 9, over: Partial<Mission> = {}) {
  const game = new Game({ ...mission, map: line, core: 1e6, maxLevel: 4, ...over });
  kinds.forEach((tower, i) => expect(game.command({ type: "build", tower, x: x + Math.floor(i / 2), y: i % 2 ? 2 : 0 }).ok).toBe(true));
  game.command({ type: "wave" });
  const run = (seconds: number, until = () => false) => { for (let i = 0; i < seconds / STEP && !until(); i++) game.tick(); };
  run(6);
  /** An alien nothing kills. */
  const add = (kind: AlienKind, at: number) => {
    const alien = spawn(game, kind, at);
    alien.hp = alien.maxHp = 1e7;
    return alien;
  };
  const held = (robot = game.state.robots[0]) => game.state.aliens.filter((a) => a.held?.by === robot.id);
  return { game, state: game.state, towers: game.state.towers, run, add, held };
}

test("a robot stands on the path right beside its tower, the next one as close as it can", () => {
  const { state: { robots } } = lane(["trooper"]);
  expect(robots[0].post).toBeCloseTo(9, 0);
  expect(Math.abs(robots[0].post - 9)).toBeLessThan(0.1);
  expect(Math.abs(robots[1].post - 9)).toBeGreaterThan(0.4);
  expect(Math.abs(robots[1].post - 9)).toBeLessThan(0.7);
  for (const r of robots) expect([r.distance, r.way]).toEqual([r.post, undefined]);
});

test("no robot stands on the nest or on the core", () => {
  for (const x of [0, end]) {
    const { state: { robots } } = lane(["trooper", "trooper", "trooper", "trooper"], x === end ? x - 1 : x);
    expect(robots.length).toBe(8);
    for (const r of robots) {
      for (const at of [r.post, r.from, r.to]) {
        expect(at).toBeGreaterThanOrEqual(1);
        expect(at).toBeLessThan(end - 0.4);
      }
    }
  }
});

test("where the path is full every tower still gets its robots", () => {
  const { state, towers } = lane(["trooper", "trooper"], 0);
  const posts = state.robots.map((r) => r.post).sort((a, b) => a - b);
  expect(posts.length).toBe(towers.length * specOf("trooper").robots);
  // Not all of them have the usual room.
  expect(Math.min(...posts.slice(1).map((p, i) => p - posts[i]))).toBeLessThan(0.44);
});

test("a robot goes to meet an alien, stops it in front of itself and goes back to its post", () => {
  const { state: { robots: [robot] }, run, add } = lane(["baton"]);
  const alien = add("bulwark", 6);
  const seen: number[] = [];
  run(8, () => (seen.push(robot.distance), !!alien.held));
  // Towards it, but never out of the range of its tower.
  expect(Math.min(...seen)).toBeLessThan(robot.post - 1);
  expect(Math.min(...seen)).toBeGreaterThanOrEqual(robot.from - 1e-6);
  expect(robot.post - robot.from).toBeLessThanOrEqual(TOWERS.baton.levels[0].range);
  expect(alien.held!.by).toBe(robot.id);
  const gap = robot.distance - alien.distance;
  expect(gap).toBeGreaterThan(ALIENS.bulwark.size);
  expect(gap).toBeLessThan(ALIENS.bulwark.size + 0.3);
  const at = [alien.distance, robot.distance];
  run(2);
  expect([alien.distance, robot.distance]).toEqual(at);
  alien.hp = 0;
  run(3);
  expect(robot.distance).toBeCloseTo(robot.post, 5);
});

test("a robot lets go what has walked past it, and does not run after it", () => {
  const { state: { robots: [robot] }, run, add, held } = lane(["baton"]);
  const alien = add("bulwark", robot.post + 0.4);
  run(0.5);
  expect(held()).toEqual([]);
  expect(alien.distance).toBeGreaterThan(robot.post + 0.4);
  run(2);
  expect(robot.distance).toBeLessThanOrEqual(robot.post + 0.3);
});

test("an alien breaks through after a while, and is not stopped again at once", () => {
  const { state: { robots }, run, add } = lane(["shieldbot", "shieldbot"]);
  for (const r of robots) r.hurt = -1e6;
  const alien = add("bulwark", 7);
  run(20, () => !!alien.held);
  const from = alien.distance;
  run(PATIENCE - 0.5);
  expect(alien.distance).toBe(from);
  run(1, () => !alien.held);
  expect(alien.held).toBeUndefined();
  run(1);
  // Past the first robot, although the second stands close behind it.
  expect(alien.held).toBeUndefined();
  expect(alien.distance).toBeGreaterThan(from);
  run(30, () => alien.distance > from + 1.1);
  expect(alien.distance).toBeGreaterThan(from + 1.1);
});

test("an alien is held by one robot only, and a second robot takes the next alien", () => {
  const { state: { robots }, run, add, held } = lane(["trooper"]);
  const aliens = [add("bulwark", 7.4), add("bulwark", 7)];
  run(5, () => robots.every((r) => held(r).length > 0));
  expect(robots.map((r) => held(r).length)).toEqual([1, 1]);
  expect(new Set(aliens.map((a) => a.held!.by)).size).toBe(2);
});

test("a robot on its way from the tower stops nobody", () => {
  const { state: { robots: [robot] }, add, held, run } = lane(["baton"]);
  robot.way = 1;
  add("bulwark", robot.distance - 0.7);
  run(STEP);
  expect(held()).toEqual([]);
  expect(robot.way).toBeGreaterThan(0);
  run(2);
  expect(robot.way).toBeUndefined();
  expect(held()).toHaveLength(1);
});

test("the more an alien would hurt the core, the more it hurts the robot that holds it", () => {
  const worn = (kind: AlienKind) => {
    const { state: { robots: [robot] }, run, add } = lane(["shieldbot"]);
    const alien = add(kind, robot.post - 0.8);
    run(5, () => !!alien.held);
    const before = robot.hurt;
    run(1);
    expect(alien.held).toBeDefined();
    return robot.hurt - before;
  };
  expect(ALIENS.bulwark.leak).toBeGreaterThan(ALIENS.skitter.leak);
  expect(worn("skitter")).toBeGreaterThan(0);
  expect(worn("bulwark")).toBeGreaterThan(worn("skitter"));
});

test("a robot shoots only as far as it reaches, and first at the alien it holds", () => {
  const { reach } = specOf("trooper");
  const { game, state: { robots }, run, add } = lane(["trooper"]);
  // Flyers pass above it, so it never walks towards them.
  const far = add("drifter", robots[1].post + reach + 1);
  far.stun = { left: 99, rest: 99 };
  run(1);
  expect(far.hp).toBe(far.maxHp);
  far.distance = robots[0].post + reach;
  run(1);
  expect(far.hp).toBeLessThan(far.maxHp);
  const alien = add("bulwark", 7);
  run(6, () => !!alien.held);
  game.drain();
  run(3);
  const shots = game.drain().filter((e) => e.type === "robot" && e.robot === alien.held?.by);
  expect(shots.length).toBeGreaterThan(1);
  for (const shot of shots) expect(shot).toMatchObject({ alien: alien.id });
});

test("a robot falls back in front of a boss and goes on shooting", () => {
  const { game, state: { robots: [robot] }, towers: [tower], run, add } = lane(["trooper"]);
  const boss = add("matriarch", robot.post - 2.6);
  const seen: number[] = [];
  run(30, () => (seen.push(robot.distance), robot.distance >= robot.to - 0.01));
  expect(robot.to - robot.distance).toBeLessThan(0.02);
  expect(Math.max(...seen)).toBeGreaterThan(robot.post);
  expect(Math.max(...seen)).toBeLessThanOrEqual(robot.to + 1e-6);
  expect(robot.distance - boss.distance).toBeGreaterThan(ALIENS.matriarch.size);
  expect(boss.hp).toBeLessThan(boss.maxHp);
  expect(game.drain().some((e) => e.type === "robot")).toBe(true);
  // With its back to the end of its part of the path it stays there.
  run(30, () => (seen.push(robot.distance), !!tower.lost));
  expect(tower.lost).toBeGreaterThan(0);
  expect(Math.max(...seen)).toBeLessThanOrEqual(robot.to + 1e-6);
});

test("fire, rockets and the cold of a Shield Bot reach those close by and nobody else", () => {
  for (const [kind, alien] of [["mech", "bulwark"], ["jet", "drifter"]] as const) {
    const { state: { robots: [robot] }, run, add } = lane([kind]);
    const { radius } = specOf(kind) as { radius: number };
    const first = add(alien, robot.post - 0.7);
    run(3, () => !!first.held);
    first.held!.left = 99;
    const [close, away] = [add(alien, first.distance - radius * 0.8), add(alien, first.distance - radius * 1.3)];
    for (const a of [close, away]) a.stun = { left: 99, rest: 99 };
    run(1);
    for (const a of [first, close]) expect(a.hp, kind).toBeLessThan(a.maxHp);
    expect(away.hp, kind).toBe(away.maxHp);
  }
  const { state: { robots: [robot] }, run, add } = lane(["shieldbot"]);
  const { radius } = specOf("shieldbot") as { radius: number };
  const [first, close, away] = [0.7, radius * 0.9, radius * 1.3].map((d) => add("bulwark", robot.post - d));
  for (const a of [first, close, away]) a.stun = { left: 99, rest: 99 };
  run(1);
  expect([first, close, away].map((a) => !!a.slow)).toEqual([true, true, false]);
});

test("fallen robots come back one after the other, and all of them after the wave", () => {
  const { game, state, towers: [tower], run, add } = lane(["trooper"], 9, { waves: [mission.waves[0], mission.waves[0]] });
  const { robots, rebuild } = specOf("trooper");
  expect(robots).toBe(2);
  const fall = () => {
    for (const r of state.robots) r.hurt = 1e6;
    const both = state.robots.map((r) => add("bulwark", r.post - 0.5));
    run(3, () => !state.robots.length);
    expect(state.robots).toEqual([]);
    expect(tower.lost).toBe(2);
    for (const a of both) a.hp = 0;
  };
  fall();
  run(rebuild - 1.5);
  expect(state.robots.length).toBe(0);
  run(2);
  expect(state.robots.length).toBe(1);
  run(rebuild - 1.5);
  expect(state.robots.length).toBe(1);
  run(2);
  expect(state.robots.length).toBe(2);
  expect(tower.lost).toBeUndefined();
  run(3);
  fall();
  state.spawns = [];
  run(0.1);
  expect(state.status).toBe("ready");
  expect([tower.lost, tower.cooldown]).toEqual([undefined, 0]);
  expect(game.command({ type: "wave" }).ok).toBe(true);
  run(1);
  expect(state.robots.length).toBe(2);
});

test("a robot is seen between its tower and its post until it has arrived", () => {
  const { game, state: { robots: [robot] }, towers: [tower] } = lane(["baton"]);
  const post = pointAt(line, robot.distance);
  expect(placeOf(game, robot)).toEqual(post);
  // The tower stands somewhere else than the post in both directions.
  const from = { x: tower.x + 1, y: tower.y };
  for (const way of [1, 0.75, 0.25]) {
    robot.way = way;
    const at = placeOf(game, robot, from);
    expect(dist(at, post)).toBeCloseTo(dist(from, post) * way, 6);
    expect(dist(at, from)).toBeCloseTo(dist(from, post) * (1 - way), 6);
  }
  expect(placeOf(game, robot)).toEqual(placeOf(game, robot, tower));
});

/** The path passes the towers in the middle twice, once on each side. */
const loop = parseMap("o", "O", "..........\nN=========\n.........=\nC=========");

test("a robot stays on the part of the path where it has its post", () => {
  const { state: { robots } } = lane(["trooper", "trooper"], 4, { map: loop });
  expect(robots.length).toBe(4);
  for (const r of robots) {
    expect(r.post).toBeGreaterThanOrEqual(r.from);
    expect(r.post).toBeLessThanOrEqual(r.to);
    // Neither part is longer than the range on both sides.
    expect(r.to - r.from).toBeLessThan(2 * TOWERS.trooper.levels[0].range);
    expect(r.to - r.from).toBeGreaterThan(1);
  }
});

test("a robot walks from its tower to its post at the same speed, however far that is", () => {
  const { game, state: { robots: [robot] }, towers: [tower] } = lane(["baton"]);
  const step = (post: number) => {
    Object.assign(robot, { post, distance: post, way: 1 });
    const at = placeOf(game, robot, tower);
    game.tick();
    return dist(at, placeOf(game, robot, tower));
  };
  const near = step(9);
  expect(near).toBeGreaterThan(0.01);
  expect(near).toBeLessThan(0.2);
  expect(step(10.8)).toBeCloseTo(near, 6);
});

test("a robot leaves its post only for what it can stop, and never jumps", () => {
  // Too far away, over its head, or already past.
  for (const [tower, kind, at] of [["baton", "bulwark", 3], ["baton", "drifter", 7.5], ["trooper", "drifter", 6.5], ["baton", "bulwark", 10.5]] as const) {
    const { state: { robots: [robot] }, run, add } = lane([tower]);
    add(kind, at).stun = { left: 99, rest: 99 };
    run(2);
    expect(robot.distance, `${tower}, ${kind} at ${at}`).toBeCloseTo(robot.post, 6);
  }
  const { state: { robots: [robot] }, run, add } = lane(["shieldbot"]);
  const alien = add("bulwark", robot.post - 2);
  alien.stun = { left: 99, rest: 99 };
  let last = robot.distance;
  let longest = 0;
  const look = () => {
    longest = Math.max(longest, Math.abs(robot.distance - last));
    last = robot.distance;
    return false;
  };
  run(4, look);
  expect(robot.distance).toBeLessThan(robot.post - 0.2);
  // And back again.
  alien.hp = 0;
  run(4, look);
  expect(robot.distance).toBeCloseTo(robot.post, 6);
  expect(longest).toBeGreaterThan(0.01);
  expect(longest).toBeLessThan(0.1);
});

test("a robot that needs to come close stands in front of the alien, not further", () => {
  const { state: { robots: [robot] }, run, add } = lane(["crawler"]);
  const alien = add("bulwark", robot.from + 0.3);
  alien.stun = { left: 99, rest: 99 };
  run(4);
  expect(robot.distance).toBeGreaterThan(alien.distance);
  expect(robot.distance).toBeLessThan(robot.post - 0.3);
  expect(alien.hp).toBeLessThan(alien.maxHp);
});

test("a boss far away or already past moves no robot, and it destroys only what it walks into", () => {
  for (const at of [2, 12]) {
    const { state: { robots: [robot] }, run, add } = lane(["shieldbot"]);
    add("matriarch", at).stun = { left: 99, rest: 99 };
    run(2);
    expect(robot.distance, `boss at ${at}`).toBeCloseTo(robot.post, 6);
  }
  const { state, towers: [tower], run, add } = lane(["shieldbot"]);
  const [robot] = state.robots;
  const boss = add("matriarch", robot.post - 2.5);
  run(30, () => !!tower.lost);
  expect(tower.lost).toBe(1);
  expect(robot.distance - boss.distance).toBeGreaterThan(0);
  expect(robot.distance - boss.distance).toBeLessThan(ALIENS.matriarch.size);
});

test("a robot that holds two aliens fights the one that came first", () => {
  const { game, state: { robots: [robot] }, run, add, held } = lane(["mech"]);
  const [first, second] = [add("bulwark", robot.post - 1), add("bulwark", robot.post - 0.9)];
  run(3, () => held().length === 2);
  expect(held()).toEqual([first, second]);
  game.drain();
  run(2);
  const marks = game.drain().flatMap((e) => (e.type === "robot" ? [e.alien] : []));
  expect(marks.length).toBeGreaterThan(1);
  expect(new Set(marks)).toEqual(new Set([first.id]));
});

test("a Shock Guard stuns with the hit its card names, bosses for less time, and nobody again at once", () => {
  const stunned = (kind: AlienKind) => {
    const { game, state: { robots: [robot] }, run, add } = lane(["baton"]);
    const alien = add(kind, robot.post - 1);
    let hits = 0;
    run(8, () => ((hits += game.drain().filter((e) => e.type === "robot").length), !!alien.stun));
    const { left } = alien.stun!;
    // It rests before it can be stunned again, though the hits go on.
    let last = left;
    let again = 0;
    run(RECOVERY, () => {
      const now = alien.stun?.left ?? 0;
      if (now > last) again++;
      last = now;
      return false;
    });
    return { hits, left, again };
  };
  const [alien, boss] = [stunned("bulwark"), stunned("matriarch")];
  const { every } = specOf("baton") as { every: number };
  expect([alien.hits, boss.hits]).toEqual([every, every]);
  expect(boss.left).toBeGreaterThan(0);
  expect(boss.left).toBeLessThan(alien.left);
  expect([alien.again, boss.again]).toEqual([0, 0]);
});

test("acid of a crawler never replaces stronger acid, and its explosion hurts more than its bite", () => {
  const { state: { robots }, run, add } = lane(["crawler"]);
  const { dps } = specOf("crawler") as { dps: number };
  const alien = add("bulwark", robots[0].post - 0.7);
  alien.acid = { dps: dps * 10, left: 99, source: 0 };
  run(3, () => !!alien.held && alien.hp < alien.maxHp);
  run(1);
  expect(alien.acid!.dps).toBe(dps * 10);
  const loss = (burst: boolean) => {
    const { game, state, run, add } = lane(["crawler"]);
    const victim = add("skitter", state.robots[0].post - 0.5);
    run(3, () => !!victim.held && state.robots.every((r) => r.wait > 2 * STEP));
    victim.acid = undefined;
    for (const r of state.robots) {
      r.wait = burst ? 9 : r.id === victim.held!.by ? 0 : 9;
      if (burst && r.id === victim.held!.by) r.hurt = 1e6;
    }
    const before = victim.hp;
    game.tick();
    return before - victim.hp;
  };
  expect(loss(false)).toBeGreaterThan(0);
  expect(loss(true)).toBeGreaterThan(loss(false) * 2);
});
