import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { parseMap } from "./content/maps";
import { type Moment, Play } from "./play";
import { Game, STEP } from "./sim/game";
import type { Command } from "./sim/types";

const map = parseMap("p", "P", ".....\nN===C\n.....");
const group = [{ alien: "skitter" as const, count: 1, interval: 1, delay: 999 }];
const mission = () => new Game({ id: "p", name: "P", map, ore: 500, core: 50, hpGrowth: 0, waves: [group, group, group] });
const FREE: Moment = { waits: false, away: false, free: true };

let kept: Map<string, string>;
let said: string[];
function fresh() {
  said = [];
  const play = new Play({ before: () => void said.push("before"), after: (_, refused) => void said.push(refused ?? "after"), pause: vi.fn(), speed: vi.fn() }, {
    loaded: () => void said.push("loaded"),
    done: (tick, c) => void said.push(`done ${c.type} at ${tick}`),
    answered: (_, { ok }) => void said.push(ok ? "yes" : "no"),
  });
  play.load(mission());
  return play;
}
/** So many seconds in pictures of this length. */
function watch(play: Play, seconds: number, length: number, moment = FREE) {
  let unasked = 0;
  for (let i = 0; i < Math.round(seconds / length); i++) unasked += Number(play.advance(length, moment).unasked);
  return unasked;
}
const WAVE: Command = { type: "wave" };
/** Ends the wave under way. */
function clear(play: Play) {
  play.game.state.spawns = [];
  play.game.tick();
  expect(play.game.state).toMatchObject({ status: "ready", wave: 1 });
}
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

test("the game goes on as fast as the clock, however many pictures there are", () => {
  for (const [speed, length] of [[1, 0.1], [1, 1 / 60], [1, 0.007], [3, 0.1], [3, 1 / 60]]) {
    const play = fresh();
    play.speed = speed;
    play.command(WAVE);
    watch(play, 7, length);
    expect(Math.abs(play.game.state.tick - (7 * speed) / STEP), `${speed} times, a picture every ${length} s`).toBeLessThanOrEqual(1);
    expect(play.between).toBeGreaterThanOrEqual(0);
    expect(play.between).toBeLessThan(1);
  }
});

test("time stands still while the player waits, is in a menu, or no wave is on its way", () => {
  const play = fresh();
  expect(play.advance(0.1, FREE).dt).toBe(0);
  play.command(WAVE);
  expect(play.advance(0.1, { ...FREE, waits: true }).dt).toBe(0);
  expect(play.advance(0.1, { ...FREE, away: true }).dt).toBe(0);
  expect(play.game.state.tick).toBe(0);
  expect(play.advance(0.1, FREE).dt).toBe(0.1);
  expect(play.running).toBe(true);
  play.pause();
  expect(play.running).toBe(false);
});

test("a wave starts by itself after a while, but never the first one and not while something is in the way", () => {
  const play = fresh();
  play.toggleAuto();
  expect(watch(play, 20, 0.1)).toBe(0);
  play.command(WAVE);
  clear(play);
  for (const moment of [{ ...FREE, away: true }, { ...FREE, free: false }]) {
    expect(watch(play, 20, 0.1, moment)).toBe(0);
    expect(play.countdown).toBeUndefined();
  }
  // Every interruption begins the wait anew.
  watch(play, 3, 0.1);
  expect(play.countdown).toBe(2);
  play.pause();
  watch(play, 1, 0.1);
  play.pause();
  expect(play.countdown).toBeUndefined();
  expect(watch(play, 4, 0.1)).toBe(0);
  expect(watch(play, 2, 0.1)).toBe(1);
  expect(play.game.state).toMatchObject({ status: "wave", wave: 2 });
  play.advance(0.1, FREE);
  expect(play.countdown).toBeUndefined();
});

test("without auto-start no wave comes unasked, and the choice is kept", () => {
  const play = fresh();
  play.command(WAVE);
  clear(play);
  expect(watch(play, 20, 0.1)).toBe(0);
  play.toggleAuto();
  expect(fresh().auto).toBe(true);
  play.toggleAuto();
  expect(fresh().auto).toBe(false);
});

test("a command is noted when it was carried out, a refused one is only answered", () => {
  const play = fresh();
  said = [];
  expect(play.command({ type: "build", tower: "railgun", x: 1, y: 0 }).ok).toBe(true);
  expect(said).toEqual(["before", "done build at 0", "after", "yes"]);
  said = [];
  expect(play.command({ type: "build", tower: "railgun", x: 1, y: 0 }).ok).toBe(false);
  expect(said).toEqual(["before", "occupied", "no"]);
});

test("another mission begins with the clock running and nothing left of the last one", () => {
  const play = fresh();
  play.faster();
  play.command(WAVE);
  play.advance(0.02, FREE);
  expect(play.between).toBeGreaterThan(0);
  play.pause();
  play.load(mission());
  expect(play).toMatchObject({ paused: false, between: 0, speed: 2 });
  play.faster();
  play.faster();
  expect(play.speed).toBe(1);
});
