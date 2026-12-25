import { expect, test } from "vitest";
import { ALIENS } from "../content/aliens";
import { BUILDERS, BUILDER_IDS, towersOf } from "../content/builders";
import { RACES } from "../content/races";
import { TOWERS } from "../content/towers";
import { choose, meet, newRun, takeRelic, missionOf, type Run } from "../run/run";
import { homeRun, onPaper, wayInto } from "../run/sample";
import { towerStats } from "../sim/combat";
import { Game, canCallEarly } from "../sim/game";
import { groundOf } from "../sim/ground";
import { dist } from "../sim/path";
import type { State } from "../sim/types";
import { type Hint, type Seen, type Topic, campGuideOf, guideOf, hintOf, mapGuideOf, spotFor, twinGuideOf } from "./guide";
import { verdictOf } from "./swarm";
import { openBench } from "./workshop";

const fresh = (): Seen => ({ selected: false, read: [] });
const none = () => false;
const first = (run: Run) => new Game(missionOf(run.phase === "mission" ? run : choose(run, 0)));
const landfall = () => first(homeRun(5));
const later = onPaper(homeRun(5), (r) => r.phase === "map" && r.column === 1);
/** Every topic that comes before the first wave, one mission after the other. */
const after = (...topics: Topic[]) => (t: Topic) => topics.includes(t);

test("hints lead from the first tower over the drill to the aliens, one at a time", () => {
  const seen = fresh();
  const game = landfall();
  const hint = (over: Partial<State>) => {
    Object.assign(game.state, over);
    return guideOf(game, seen);
  };
  expect(hint({})?.at).toBe("railgun");
  seen.tool = "railgun";
  const [spot] = hint({})!.cells!;
  expect(game.blocked(spot.x, spot.y)).toBeFalsy();
  seen.tool = undefined;
  expect(hint({ towers: [{ x: 3, y: 4 }] as never })?.at).toBe("wave");
  expect(hint({ wave: 1, status: "wave" })?.text).toMatch(/kill/);
  expect(hint({ status: "ready" })?.at).toBe("drill");
  seen.tool = "drill";
  const [crystal] = hint({})!.cells!;
  expect(game.drillBlocked(crystal.x, crystal.y)).toBeFalsy();
  expect(hint({ drills: [{}] as never })?.at).toBe("wave");
  expect(hint({ wave: 2, status: "wave" })?.text).toMatch(/mining/);
  expect(hint({ wave: 3 })).toMatchObject({ id: "upgrade", cells: [{ x: 3, y: 4 }] });
  seen.selected = true;
  expect(hint({ kills: 5 })?.text).toMatch(/resistant/);
  expect(hint({ wave: 5 })).toBeUndefined();
});

test("the cell for the first tower lies away from the edges and covers more path than most", () => {
  for (const builder of BUILDER_IDS) {
    const game = first(meet(newRun(5, { builder, races: [] }), "colony"));
    const [kind] = towersOf(game.mission);
    const { range } = towerStats(game.mission, { kind, level: 1 });
    const covers = (p: { x: number; y: number }) => game.mission.map.path.filter((q) => dist(p, q) <= range).length;
    const spot = spotFor(game, kind)!;
    const free = game.mission.map.cells.map((_, i) => ({ x: i % game.mission.map.width, y: Math.floor(i / game.mission.map.width) })).filter((p) => !game.blocked(p.x, p.y));
    expect(free.filter((p) => covers(p) > covers(spot)).length).toBeLessThan(free.length / 10);
  }
});

test("aliens that resist a tower: first the weaker one, then a better one", () => {
  const game = first({ ...later, swarm: { plating: 2 } });
  const seen = fresh();
  const weak = hintOf(game, seen, none)!;
  expect(weak).toMatchObject({ topic: "resist", step: 1, of: 2, next: true });
  expect(verdictOf(game.mission, weak.at as never)!.factor).toBeLessThan(1);
  seen.read.push(weak.id);
  const good = hintOf(game, seen, none)!;
  expect(good).toMatchObject({ topic: "resist", step: 2 });
  expect(verdictOf(game.mission, good.at as never)?.factor ?? 1).toBeGreaterThanOrEqual(1);
  expect(TOWERS[good.at as keyof typeof TOWERS].targets).toContain("ground");
});

test("before the first wave a mission explains one thing, and never what is known", () => {
  const game = first({ ...later, swarm: { plating: 2 } });
  const topics: Topic[] = [];
  for (let hint: Hint | undefined; (hint = hintOf(game, fresh(), after(...topics))); ) topics.push(hint.topic);
  expect(topics[0]).toBe("resist");
  expect(new Set(topics).size).toBe(topics.length);
  expect(topics.slice(1).every((t) => t.startsWith("cells-"))).toBe(true);
  expect(hintOf(game, { ...fresh(), opened: "resist" }, after("resist"))).toBeUndefined();
  // Whoever has started to build is left alone.
  expect(hintOf(game, { ...fresh(), tool: "mortar" }, none)).toBeUndefined();
});

