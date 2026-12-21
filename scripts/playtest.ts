import assert from "node:assert/strict";
import type { Game } from "../src/sim/game";
import type { BoardView } from "../src/render/view";
import { launch } from "./browser";

/** Plays through the interface with real mouse and keyboard input (`npm run dev` running). Fails on any page error. */
type Hook = { __xeno: { game: Game; view: BoardView } };
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto("http://localhost:4180/?quality=low");
await page.waitForFunction("window.__xeno");
await page.waitForTimeout(500);

// The first pictures were real, so shader errors show; from here on only the interface matters and software WebGL is slow.
const skipPictures = () => page.evaluate(() => void ((window as never as Hook).__xeno.view.stage.render = () => {}));
await skipPictures();

const state = () => page.evaluate(() => (window as never as Hook).__xeno.game.state);
const cell = (x: number, y: number) => page.evaluate(([x, y]) => (window as never as Hook).__xeno.view.project({ x, y }), [x, y]);
const click = async (x: number, y: number) => {
  const p = await cell(x, y);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(150);
};
const step = (name: string) => console.log("ok", name);

await page.click('[data-tool="railgun"]');
await click(4, 2);
assert.deepEqual((await state()).towers.map((t) => [t.kind, t.x, t.y]), [["railgun", 4, 2]]);
step("build with the mouse");
await page.keyboard.press("1");
await click(5, 2);
assert.equal((await state()).towers.length, 1);
assert.match(await page.locator(".toast").innerText(), /can't build/);
step("the path refuses a tower and says why");
await page.keyboard.press("Escape");
await page.keyboard.press("3");
await click(7, 5);
assert.equal((await state()).drills.length, 1);
step("drill on a deposit");
await click(4, 2);
assert.match(await page.locator(".card").innerText(), /Railgun/);
await page.click('[data-a="upgrade"]');
await page.waitForTimeout(150);
assert.equal((await state()).towers[0].level, 2);
await page.click('[data-priority="strong"]');
assert.equal((await state()).towers[0].priority, "strong");
step("select, upgrade, target priority");
await page.keyboard.press("n");
await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.aliens.length > 0);
await page.keyboard.press("Space");
await page.waitForTimeout(200);
const { tick } = await state();
await page.waitForTimeout(400);
assert.equal((await state()).tick, tick);
await page.keyboard.press("Space");
await page.waitForFunction((t) => (window as never as Hook).__xeno.game.state.tick > t, tick);
step("wave starts, pauses and resumes");
await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.mined > 0, null, { timeout: 20000 });
step("the drill pays ore");
await page.click('[data-a="sell"]');
await page.waitForTimeout(150);
assert.equal((await state()).towers.length, 0);
step("sell");
await page.evaluate(() => {
  const { game } = (window as never as Hook).__xeno;
  for (let i = 0; i < 20000 && game.state.status !== "lost"; i++) if (game.state.status === "ready") game.command({ type: "wave" }); else game.tick();
});
await page.click('[data-a="restart"]');
await page.waitForTimeout(800);
const fresh = await state();
assert.deepEqual([fresh.status, fresh.wave, fresh.towers.length], ["ready", 0, 0]);
step("losing shows the end, Play again starts over");
assert.deepEqual(errors, []);
await browser.close();
