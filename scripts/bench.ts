import { BUILDERS } from "../src/content/builders";
import { kindsIn } from "../src/content/race";
import { RACES } from "../src/content/races";
import type { BuilderId, RaceId } from "../src/sim/types";
import { homeRun } from "../src/run/sample";
import type { Game } from "../src/sim/game";
import type { BoardView } from "../src/render/view";
import { choose } from "../src/run/run";
import { launch } from "./browser";

/**
 * Load of a full board: 200 aliens with four mutations and 40 hybrids. Draw calls, triangles and script time carry over to a real GPU;
 * the frame rate does not (software WebGL here). For that open the game with `?fps`.
 * `-- high commander dune` measures that builder against that race, `-- high cinder-gate` takes that mission instead of a run's first.
 * `picture ms` is the whole picture down to its last pixel: only good for comparing two versions on one machine (`GAME=<url>` measures another one).
 * `-- leak` instead switches quality, mission, builder and landscape 18 times and fails if anything on the GPU piles up.
 */
type Hook = { __xeno: { game: Game; view: BoardView } };
const words = process.argv.slice(2).filter((a) => a !== "--");
const builder = words.find((w) => w in BUILDERS) as BuilderId | undefined;
const race = words.find((w) => w in RACES) as RaceId | undefined;
const [quality = "high", mission] = words.filter((w) => w !== builder && w !== race);
const towers = [...BUILDERS[builder ?? "gunner"].towers];
/** The usual crowd for the Gunner against the Colony, so older numbers stay comparable. */
const aliens = race
  ? kindsIn(RACES[race].stages.flatMap((s) => s.waves)).filter((k) => k !== RACES[race].boss)
  : (["skitter", "mite", "gnawer", "drifter", "mite", "broodsac", "skitter", "bulwark"] as const);
if (quality === "leak") {
  await (await import("./leak")).checkLeaks();
  process.exit();
}
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const run = {
  ...choose(homeRun(1, { builder, ...(race && { races: [race] }) }), 0),
  swarm: { plating: 3, heatscale: 2, frenzy: 2, regrowth: 1 },
  hybrids: Object.fromEntries(towers.map((t, i) => [t, (["chitin", "spore", "synapse"] as const)[i % 3]])),
};
await page.addInitScript((text) => localStorage.setItem("xeno:run", text), JSON.stringify(run));
await page.goto(`${process.env.GAME ?? "http://localhost:4180/"}?quality=${quality}${mission ? `&mission=${mission}` : ""}`);
await page.waitForFunction("window.__xeno");
if (!mission) await page.evaluate("window.__xeno.enter()");
const result = await page.evaluate(({ towers, aliens, settle }) => {
  const { game, view } = (window as never as Hook).__xeno;
  const s = game.state;
  s.ore = 1e6;
  for (let y = 0; y < 13; y++) for (let x = 0; x < 20 && s.towers.length < 40; x++) game.command({ type: "build", tower: towers[(x + y) % 6], x, y });
  s.wave = game.mission.waves.length - 1;
  game.command({ type: "wave" });
  s.spawns = [];
  for (let i = 0; i < 200; i++) s.aliens.push({ id: s.nextId++, kind: aliens[i % aliens.length], hp: 1e6, maxHp: 2e6, wave: 1, distance: (i / 200) * 46, pace: 1, act: 0 });
  // Time for drones, robots and traps to come out, and a core that lasts so long.
  s.core = 1e9;
  for (let i = 0; i < settle; i++) game.tick();
  if (settle) view.consume(game.drain());
  const { renderer } = view.stage;
  renderer.info.autoReset = false;
  // The middle of many: the first ones still compile, some meet the garbage collector.
  const sim: number[] = [];
  const draw: number[] = [];
  const middle = (n: number[]) => n.sort((a, b) => a - b)[n.length >> 1];
  const frames = 90;
  for (let f = 0; f < frames; f++) {
    let t = performance.now();
    game.tick();
    game.tick();
    sim.push((performance.now() - t) / 2);
    renderer.info.reset();
    // Only the work of the script: the picture itself is skipped.
    const { render } = view.stage;
    view.stage.render = () => {};
    t = performance.now();
    view.consume(game.drain());
    view.render(0.5, 1 / 60, 1 / 60);
    draw.push(performance.now() - t);
    view.stage.render = render;
  }
  renderer.info.reset();
  // Shadows are drawn in every second picture.
  view.stage.render(1 / 60);
  view.stage.render(1 / 60);
  const [calls, triangles] = [renderer.info.render.calls / 2, renderer.info.render.triangles / 2];
  const gl = renderer.getContext();
  const times: number[] = [];
  for (let f = 0; f < 7; f++) {
    const t = performance.now();
    view.stage.render(1 / 60);
    // Reading a pixel waits until everything is drawn.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    times.push(performance.now() - t);
  }
  if (s.status !== "wave") throw new Error("the fight is over, nothing was measured");
  return {
    aliens: s.aliens.length, "sim ms per tick": middle(sim), "view script ms per frame": middle(draw), "slowest of 20": draw[Math.floor(frames * 0.95)],
    "picture ms": times.sort((a, b) => a - b)[3], "draw calls": calls, triangles,
  };
}, { towers, aliens: [...aliens], settle: builder || race ? 90 : 0 });
console.log(quality, builder ?? "", race ?? "", result);
await browser.close();
