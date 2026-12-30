import { stagesOf } from "../src/content/races";
import assert from "node:assert/strict";
import type { Showcase } from "../src/render/showcase";
import type { BoardView } from "../src/render/view";
import type { Run } from "../src/run/run";
import { wayInto } from "../src/run/sample";
import type { Game } from "../src/sim/game";
import type { BuilderId, Mission, TowerKind } from "../src/sim/types";
import { BUILDERS } from "../src/content/builders";
import { launch } from "./browser";

type Hook = { __xeno: { game: Game; view: BoardView; load: (g: Game) => void; go: (run: Run) => void; exhibit: () => Showcase | undefined } };
const RUN: Run = { ...wayInto(2, 5), phase: "map", column: 1, genomes: { chitin: 9, spore: 9, synapse: 9 } };
/** One map of each landscape, each with another builder; how many quality levels it is seen in. Together a multiple of three, so every round is the same. */
const PLACES: (Mission & { levels: number })[] = [
  { ...stagesOf(2)[3], levels: 3, swarm: { carapace: 1, overbrood: 1 } },
  { ...stagesOf(1)[3], levels: 3, swarm: { plating: 2, frenzy: 1 }, hybrids: { railgun: "chitin", mortar: "spore", arc: "synapse" } },
  { ...stagesOf(1, "frost")[1], levels: 1, builder: "trapper", hybrids: { saw: "chitin" } },
  { ...stagesOf(1, "dune")[1], levels: 1, builder: "commander", hybrids: { trooper: "spore" } },
  { ...stagesOf(3)[1], levels: 1, builder: "pilot", hybrids: { fighter: "synapse" } },
];
const SWITCHES = PLACES.reduce((n, p) => n + p.levels, 0);

/** Every view must leave the GPU as it found it: after one warm-up round over all levels and maps nothing may grow. */
export async function checkLeaks(rounds = 2) {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:4180/?quality=high&mission=landfall");
  await page.waitForFunction("window.__xeno");
  const cdp = await page.context().newCDPSession(page);
  /** Living objects of a class after a garbage collection. */
  const alive = async (type: string) => {
    const { result } = await cdp.send("Runtime.evaluate", { expression: `${type}.prototype`, objectGroup: "leak" });
    const { objects } = await cdp.send("Runtime.queryObjects", { prototypeObjectId: result.objectId!, objectGroup: "leak" });
    const { result: n } = await cdp.send("Runtime.callFunctionOn", { objectId: objects.objectId, functionDeclaration: "function(){ return this.length }", returnByValue: true });
    await cdp.send("Runtime.releaseObjectGroup", { objectGroup: "leak" });
    return n.value as number;
  };
  const samples: Record<string, number>[] = [];
  for (let r = 0; r < rounds; r++) {
    for (const mission of PLACES) {
      await page.evaluate((mission) => {
        const { game, load } = (window as never as Hook).__xeno;
        load(new (game.constructor as new (m: Mission) => Game)(mission));
      }, mission);
      const kinds = [...BUILDERS[mission.builder ?? ("gunner" as BuilderId)].towers];
      for (let q = 0; q < mission.levels; q++) {
        // A busy moment, drawn once; the frame loop then idles because software WebGL is slow.
        await page.evaluate((kinds: TowerKind[]) => {
          (window as never as Hook).__xeno.view.stage.render = () => {};
          document.querySelector<HTMLElement>('[data-a="quality"]')!.click();
          const { game, view } = (window as never as Hook).__xeno;
          const s = game.state;
          if (!s.towers.length) {
            s.ore = 1e5;
            for (let y = 0; y < game.mission.map.height; y++) for (let x = 0; x < game.mission.map.width && s.towers.length < 12; x++) game.command({ type: "build", tower: kinds[(x + y) % 6], x, y });
            game.command({ type: "wave" });
            s.spawns = [];
            for (const [i, kind] of (["skitter", "gnawer", "drifter", "broodsac", "bulwark", "mender"] as const).entries())
              s.aliens.push({ id: s.nextId++, kind, hp: 1e5, maxHp: 1e5, wave: 1, distance: 4 + i * 2, pace: 1, act: 0 });
          }
          for (let i = 0; i < 40; i++) {
            game.tick();
            view.consume(game.drain());
          }
          view.preview(kinds[1], { x: 5, y: 5 }, true);
          view.render(0.5, 1 / 60, 1 / 60);
          view.stage.render(1 / 60);
          view.preview(undefined);
          view.stage.render = () => {};
        }, kinds);
      }
    }
    // The workshop comes and goes with a stage of its own.
    await page.evaluate((run) => {
      const { go, exhibit, view } = (window as never as Hook).__xeno;
      go(run);
      const click = (what: string) => document.querySelector<HTMLElement>(what)!.click();
      for (const picks of [["long-rail"], ["twin-rail"]]) {
        click('[data-a="shop"]');
        const stage = Object.getPrototypeOf(view.stage) as { render: (dt: number) => void };
        for (const p of picks) click(`[data-pick="${p}"]`);
        const shop = exhibit()!;
        shop.render(0.05);
        stage.render.call(shop.stage, 0.05);
        shop.stage.render = () => {};
        shop.render(5);
        click('[data-a="close-shop"]');
      }
      view.stage.render = () => {};
    }, RUN);
    const info = await page.evaluate(() => {
      const { info } = (window as never as Hook).__xeno.view.stage.renderer;
      // Not `memory.textures`: that counter drifts upward although the textures themselves are gone.
      return { geometries: info.memory.geometries, programs: info.programs!.length };
    });
    samples.push({ ...info, contexts: await alive("WebGL2RenderingContext"), buffers: await alive("WebGLBuffer"), glTextures: await alive("WebGLTexture"), glPrograms: await alive("WebGLProgram") });
    console.log("after", (r + 1) * SWITCHES, "switches", samples[r]);
  }
  await browser.close();
  assert.deepEqual(errors, []);
  const [warm, last] = [samples[0], samples[rounds - 1]];
  for (const key of Object.keys(warm)) assert.ok(last[key] <= warm[key], `${key} grew from ${warm[key]} to ${last[key]}`);
  console.log("nothing piles up");
}
