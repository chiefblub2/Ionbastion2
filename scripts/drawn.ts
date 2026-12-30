import { BUILDERS, BUILDER_IDS } from "../src/content/builders";
import { RACES, RACE_IDS } from "../src/content/races";
import { kindsIn } from "../src/content/race";
import type { BoardView } from "../src/render/view";
import { missionOf, choose } from "../src/run/run";
import { homeRun } from "../src/run/sample";
import type { Command, GameEvent, Mission } from "../src/sim/types";
import type { Game } from "../src/sim/game";
import { launch } from "./browser";

/**
 * Fingerprint of everything on the board: a fight of every builder against another race, half a minute long, always the same (`npm run dev` running).
 * A change of the renderer that must not be seen leaves this output as it was. `drawn.ts > before.txt`, then diff.
 */
type Hook = { __xeno: { game: Game; view: BoardView; command(c: Command): void; load(game: Game): void } };
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on("pageerror", (e) => {
  console.log("page error", e.message);
  process.exitCode = 1;
});
// The game never draws by itself, so nothing depends on the time.
await page.addInitScript(() => (window.requestAnimationFrame = () => 0));
await page.goto("http://localhost:4180/?quality=low");
await page.waitForFunction("window.__xeno");
const seen = new Set<GameEvent["type"]>();
for (const [i, builder] of BUILDER_IDS.entries()) {
  const race = RACES[RACE_IDS[i % RACE_IDS.length]];
  const kinds = kindsIn(race.stages.flatMap((s) => s.waves));
  const towers = [...BUILDERS[builder].towers];
  const run = choose(homeRun(7, { builder, races: [race.id] }), 0);
  const mission: Mission = {
    ...missionOf({ ...run, hybrids: Object.fromEntries(towers.slice(0, 4).map((t, k) => [t, (["chitin", "spore", "synapse"] as const)[k % 3]])) }),
    waves: [kinds.map((alien) => ({ alien, count: 1, interval: 1, delay: 1e6 }))],
  };
  const { lines, types } = await page.evaluate(({ mission, towers, kinds, boss }) => {
    const hook = (window as never as Hook).__xeno;
    hook.load(new (hook.game.constructor as new (m: Mission) => Game)(mission));
    const { game, view, command } = (window as never as Hook).__xeno;
    view.stage.render = () => {};
    const s = game.state;
    s.ore = 1e6;
    s.core = 40;
    const { map } = game.mission;
    for (const d of s.deposits.slice(0, 3)) command({ type: "drill", x: d.x, y: d.y });
    for (let y = 0; y < map.height; y++)
      for (let x = 0; x < map.width && s.towers.length < 24; x++)
        if (map.path.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) === 1)) command({ type: "build", tower: towers[s.towers.length % towers.length], x, y });
    s.towers.forEach((t, n) => n % 3 && command({ type: "upgrade", id: t.id }));
    command({ type: "wave" });

    const types = new Set<string>();
    /** All numbers of a picture in one: every mesh with its place, its visible instances and its uniforms. */
    const bytes = (n: number, a: ArrayBufferView, length = a.byteLength) => {
      const b = new Uint8Array(a.buffer, a.byteOffset, length);
      for (let k = 0; k < b.length; k++) n = Math.imul(n ^ b[k], 16777619);
      return n >>> 0;
    };
    const hash = () => {
      const all: number[] = [];
      type Any = {
        visible: boolean;
        matrixWorld: { elements: number[] };
        count?: number;
        instanceMatrix?: { array: Float32Array };
        geometry?: { attributes: Record<string, { array: Float32Array; isInstancedBufferAttribute?: boolean; itemSize: number }>; instanceCount?: number }
      };
      view.stage.scene.updateMatrixWorld(true);
      const add = (o: Any) => {
        if (!o.geometry) return;
        let n = bytes(2166136261, new Float32Array(o.matrixWorld.elements));
        if (o.instanceMatrix) n = bytes(n, o.instanceMatrix.array, o.count! * 64);
        const g = o.geometry;
        for (const a of Object.values(g.attributes))
          if (a.isInstancedBufferAttribute) n = bytes(n, a.array, Math.min(a.array.byteLength, o.count !== undefined ? o.count * a.itemSize * 4 : (g.instanceCount ?? 1 / 0) * a.itemSize * 4));
        all.push(n);
      };
      view.stage.scene.traverseVisible(add as never);
      // The lights of the moment are painted in a scene of their own.
      (view as never as { fx: { glare: { scene: typeof view.stage.scene } } }).fx.glare.scene.traverseVisible(add as never);
      return bytes(2166136261, new Uint32Array(all.sort((a, b) => a - b)));
    };
    const lines: string[] = [];
    for (let f = 0; f < 1500; f++) {
      // The crowd comes in three groups, the boss with the last; it is hurt more and more, so everybody uses what they have.
      if (f % 400 === 0)
        for (const [k, kind] of kinds.entries())
          if (kind !== boss || f === 800) s.aliens.push({ id: s.nextId++, kind, hp: kind === boss ? 9e3 : 260, maxHp: kind === boss ? 12e3 : 400, distance: 3 + k * 0.8, pace: 1, act: 1 } as never);
      if (f === 700) command({ type: "sell", id: s.towers[1].id });
      if (f === 200) view.preview(towers[0], { x: 3, y: 3 });
      if (f === 260) view.preview(undefined);
      if (f === 300) view.select(s.towers[0]);
      // A pause, and three speeds.
      const still = f > 1000 && f < 1020;
      const pace = f > 1100 && f < 1200 ? 3 : 1;
      if (!still) for (let k = 0; k < pace; k++) if (pace > 1 || f % 2) game.tick();
      const events = game.drain();
      // What may not happen in this fight by itself.
      if (f === 900 || f === 1300) {
        const at = { x: 4, y: 4 };
        const alien = s.aliens[0]?.id ?? 0;
        events.push(
          { type: "bite", alien, drill: 0, from: at, at }, { type: "crust", alien, at, left: 2 }, { type: "crust", alien, at, left: 0 }, { type: "drill-lost", at },
          { type: "heat", alien, at, radius: 2 }, { type: "leak", at, amount: 1 }, { type: "pop", at, radius: 1 }, { type: "shielded", at, left: 1 }, { type: "spared", at }, { type: "repair", at },
          { type: "exhausted", at }, { type: "hit", alien, at, amount: 1, damage: "acid", factor: 0.5 },
        );
      }
      for (const e of events) types.add(e.type);
      view.consume(events);
      const running = s.status === "wave" && !still;
      view.render(f % 2 ? 0 : 0.5, running ? pace / 60 : 0, 1 / 60);
      if (f % 150 === 149) lines.push(hash().toString(16));
    }
    return { lines: [...lines, `${s.status} ${s.aliens.length} aliens`], types: [...types] as GameEvent["type"][] };
  }, { mission, towers, kinds, boss: race.boss });
  types.forEach((t) => seen.add(t));
  console.log(builder, race.id, ...lines);
}
console.log("events", [...seen].sort().join(" "));
await browser.close();
