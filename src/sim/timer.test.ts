import { expect, test } from "vitest";
import { builderOf } from "../content/builders";
import { parseMap } from "../content/maps";
import { PARTS } from "../content/parts";
import { modsOf } from "../content/relics";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { towerStats } from "./stats";
import { spawn } from "./aliens";
import { Game, STEP } from "./game";
import { countDown } from "./timer";
import type { AlienKind, GameEvent, Mission, TowerKind } from "./types";

const map = parseMap("t", "T", "...............\nN=============C\n...............");
const SPOT = { x: 5, y: 0 };
/** Where the target stands: outside the minimum range of a Mortar. */
const THERE = 6.4;
/** A tower beside a target that never dies: it stands still, or walks past the tower again and again. */
function range(tower: TowerKind, walks: boolean, over: Partial<Mission> = {}) {
  const game = new Game({
    id: "t",
    name: "T",
    map,
    ore: 1e6,
    core: 50,
    hpGrowth: 0,
    maxLevel: 4,
    builder: builderOf(tower),
    waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 9999 }]],
    ...over,
  });
  const build = () => (game.command({ type: "build", tower, ...SPOT }) as { ok: true; id: number }).id;
  const kind: AlienKind = TOWERS[tower].targets.includes("ground") ? "gnawer" : "drifter";
  const events: GameEvent[] = [];
  let target: ReturnType<typeof spawn>;
  const start = () => {
    game.command({ type: "wave" });
    target = spawn(game, kind, THERE);
    target.hp = target.maxHp = 1e9;
  };
  const step = () => {
    if (!walks || target.distance > 8) Object.assign(target, { distance: walks ? 3 : THERE, held: undefined, drag: undefined, down: undefined });
    game.tick();
    events.push(...game.drain());
  };
  return { game, build, start, step, events, dealt: () => 1e9 - target.hp };
}

test("a wait hands on what it ran over, and being ready saves nothing up", () => {
  for (const interval of [0.1, 0.44, 0.5, 0.62, 0.8, 1, 2.6]) {
    let [left, shots] = [0, 0];
    for (let i = 0; i < 3000; i++) if ((left = countDown(left, STEP)) <= 0) (shots++, (left += interval));
    expect(Math.abs(shots - 100 / interval), `every ${interval} s`).toBeLessThanOrEqual(1);
  }
  expect(countDown(countDown(0.01, STEP), STEP)).toBe(0);
});

/** What tells a shot, for towers that fire at their interval whenever they have a target. */
const SHOT = {
  rail: "rail", shell: "launch", chain: "arc", spray: "spray", burst: "burst", frost: "frost", saw: "saw", harpoon: "harpoon", pull: "pull", pulse: "pulse",
  beam: "beam", relay: "relay",
} as const;
const shotOf = (kind: TowerKind) => SHOT[TOWERS[kind].levels[0].attack.kind as keyof typeof SHOT];

test("towers fire as often as their card says, with every level and part", () => {
  const seconds = 60;
  const kinds = TOWER_KINDS.filter(shotOf);
  expect(kinds.length).toBeGreaterThan(8);
  for (const kind of kinds) {
    const fitted = Object.entries(PARTS).filter(([, p]) => p.tower === kind && p.fit.rate).map(([id]) => [id]);
    for (const parts of [[], ...fitted]) {
      for (let level = 1; level <= 4; level++) {
        const { game, build, start, step, events } = range(kind, false, { parts: { [kind]: parts } } as Partial<Mission>);
        const id = build();
        for (let i = 1; i < level; i++) game.command({ type: "upgrade", id });
        start();
        for (let i = 0; i < seconds / STEP; i++) step();
        const shots = events.filter((e) => e.type === shotOf(kind)).length;
        expect(Math.abs(shots - seconds / towerStats(game.mission, { kind, level }).interval), `${kind} ${level} ${parts}`).toBeLessThanOrEqual(1);
      }
    }
  }
});

test("a tower built during a wave has to load first, one built before it is ready", () => {
  for (const early of [true, false]) {
    const { build, start, step, dealt, game } = range("railgun", false);
    if (early) build();
    start();
    if (!early) build();
    step();
    expect(dealt() > 0).toBe(early);
    for (let i = 0; i < towerStats(game.mission, { kind: "railgun", level: 1 }).interval / STEP; i++) step();
    expect(dealt()).toBeGreaterThan(0);
  }
});

test("selling and rebuilding a tower never makes it stronger, not even with a full refund", () => {
  for (const kind of TOWER_KINDS.filter((k) => TOWERS[k].type)) {
    /** In 20 s, sold and built again every so many ticks. */
    const damage = (every: number) => {
      const { game, build, start, step, dealt } = range(kind, true, { mods: modsOf(["salvage"]) });
      let id = build();
      start();
      const { ore } = game.state;
      for (let i = 1; i <= 20 / STEP; i++) {
        step();
        if (i % every) continue;
        game.command({ type: "sell", id });
        id = build();
      }
      expect(game.state.ore, "it costs nothing").toBeGreaterThanOrEqual(ore);
      return dealt();
    };
    const kept = damage(Infinity);
    expect(kept, kind).toBeGreaterThan(0);
    for (const every of [1, 15, 45, 90]) expect(damage(every), `${kind} every ${every} ticks`).toBeLessThanOrEqual(kept + 1e-6);
  }
});
