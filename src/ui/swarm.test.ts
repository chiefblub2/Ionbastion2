import { PLACES } from "../content/races";
import { expect, test } from "vitest";
import { BUILDERS, BUILDER_IDS } from "../content/builders";
import { modsOf } from "../content/relics";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { spawn } from "../sim/aliens";
import { damage } from "../sim/combat";
import { Game, initialState } from "../sim/game";
import type { Mission, State } from "../sim/types";
import { type Seen, guideOf } from "./guide";
import { matchHtml, towersHtml, verdictOf } from "./swarm";

const REACH = PLACES["hollow-reach"].map;

const mission = (over: Partial<Mission>): Mission => ({ id: "t", name: "T", map: REACH, ore: 9999, core: 20, hpGrowth: 0, waves: [[]], ...over });

test("the factor shown at a tower is the one its damage really gets", () => {
  const swarm = { plating: 2, mucus: 1, heatscale: 3 };
  for (const over of [{ swarm }, { swarm, hybrids: { railgun: "chitin", acid: "spore" } }, { swarm, hybrids: { railgun: "chitin" }, mods: modsOf(["kindred"]) }] as Partial<Mission>[]) {
    for (const kind of TOWER_KINDS) {
      const { type } = TOWERS[kind];
      if (!type) continue;
      const game = new Game(mission(over));
      const { id } = game.command({ type: "build", tower: kind, x: 6, y: 1 }) as { id: number };
      const alien = spawn(game, "skitter", 5);
      alien.hp = alien.maxHp = 1e6;
      damage(game, alien, { amount: 100, type, source: id, overTime: true });
      expect((1e6 - alien.hp) / 100, kind).toBeCloseTo(verdictOf(game.mission, kind)?.factor ?? 1);
    }
  }
});

test("hints lead from the first tower over the drill to the swarm, one at a time", () => {
  const seen: Seen = { selected: false };
  const s: State = initialState(mission({}));
  const hint = (over: Partial<State>) => guideOf(Object.assign(s, over), seen);
  expect(hint({})?.at).toBe("railgun");
  expect(hint({ towers: [{}] as never })?.at).toBe("wave");
  expect(hint({ wave: 1, status: "wave" })?.text).toMatch(/kill/);
  expect(hint({ status: "ready" })?.at).toBe("drill");
  seen.tool = "drill";
  expect(hint({})?.text).toMatch(/crystal/);
  expect(hint({ drills: [{}] as never })?.at).toBe("wave");
  expect(hint({ wave: 2, status: "wave" })?.text).toMatch(/mining/);
  expect(hint({ wave: 3 })?.text).toMatch(/upgrade/);
  seen.selected = true;
  expect(hint({ kills: 5, dealt: { kinetic: 1, thermal: 9, shock: 0, acid: 0 } })?.text).toMatch(/resistant/);
  expect(hint({ wave: 5 })).toBeUndefined();
});

test("every builder reads about its own towers", () => {
  for (const builder of BUILDER_IDS) {
    const html = towersHtml({ builder, swarm: { plating: 2, heatscale: 1, mucus: 1, insulation: 1 } }, (k) => `of-${k}`);
    const shown = [...html.matchAll(/of-(\w+)/g)].map((m) => m[1]);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.filter((k) => !(BUILDERS[builder].towers as readonly string[]).includes(k))).toEqual([]);
  }
});

test("a mission card shows every tower with damage at the same place, whatever the aliens are", () => {
  for (const builder of BUILDER_IDS) {
    const order = (swarm: Mission["swarm"]) => [...matchHtml({ builder, swarm }, (k) => `of-${k}`).matchAll(/of-(\w+)/g)].map((m) => m[1]);
    const kinds = BUILDERS[builder].towers.filter((k) => TOWERS[k].type);
    expect(order({ plating: 1 })).toEqual(kinds);
    expect(order({ mucus: 2, heatscale: 1 })).toEqual(kinds);
    expect(order({})).toEqual([]);
  }
});
