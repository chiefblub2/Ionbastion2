import { expect, test } from "vitest";
import { PLACES } from "../content/races";
import { TOWERS } from "../content/towers";
import { spawn } from "./aliens";
import { towerStats } from "./combat";
import { Game, STEP } from "./game";
import { LINKS, LINK_RANGE } from "./links";
import { dist } from "./path";
import type { AlienKind, Mission, TowerKind } from "./types";

const { map } = PLACES["hollow-reach"];
const mission: Mission = { id: "t", name: "t", map, ore: 1e5, core: 20, hpGrowth: 0, waves: [[{ alien: "bulwark", count: 1, interval: 0, delay: 1e4 }], []], builder: "engineer" };
const cells = map.cells.flatMap((c, i) => (["path", "rock", "deposit"].includes(c) ? [] : [{ x: i % map.width, y: Math.floor(i / map.width) }]));
/** The first tower stands beside the path, each of the others on the free cell closest to it. */
function grid(kinds: TowerKind[], over: Partial<Mission> = {}) {
  const game = new Game({ ...mission, ...over });
  const near = map.path.findIndex((q, i) => i > 12 && cells.some((c) => dist(c, q) === 1));
  const spots = [...cells].sort((a, b) => dist(a, map.path[near]) - dist(b, map.path[near]) || a.y - b.y || a.x - b.x);
  kinds.forEach((tower, i) => expect(game.command({ type: "build", tower, ...spots[i] })).toMatchObject({ ok: true }));
  game.command({ type: "wave" });
  return { game, near, towers: game.state.towers, add: (a: AlienKind, off = 0) => spawn(game, a, near + off), run: (seconds: number) => { for (let i = 0; i < seconds / STEP; i++) game.tick(); } };
}

test("links go both ways, reach only so far, are limited and follow what is built and sold", () => {
  const { game, towers } = grid(["pulse", "relay", "pump", "stasis", "array", "pulse", "pulse"]);
  const check = () => {
    for (const t of game.state.towers) {
      expect(t.links!.length).toBeLessThanOrEqual(LINKS);
      for (const id of t.links!) {
        const other = game.state.towers.find((o) => o.id === id)!;
        expect(other.links).toContain(t.id);
        expect(dist(t, other)).toBeLessThanOrEqual(LINK_RANGE);
      }
    }
  };
  check();
  expect(towers.some((t) => t.links!.length === LINKS)).toBe(true);
  game.command({ type: "sell", id: towers[0].id });
  check();
});

test("pylons link to each other before anyone else, an extra port allows one more link", () => {
  const { towers } = grid(["pylon", "pulse", "pulse", "pulse", "pylon"]);
  expect(towers[0].links).toContain(towers[4].id);
  const { towers: more } = grid(["pulse", "pulse", "pulse", "pulse", "pulse"], { parts: { pulse: ["pulse-port"] } });
  expect(Math.max(...more.map((t) => t.links!.length))).toBe(LINKS + 1);
});

test("links make a Pulse Node faster and a Stasis Field wider", () => {
  const { game, towers } = grid(["pulse", "stasis"]);
  for (const t of towers) {
    const [alone, linked] = [towerStats(game.mission, { ...t, links: [] }), towerStats(game.mission, t)];
    if (t.kind === "pulse") expect(linked.interval).toBeLessThan(alone.interval);
    else expect(linked.range).toBeGreaterThan(alone.range);
  }
});

test("a pylon burns its target, and whoever walks between two of them", () => {
  // Two cells on both sides of the path, so that the beam crosses it.
  const spot = map.path.findIndex((q, i) => i > 6 && [1, -1].every((d) => cells.some((c) => c.x === q.x && c.y === q.y + d)));
  const q = map.path[spot];
  const burnt = (pylons: number) => {
    const game = new Game(mission);
    for (const d of [1, -1].slice(0, pylons)) game.command({ type: "build", tower: "pylon", x: q.x, y: q.y + d });
    game.command({ type: "wave" });
    const [first, second] = [spawn(game, "bulwark", spot + 1.2), spawn(game, "bulwark", spot)];
    game.tick();
    return [first, second].map((a) => a.maxHp - a.hp);
  };
  expect(burnt(1)[0]).toBeGreaterThan(0);
  expect(burnt(1)[1]).toBe(0);
  expect(burnt(2)[1]).toBeGreaterThan(0);
});

test("lightning runs through the links and strikes one alien from every tower on its way", () => {
  const { attack } = TOWERS.relay.levels[0];
  const jumps = attack.kind === "relay" ? attack.jumps : 0;
  const struck = (others: number) => {
    const { game, add } = grid(["relay", ...Array<TowerKind>(others).fill("stasis")]);
    const all = Array.from({ length: 8 }, (_, i) => add("bulwark", i * 0.2 - 0.8));
    game.tick();
    return all.filter((a) => a.hp < a.maxHp).length;
  };
  expect(struck(0)).toBe(1);
  expect(struck(1)).toBe(2);
  expect(struck(6)).toBe(jumps + 1);
});

test("hits of towers linked to a pump leave acid, weaker than its own", () => {
  const { add, run, towers } = grid(["pulse", "pump"]);
  towers[1].cooldown = 99;
  const alien = add("bulwark");
  run(0.1);
  const { attack } = TOWERS.pump.levels[0];
  expect(alien.acid!.source).toBe(towers[1].id);
  expect(alien.acid!.dps).toBeLessThan(attack.kind === "pump" ? attack.dps : 0);
  const alone = grid(["pulse", "pump"]);
  alone.towers[1].stunned = 9;
  const other = alone.add("bulwark");
  alone.run(0.1);
  expect(other.acid).toBeUndefined();
});

test("a Sky Array fires at one more flyer per link", () => {
  const bursts = (others: number) => {
    const { game, add } = grid(["array", ...Array<TowerKind>(others).fill("stasis")]);
    for (let i = 0; i < 6; i++) add("drifter", i * 0.3 - 0.9);
    game.tick();
    return game.drain().filter((e) => e.type === "burst").length;
  };
  expect(bursts(2)).toBe(bursts(0) + 2);
});
