import { expect, test } from "vitest";
import { parseMap } from "../content/maps";
import { damage } from "./combat";
import { incomeText } from "../ui/facts";
import { STEP, Game, earlyBonus, waveBonus } from "./game";
import type { AlienKind, Mission } from "./types";

const map = parseMap("t", "T", "^.o...\nN====C\n.#..o.");
const mission = (alien: AlienKind = "skitter", count = 1, over: Partial<Mission> = {}): Mission => ({
  id: "t",
  name: "T",
  map,
  ore: 1000,
  core: 5,
  hpGrowth: 0,
  waves: [[{ alien, count, interval: 1, delay: 0 }], [{ alien, count, interval: 1, delay: 0 }]],
  ...over,
});
const run = (game: Game, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) game.tick();
};
const finish = (game: Game) => {
  for (let i = 0; i < 9000 && game.state.status === "wave"; i++) game.tick();
};

test("towers stand only on free buildable cells", () => {
  const game = new Game(mission());
  const at = (x: number, y: number) => game.command({ type: "build", tower: "railgun", x, y });
  expect(at(1, 1)).toEqual({ ok: false, reason: "blocked" });
  expect(at(1, 2)).toEqual({ ok: false, reason: "blocked" });
  expect(at(2, 0)).toEqual({ ok: false, reason: "blocked" });
  expect(at(9, 0)).toEqual({ ok: false, reason: "off-board" });
  expect(at(1, 0).ok).toBe(true);
  expect(at(1, 0)).toEqual({ ok: false, reason: "occupied" });
});

test("an undefended alien reaches the core, and an empty core loses", () => {
  const game = new Game(mission());
  game.command({ type: "wave" });
  finish(game);
  expect(game.state.core).toBeLessThan(5);
  expect(game.state.status).toBe("ready");
  const weak = new Game(mission("skitter", 3, { core: 1 }));
  weak.command({ type: "wave" });
  finish(weak);
  expect(weak.state.status).toBe("lost");
  expect(weak.command({ type: "wave" })).toEqual({ ok: false, reason: "over" });
});

test("both towers kill, and clearing the last wave wins", () => {
  for (const tower of ["railgun", "mortar"] as const) {
    const game = new Game(mission("skitter", 1, { waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 0 }]] }));
    for (const x of [3, 4, 5]) {
      const { id } = game.command({ type: "build", tower, x, y: 0 }) as { ok: true; id: number };
      game.command({ type: "upgrade", id });
    }
    game.command({ type: "wave" });
    finish(game);
    expect(game.state).toMatchObject({ status: "won", kills: 1, core: 5 });
  }
});

test("drills dig only during waves, pay in hauls and empty their deposit", () => {
  const game = new Game(mission("skitter", 1, { waves: [[{ alien: "skitter", count: 2, interval: 900, delay: 0 }]] }));
  expect(game.command({ type: "drill", x: 0, y: 0 })).toEqual({ ok: false, reason: "no-deposit" });
  game.command({ type: "drill", x: 2, y: 0 });
  game.command({ type: "drill", x: 4, y: 2 });
  const { ore } = game.state;
  run(game, 60);
  expect(game.state.ore).toBe(ore);
  game.command({ type: "wave" });
  run(game, 60);
  const deposit = game.state.deposits.find((d) => d.x === 2)!;
  const dug = () => game.state.deposits.reduce((sum, d) => sum + d.total - d.left, 0);
  expect(game.state.ore - ore).toBe(dug());
  expect(game.state.income).toEqual({ drills: dug(), kills: 0 });
  expect(game.state.ore).toBeGreaterThan(ore);
  run(game, 600);
  expect(deposit.left).toBe(0);
  expect(game.state.mined).toBe(dug());
});

test("every further drill costs more", () => {
  const game = new Game(mission());
  game.command({ type: "drill", x: 2, y: 0 });
  const first = 1000 - game.state.ore;
  game.command({ type: "drill", x: 4, y: 2 });
  expect(1000 - game.state.ore - first).toBeGreaterThan(first);
});

