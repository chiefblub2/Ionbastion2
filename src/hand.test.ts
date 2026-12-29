import { beforeEach, describe, expect, test, vi } from "vitest";
import { Hand } from "./hand";
import { homeRun } from "./run/sample";
import { choose, missionOf } from "./run/run";
import { Game } from "./sim/game";
import type { Command, Point, Refusal } from "./sim/types";

let game: Game;
let hand: Hand;
let sent: Command[];
let refused: Refusal[];
const view = { preview: vi.fn(), select: vi.fn(), mark: vi.fn(), camera: { along: (x: number, y: number) => ({ x, y }) }, project: (p: Point) => p };
beforeEach(() => {
  game = new Game(missionOf(choose(homeRun(5), 0)));
  sent = [];
  refused = [];
  hand = new Hand({ game: () => game, view: () => view as never, touching: () => false, command: (c) => (sent.push(c), game.command(c)), refused: (_, why) => refused.push(why) });
});
const cells = () => game.mission.map.cells.map((_, i) => ({ x: i % game.mission.map.width, y: Math.floor(i / game.mission.map.width) }));
const free = () => cells().find((p) => !game.blocked(p.x, p.y))!;

test("a click builds and empties the hand, with Shift it keeps the tool", () => {
  game.state.ore = 1e4;
  hand.pick("railgun");
  hand.click(free(), true);
  expect(hand.tool).toBe("railgun");
  hand.click(free(), false);
  expect(hand.tool).toBeUndefined();
  expect(game.state.towers).toHaveLength(2);
});

test("a finger shows the tower first and builds with the second tap", () => {
  const at = free();
  hand.pick("railgun");
  hand.tap(at);
  expect(sent).toEqual([]);
  expect(view.preview).toHaveBeenLastCalledWith("railgun", at, true);
  hand.tap(at);
  expect(game.state.towers).toMatchObject([at]);
});

test("a tap where nothing can stand says why and builds nothing", () => {
  const { path } = game.mission.map;
  hand.pick("railgun");
  // Far enough from every free cell, so the tap is not moved to one.
  const way = path.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })).find((p) => cells().every((c) => game.blocked(c.x, c.y) || Math.hypot(c.x - p.x, c.y - p.y) >= 1))!;
  hand.tap(way);
  hand.tap(way);
  expect(refused).toHaveLength(2);
  expect(sent).toEqual([]);
});

test("a selected tower stays selected until it is gone", () => {
  const at = free();
  hand.pick("railgun");
  hand.click(at, false);
  hand.click(at, false);
  const { selected } = hand;
  expect(selected).toMatchObject(at);
  game.command({ type: "sell", id: selected!.id });
  expect(hand.selected).toBeUndefined();
});

test("deposits are labelled while a drill is held, and nothing else", () => {
  expect(hand.labels()).toEqual([]);
  hand.pick("drill");
  expect(hand.labels()).toHaveLength(game.state.deposits.length);
  const { x, y } = game.state.deposits[0];
  hand.point({ x, y });
  expect(hand.labels().filter((l) => l.near)).toHaveLength(1);
});

describe("with the keyboard", () => {
  test("a tower is built, selected and left cell by cell", () => {
    const at = free();
    hand.pick("railgun");
    hand.step(1, 0, { x: at.x, y: at.y });
    // The first press shows the cell, later ones go on from there.
    expect(view.mark).toHaveBeenLastCalledWith(at);
    hand.enter(false);
    expect(game.state.towers).toMatchObject([at]);
    expect(hand.selected).toBeUndefined();
    hand.enter(false);
    expect(hand.selected).toMatchObject(at);
    hand.step(0, 1);
    expect(view.mark).toHaveBeenLastCalledWith({ x: at.x, y: at.y + 1 });
  });

  test("it never leaves the board", () => {
    const { width, height } = game.mission.map;
    hand.step(0, 0);
    for (let i = 0; i < width + height; i++) hand.step(1, 1);
    expect(view.mark).toHaveBeenLastCalledWith({ x: width - 1, y: height - 1 });
    for (let i = 0; i < width + height; i++) hand.step(-1, -1);
    expect(view.mark).toHaveBeenLastCalledWith({ x: 0, y: 0 });
  });

  test("a mouse that lies still does not take the cell away, one that moves does", () => {
    hand.point({ x: 2, y: 2 });
    hand.step(1, 0);
    expect(view.mark).toHaveBeenLastCalledWith({ x: 3, y: 2 });
    hand.point({ x: 2, y: 2 });
    expect(view.mark).toHaveBeenLastCalledWith({ x: 3, y: 2 });
    hand.point({ x: 5, y: 2 });
    expect(view.mark).toHaveBeenLastCalledWith(undefined);
    // Enter belongs to the cell of the keyboard only.
    hand.pick("railgun");
    hand.enter(false);
    expect(sent).toEqual([]);
  });
});
