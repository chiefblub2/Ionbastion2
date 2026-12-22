import { describe, expect, it } from "vitest";
import { MISSIONS } from "../content/missions";
import { Game } from "../sim/game";
import { cuesOf } from "./cues";
import { Crowd } from "./mixer";
import { RECIPES, type Recipe, SOUND_IDS, render } from "./recipes";
import { RATE, loudness, resample, space } from "./synth";

describe("recipes", () => {
  it.each(SOUND_IDS)("%s is clean: finite, not clipped, equally loud, ends in silence", (id) => {
    const w = render(id);
    expect(w.every((v) => Math.abs(v) < 0.99)).toBe(true);
    expect(loudness(w)).toBeGreaterThan(0.12);
    expect(loudness(w)).toBeLessThan(0.25);
    expect(Math.abs(w[0])).toBeLessThan(0.3);
    expect(Math.max(...w.slice(-20).map(Math.abs))).toBeLessThan(0.002);
    expect(w.length / RATE).toBeLessThan(5);
  });
  it("versions differ, and each one repeats exactly", () => {
    for (const id of SOUND_IDS.filter((i) => RECIPES[i].versions > 1).slice(0, 8)) {
      expect(render(id, 0)).toEqual(render(id, 0));
      expect(render(id, 0)).not.toEqual(render(id, 1));
    }
  });
});

describe("cues", () => {
  const game = new Game({ ...MISSIONS[0], hybrids: { railgun: "spore" } });
  game.state.ore = 1e4;
  game.state.towers.push({ ...tower(1), kind: "railgun" }, { ...tower(2), kind: "mortar" });
  function tower(id: number) {
    return { id, kind: "railgun", x: 1, y: 1, level: 1, spent: 0, cooldown: 0, priority: "first" } as (typeof game.state.towers)[number];
  }
  it("a hybrid adds the voice of its genome", () => {
    expect(cuesOf({ type: "rail", tower: 1, from: { x: 1, y: 1 }, to: { x: 2, y: 1 }, hits: [] }, game).map((c) => c.id)).toEqual(["rail", "spore"]);
    expect(cuesOf({ type: "launch", tower: 2, to: { x: 2, y: 1 } }, game).map((c) => c.id)).toEqual(["launch"]);
  });
  it("a sold tower stays silent, and higher levels sound deeper", () => {
    expect(cuesOf({ type: "launch", tower: 99, to: { x: 2, y: 1 } }, game)).toEqual([]);
    const speed = () => cuesOf({ type: "launch", tower: 2, to: { x: 2, y: 1 } }, game)[0].speed!;
    const first = speed();
    game.state.towers[1].level = 3;
    expect(speed()).toBeLessThan(first);
  });
});

describe("crowd", () => {
  /** Summed power per second of a sound that is asked for `rate` times a second. */
  const power = (rate: number) => {
    const crowd = new Crowd();
    let sum = 0;
    for (let i = 0; i < rate * 6; i++) sum += crowd.admit("rail", 1, i / rate) ** 2;
    return sum / 6;
  };
  it("many towers are fuller but hardly louder", () => {
    expect(power(12)).toBeGreaterThan(power(2));
    expect(10 * Math.log10(power(120) / power(4))).toBeLessThan(6);
  });
  it("equal sounds in one frame become one louder voice", () => {
    expect(new Crowd().admit("rail", 4, 0)).toBeGreaterThan(new Crowd().admit("rail", 1, 0));
    const crowd = new Crowd();
    crowd.admit("rail", 1, 0);
    expect(crowd.admit("rail", 1, (RECIPES.rail as Recipe).gap / 2)).toBe(0);
  });
});

describe("resample", () => {
  it.each([44100, 48000, 96000])("fits the echo to a %i Hz device and keeps its length and strength", (rate) => {
    const [echo] = space(1, 1);
    const fit = resample(echo, rate);
    expect(fit.length / rate).toBeCloseTo(echo.length / RATE, 2);
    const sum = (w: Float32Array) => w.reduce((a, b) => a + b * b, 0) / w.length;
    // Level of the response: power times the squared number of samples per second.
    expect(Math.abs(10 * Math.log10((sum(fit) * rate ** 2) / (sum(echo) * RATE ** 2)))).toBeLessThan(1);
  });
});
