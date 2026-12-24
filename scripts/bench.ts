import { homeRun } from "../src/run/sample";
import type { Game } from "../src/sim/game";
import type { BoardView } from "../src/render/view";
import { choose } from "../src/run/run";
import { launch } from "./browser";

/**
 * Load of a full board: 200 aliens with four mutations and 40 hybrids. Draw calls, triangles and script time carry over to a real GPU;
 * the frame rate does not (software WebGL here). For that open the game with `?fps`.
 * `-- high cinder-gate` takes that mission instead of a run's first.
 * `picture ms` is the whole picture down to its last pixel: only good for comparing two versions on one machine (`GAME=<url>` measures another one).
 * `-- leak` instead switches quality and mission twelve times and fails if anything on the GPU piles up.
 */
type Hook = { __xeno: { game: Game; view: BoardView } };
const [quality = "high", mission] = process.argv.slice(2).filter((a) => a !== "--");
if (quality === "leak") {
  await (await import("./leak")).checkLeaks();
  process.exit();
}
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const run = { ...choose(homeRun(1), 0), swarm: { plating: 3, heatscale: 2, frenzy: 2, regrowth: 1 }, hybrids: { railgun: "chitin", mortar: "spore", arc: "synapse", acid: "chitin", flak: "spore", cryo: "synapse" } };
await page.addInitScript((text) => localStorage.setItem("xeno:run", text), JSON.stringify(run));
await page.goto(`${process.env.GAME ?? "http://localhost:4180/"}?quality=${quality}${mission ? `&mission=${mission}` : ""}`);
await page.waitForFunction("window.__xeno");
if (!mission) await page.evaluate("window.__xeno.enter()");
const result = await page.evaluate(() => {
  const { game, view } = (window as never as Hook).__xeno;
  const s = game.state;
  s.ore = 1e6;
  for (let y = 0; y < 13; y++) for (let x = 0; x < 20 && s.towers.length < 40; x++) game.command({ type: "build", tower: (["railgun", "mortar", "arc", "acid", "flak", "cryo"] as const)[(x + y) % 6], x, y });
  s.wave = game.mission.waves.length - 1;
  game.command({ type: "wave" });
  s.spawns = [];
  for (let i = 0; i < 200; i++) s.aliens.push({ id: s.nextId++, kind: (["skitter", "mite", "gnawer", "drifter", "mite", "broodsac", "skitter", "bulwark"] as const)[i % 8], hp: 1e6, maxHp: 2e6, distance: (i / 200) * 46, pace: 1, act: 0 });
  const { renderer } = view.stage;
  renderer.info.autoReset = false;
  let sim = 0;
  let draw = 0;
  const frames = 6;
  for (let f = 0; f < frames; f++) {
    let t = performance.now();
    game.tick();
    game.tick();
    sim += performance.now() - t;
    renderer.info.reset();
    // Only the work of the script: the picture itself is skipped.
    const { render } = view.stage;
    view.stage.render = () => {};
    t = performance.now();
    view.consume(game.drain());
    view.render(0.5, 1 / 60, 1 / 60);
    draw += performance.now() - t;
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
  return { "sim ms per tick": sim / frames / 2, "view script ms per frame": draw / frames, "picture ms": times.sort((a, b) => a - b)[3], "draw calls": calls, triangles };
});
console.log(quality, result);
await browser.close();