test("special cells are explained where they help a tower", () => {
  const kinds = new Set<string>();
  for (const { stages } of Object.values(RACES)) for (const { map } of stages) {
    const game = new Game({ ...landfall().mission, map });
    for (const known: Topic[] = []; ; ) {
      const hint = hintOf(game, fresh(), after(...known));
      if (!hint) break;
      const [cell] = hint.cells!;
      expect(towersOf(game.mission).some((kind) => groundOf(game.mission, { kind, ...cell })?.helps)).toBe(true);
      kinds.add(hint.topic);
      known.push(hint.topic);
    }
  }
  expect([...kinds].sort()).toEqual(["cells-ice", "cells-nerve", "cells-raised", "cells-ruin", "cells-vent"]);
});

test("a new builder is explained before anything else, also in the very first mission", () => {
  for (const builder of BUILDER_IDS) {
    const game = first(meet(newRun(5, { builder, races: [] }), "colony"));
    const hint = hintOf(game, fresh(), none, { guided: true })!;
    expect(hint.topic).toBe(BUILDERS[builder].hint ? `builder-${builder}` : "first");
  }
  expect(hintOf(landfall(), fresh(), after("first"), { guided: true })).toBeUndefined();
});

test("a boss is announced before its wave and once", () => {
  for (const race of Object.values(RACES)) {
    const { waves } = race.stages.at(-1)!;
    const game = new Game({ ...landfall().mission, waves });
    const at = waves.findIndex((w) => w.some((g) => g.alien === race.boss));
    game.state.wave = at;
    game.state.towers = [{ x: 0, y: 0 }] as never;
    const hint = hintOf(game, fresh(), none)!;
    expect(hint.topic).toBe(`boss-${race.boss}`);
    expect(hint.text).toContain(ALIENS[race.boss].name);
    expect(hintOf(game, fresh(), after(hint.topic))).toBeUndefined();
    game.state.wave = at - 1;
    expect(hintOf(game, fresh(), none)).toBeUndefined();
  }
});

test("calling a wave early is explained when it is possible and hardly an alien is left", () => {
  const game = landfall();
  Object.assign(game.state, { wave: 3, status: "wave", spawns: [], aliens: [{}], towers: [{}] });
  expect(canCallEarly(game.mission, game.state)).toBe(true);
  expect(hintOf(game, fresh(), none)?.topic).toBe("early");
  game.state.aliens = Array.from({ length: 99 }, () => ({})) as never;
  expect(hintOf(game, fresh(), none)).toBeUndefined();
});

test("the map is explained at the first choice between two missions, step by step", () => {
  const read: string[] = [];
  const steps: Hint[] = [];
  for (let hint: Hint | undefined; (hint = mapGuideOf(later, read)); read.push(hint.id)) steps.push(hint);
  expect(steps.at(-1)!.at).toBe("details");
  expect(steps.map((h) => h.step)).toEqual(steps.map((_, i) => i + 1));
  expect(steps.every((h) => h.next && h.of === steps.length)).toBe(true);
  expect(mapGuideOf({ ...homeRun(5) }, [])).toBeUndefined();
  expect(mapGuideOf(takeRelic(wayInto(2, 5), wayInto(2, 5).offers[0]), [])).toBeUndefined();
});

test("the first camp recommends the repair only when the core is worn", () => {
  const camp = onPaper(homeRun(5), (r) => r.phase === "camp");
  const relics = camp.relics.filter((r) => r !== "crew");
  expect(campGuideOf({ ...camp, relics, core: 3 })?.at).toBe("repair");
  expect(campGuideOf({ ...camp, relics, core: camp.maxCore })?.at).toBe("gather");
  expect(campGuideOf({ ...camp, relics, campUsed: "repair" })).toBeUndefined();
});

test("a second genome is explained from the third act on, where a tower can take one", () => {
  const [tower, bare] = towersOf(later);
  const rich = { genomes: { chitin: 9, spore: 9, synapse: 9 }, hybrids: { [tower]: "chitin" as const }, twins: {} };
  const third = { ...wayInto(3, 5), act: 3, phase: "map" as const, ...rich };
  const bench = openBench(third);
  expect(twinGuideOf(third, { ...bench, tower })?.at).toBe("genes");
  expect(twinGuideOf(third, { ...bench, tower: bare })?.at).toBe("racks");
  expect(twinGuideOf({ ...third, act: 2 }, { ...bench, tower })).toBeUndefined();
});