test("gnawers bite drills in passing, skitters do not; repairs restore them", () => {
  const bitten = (alien: AlienKind) => {
    const game = new Game(mission(alien));
    game.command({ type: "drill", x: 2, y: 0 });
    game.command({ type: "wave" });
    finish(game);
    return game;
  };
  const full = bitten("skitter").state.drills[0].hp;
  const game = bitten("gnawer");
  const [drill] = game.state.drills;
  expect(drill.hp).toBeLessThan(full);
  expect(game.command({ type: "repair", id: drill.id }).ok).toBe(true);
  expect(drill.hp).toBe(full);
  expect(game.command({ type: "repair", id: drill.id })).toEqual({ ok: false, reason: "intact" });
});

test("the same commands at the same ticks give the same state", () => {
  const play = () => {
    const game = new Game(mission("gnawer", 5));
    game.command({ type: "build", tower: "mortar", x: 4, y: 0 });
    game.command({ type: "drill", x: 2, y: 0 });
    game.command({ type: "wave" });
    run(game, 3);
    game.command({ type: "build", tower: "railgun", x: 3, y: 2 });
    finish(game);
    return game;
  };
  const a = play();
  expect(a.hash()).toBe(play().hash());
  expect(a.state.kills).toBeGreaterThan(0);
});

test("a sale returns part of the price", () => {
  const game = new Game(mission());
  const { id } = game.command({ type: "build", tower: "railgun", x: 1, y: 0 }) as { ok: true; id: number };
  const paid = 1000 - game.state.ore;
  game.command({ type: "sell", id });
  const lost = 1000 - game.state.ore;
  expect(lost).toBeGreaterThan(0);
  expect(lost).toBeLessThan(paid);
});

test("a damaged drill sells for less", () => {
  const refund = (share: number) => {
    const game = new Game(mission());
    const { id } = game.command({ type: "drill", x: 2, y: 0 }) as { ok: true; id: number };
    game.state.drills[0].hp *= share;
    const before = game.state.ore;
    game.command({ type: "sell", id });
    return game.state.ore - before;
  };
  expect(refund(0.5)).toBeLessThan(refund(1));
  expect(refund(0.01)).toBe(0);
});

test("the next wave may be called early once the last one is on the board, and pays for it", () => {
  const group = { alien: "bulwark" as const, count: 2, interval: 2, delay: 0 };
  const game = new Game(mission("bulwark", 1, { waves: [[group], [group], [group]] }));
  const { state } = game;
  game.command({ type: "wave" });
  expect(game.command({ type: "wave" })).toEqual({ ok: false, reason: "wave-running" });
  while (state.spawns.length) game.tick();
  const { ore } = state;
  expect(game.command({ type: "wave" }).ok).toBe(true);
  expect(state.ore).toBe(ore + waveBonus(game.mission, 1) + earlyBonus(1));
  expect(state.wave).toBe(2);
  // Both waves walk at once, and no wave is skipped or paid twice.
  while (state.spawns.length) game.tick();
  expect(state.aliens).toHaveLength(4);
  game.command({ type: "wave" });
  while (state.spawns.length) game.tick();
  expect(game.command({ type: "wave" })).toEqual({ ok: false, reason: "wave-running" });
  const before = state.ore;
  for (const alien of [...state.aliens]) damage(game, alien, { amount: 1e9, type: "acid", source: 0, overTime: true });
  const kills = state.ore - before;
  game.tick();
  expect(state.status).toBe("won");
  expect(state.ore).toBe(before + kills + waveBonus(game.mission, 3));
});

test("the ore of a wave called early is told together with the one before", () => {
  const group = { alien: "bulwark" as const, count: 1, interval: 1, delay: 0 };
  const game = new Game(mission("bulwark", 1, { waves: [[group], [group], [group]] }));
  const { state } = game;
  const clear = () => {
    for (const alien of [...state.aliens]) damage(game, alien, { amount: 1e9, type: "acid", source: 0, overTime: true });
    game.tick();
    return incomeText(game.drain().find((e) => e.type === "wave-clear")!);
  };
  const start = () => {
    game.command({ type: "wave" });
    while (state.spawns.length) game.tick();
  };
  start();
  start();
  expect(clear()).toMatch(/^Waves 1–2 cleared: /);
  start();
  expect(clear()).toMatch(/^Wave 3 cleared: /);
});
