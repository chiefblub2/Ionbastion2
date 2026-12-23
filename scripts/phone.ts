import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import type { Page } from "playwright-core";
import { choose, finishMission, leaveCamp, newRun, splice, takeRelic, type Outcome, type Run } from "../src/run/run";
import { onPaper, wayInto } from "../src/run/sample";
import type { Game } from "../src/sim/game";
import type { BoardView } from "../src/render/view";
import type { Command } from "../src/sim/types";
import { launch } from "./browser";

/**
 * Plays with real fingers on phone sizes and walks through the menus (`npm run dev` running). Fails when the interface
 * hides the board, something overflows, a button is too small or a gesture builds by accident. Pictures go to `shots/phone-*`.
 */
type Hook = { __xeno: { game: Game; view: BoardView; command: (c: Command) => unknown; go: (run: Run) => void } };
/** Width, height, and what the notch takes at each side. */
const SIZES: [number, number, number][] = [[667, 375, 0], [874, 340, 59], [956, 440, 62]];
const browser = await launch();
const errors: string[] = [];
mkdirSync("shots", { recursive: true });

const won = (dealt: Partial<Outcome["dealt"]>): Outcome => ({ status: "won", core: 14, kills: 118, mined: 640, dealt: { kinetic: 0, thermal: 0, shock: 0, acid: 0, ...dealt } });
function screens() {
  const out: Record<string, Run | undefined> = { title: undefined };
  let run = (out.reward = finishMission(choose(newRun(5), 0), won({ kinetic: 9 })));
  run = out.map = takeRelic(run, run.offers[0]);
  run = out.harvest = finishMission(choose(run, 0), won({ kinetic: 9, thermal: 5, shock: 3, acid: 2 }));
  run = out.camp = choose(takeRelic(run, run.offers[1]), 0);
  run = out.elite = leaveCamp(splice(run, "railgun", (["chitin", "spore", "synapse"] as const).find((g) => run.genomes[g])!));
  out.act = wayInto(2, 5);
  const rifts = (out["map-rifts"] = takeRelic(out.act, out.act.offers[0]));
  out.boss = onPaper(rifts, (r) => r.column === 5 && r.phase === "map");
  out["camp-crew"] = { ...onPaper(rifts, (r) => r.phase === "camp"), relics: ["crew", "optics"], core: 9, genomes: { chitin: 3, spore: 2, synapse: 2 } };
  const hive = takeRelic((out["act-3"] = wayInto(3, 5)), out["act-3"].offers[0]);
  out["map-hive"] = onPaper(hive, (r) => r.column === 1);
  out["camp-twin"] = { ...onPaper(hive, (r) => r.phase === "camp"), hybrids: { railgun: "chitin", mortar: "chitin", arc: "synapse", flak: "spore" }, potent: ["mortar"], twins: { arc: "spore" }, genomes: { chitin: 4, spore: 7, synapse: 5 } };
  out.won = onPaper(rifts, (r) => r.phase === "won");
  out.result = finishMission(choose(run, 1), { ...won({}), status: "lost", core: 0 });
  return out;
}

async function open(width: number, height: number, notch: number) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  context.setDefaultTimeout(15000);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:4180/?quality=low");
  await page.waitForFunction("window.__xeno");
  // Software WebGL is slow: a picture is drawn only when one is taken.
  await page.evaluate(() => {
    const w = window as never as Hook & { __draw: number };
    const stage = Object.getPrototypeOf(w.__xeno.view.stage) as { render: (dt: number) => void };
    const { render } = stage;
    w.__draw = 0;
    stage.render = function (dt) {
      if (w.__draw > 0 && w.__draw--) render.call(this, dt);
    };
  });
  if (notch) await page.addStyleTag({ content: `:root { --sl: ${notch}px !important; --sr: ${notch}px !important; --sb: 21px !important; }` });
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  return page;
}

/** Visible buttons under 44 pixels, and whatever leaves the screen sideways. */
const flaws = (page: Page) =>
  page.evaluate(() => {
    const seen = (e: Element) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
    const name = (e: Element) => `${e.className || e.tagName} "${e.textContent!.trim().slice(0, 20)}"`;
    const all = [...document.querySelectorAll(".hud *, .screen *")].filter(seen);
    return [
      ...all.filter((e) => e.matches("button")).filter((e) => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map((e) => `small: ${name(e)}`),
      ...all.filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).map((e) => `outside: ${name(e)}`),
    ];
  });

async function picture(page: Page, name: string) {
  await page.evaluate(() => void ((window as never as { __draw: number }).__draw = 2));
  await page.waitForFunction("window.__draw === 0");
  await page.screenshot({ path: `shots/phone-${name}.png` });
}

async function mission(width: number, height: number, notch: number) {
  const size = `${width}x${height}`;
  const page = await open(width, height, notch);
  const shot = (name: string) => picture(page, `${size}-${name}`);
  await page.tap('[data-a="new"]');
  // Always the same board.
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), choose(newRun(5), 0));
  await page.waitForTimeout(700);
  /** Free cells near the middle, far from each other. */
  const spots = await page.evaluate(() => {
    const { game } = (window as never as Hook).__xeno;
    const { width, cells } = game.mission.map;
    const out: { x: number; y: number }[] = [];
    const free = cells.map((_, i) => ({ x: i % width, y: Math.floor(i / width) })).filter((p) => !game.blocked(p.x, p.y));
    for (const p of free.sort((a, b) => Math.hypot(a.x - 9, a.y - 6) - Math.hypot(b.x - 9, b.y - 6))) if (out.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 2)) out.push(p);
    return out;
  });
  const state = () => page.evaluate(() => (window as never as Hook).__xeno.game.state);
  const at = (p: { x: number; y: number }) => page.evaluate((p) => (window as never as Hook).__xeno.view.project(p), p);
  const tap = async (p: { x: number; y: number }) => {
    const { x, y } = await at(p);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(120);
  };

  // The board lies between the columns, whole and as large as possible.
  const corners = await Promise.all([[-0.5, -0.5], [19.5, -0.5], [-0.5, 12.5], [19.5, 12.5]].map(([x, y]) => at({ x, y })));
  const free = await page.evaluate(() => [document.querySelector(".top")!.getBoundingClientRect().right, document.querySelector(".bottom")!.getBoundingClientRect().left]);
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const cell = (Math.max(...xs) - Math.min(...xs)) / 20;
  console.log(size, `cell ${cell.toFixed(1)} px, board ${xs.map(Math.round)} / ${ys.map(Math.round)}, free ${free.map(Math.round)}`);
  assert.ok(Math.min(...xs) >= free[0] - 2 && Math.max(...xs) <= free[1] + 2, "the columns hide a part of the board");
  assert.ok(Math.min(...ys) >= -2 && Math.max(...ys) <= height + 2, "the board leaves the screen");
  await shot("start");
  assert.deepEqual(await flaws(page), []);

  await page.tap('[data-tool="railgun"]');
  await tap(spots[0]);
  assert.equal((await state()).towers.length, 0, "the first tap already built");
  assert.ok(await page.locator(".confirm").isVisible());
  await shot("place");
  await tap(spots[0]);
  assert.equal((await state()).towers.length, 1, "the second tap does not build");
  await page.tap('[data-tool="railgun"]');
  await tap({ x: spots[1].x + 0.3, y: spots[1].y - 0.3 });
  await page.tap(".confirm");
  assert.equal((await state()).towers.length, 2, "the check mark does not build");
  await page.evaluate(() => ((window as never as Hook).__xeno.game.state.ore += 500));

  // Two fingers zoom, one pans; neither builds.
  await page.tap('[data-tool="mortar"]');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const mid = await at({ x: 13, y: 6 });
  await touch("touchStart", [[mid.x - 30, mid.y]]);
  await touch("touchStart", [[mid.x - 30, mid.y], [mid.x + 30, mid.y]]);
  for (let i = 1; i <= 6; i++) await touch("touchMove", [[mid.x - 30 - i * 5, mid.y], [mid.x + 30 + i * 5, mid.y]]);
  await touch("touchEnd", []);
  await page.waitForTimeout(200);
  const after = await at({ x: 13, y: 6 });
  assert.ok(Math.hypot(after.x - mid.x, after.y - mid.y) < 6, `the ground slips from under the fingers by ${Math.hypot(after.x - mid.x, after.y - mid.y).toFixed(1)} px`);
  await touch("touchStart", [[mid.x, mid.y]]);
  for (let i = 1; i <= 5; i++) await touch("touchMove", [[mid.x - i * 8, mid.y]]);
  await touch("touchEnd", []);
  await page.waitForTimeout(200);
  const moved = await at({ x: 13, y: 6 });
  assert.ok(Math.abs(moved.x - after.x + 40) < 6, "one finger does not pan the zoomed board");
  assert.equal((await state()).towers.length, 2, "a gesture built a tower");
  assert.ok(!(await page.locator(".confirm").isVisible()));
  await shot("zoom");
  await page.tap('[data-a="whole"]');
  await page.waitForTimeout(900);
  await page.tap('[data-tool="mortar"]');

  // An acid tower has the longest card.
  await page.tap('[data-tool="acid"]');
  await tap(spots[2]);
  await page.tap(".confirm");
  await tap(spots[2]);
  assert.ok(await page.locator(".card").isVisible());
  assert.deepEqual(await flaws(page), []);
  const buttons = await page.locator(".card .acts button").all();
  for (const b of buttons) assert.ok((await b.boundingBox())!.y + 44 <= height - (notch ? 21 : 0), "a button of the card lies below the screen");
  await shot("card");
  await page.tap(".seg .on");
  assert.equal((await state()).towers.at(-1)!.priority, "last");
  await page.tap('[data-a="upgrade"]');
  assert.equal((await state()).towers.at(-1)!.level, 2);
  await page.tap('[data-a="close"]');
  await page.tap(".wave");
  assert.ok(await page.locator(".forecast").isVisible());
  await shot("forecast");
  await page.tap('[data-a="more"]');
  assert.ok(!(await page.locator(".forecast").isVisible()));
  assert.ok(await page.locator('[data-a="menu"] >> nth=0').isVisible());
  assert.deepEqual(await flaws(page), []);
  await shot("more");
  await tap({ x: 18, y: 1 });
  await page.tap('footer [data-a="wave"]');
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.status === "wave");

  // Upright, the mission waits.
  await page.setViewportSize({ width: 402, height: 740 });
  await page.waitForTimeout(300);
  const { tick } = await state();
  await page.waitForTimeout(400);
  assert.equal((await state()).tick, tick, "the mission runs on while the phone is upright");
  assert.ok(await page.locator(".turn").isVisible());
  if (width === 874) await picture(page, "upright-mission");
  await page.setViewportSize({ width, height });
  await page.waitForFunction((t) => (window as never as Hook).__xeno.game.state.tick > t, tick);

  // Against a changed swarm: the news leave the columns free, and the fullest card still shows its buttons.
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), { ...choose(screens().elite!, 0), swarm: { mucus: 2, plating: 1, frenzy: 1 }, hybrids: { acid: "chitin" as const } });
  await page.waitForTimeout(500);
  const news = (await page.locator(".news").boundingBox())!;
  const between = await page.evaluate(() => [document.querySelector(".top")!.getBoundingClientRect().right, document.querySelector(".bottom")!.getBoundingClientRect().left]);
  assert.ok(news.x >= between[0] && news.x + news.width <= between[1] && news.height < height * 0.5, "the news cover the columns or half of the board");
  await shot("news");
  await page.tap('[data-a="more"]');
  assert.deepEqual(await flaws(page), []);
  await page.tap('[data-a="mods"]');
  const mods = (await page.locator(".mods").boundingBox())!;
  assert.ok(mods.x >= between[0] && mods.x + mods.width <= between[1] && mods.y + mods.height <= height, "the modifiers cover the columns");
  assert.deepEqual(await flaws(page), []);
  await shot("modifiers");
  await tap({ x: 18, y: 1 });
  assert.ok(!(await page.locator(".mods").isVisible()));
  const spot = await page.evaluate(() => {
    const { game, command } = (window as never as Hook).__xeno;
    for (let i = 5 * 20 + 6; ; i++) if (!game.blocked(i % 20, Math.floor(i / 20))) return command({ type: "build", tower: "acid", x: i % 20, y: Math.floor(i / 20) }) && { x: i % 20, y: Math.floor(i / 20) };
  });
  await tap(spot as { x: number; y: number });
  assert.ok(await page.locator(".card .verdict").isVisible());
  assert.ok(!(await page.locator(".news").isVisible()));
  assert.deepEqual(await flaws(page), []);
  for (const b of await page.locator(".card .acts button").all()) assert.ok((await b.boundingBox())!.y + 44 <= height - (notch ? 21 : 0), "a button of the full card lies below the screen");
  await shot("card-resisted");
  await page.context().close();
  console.log("ok", size, "mission");
}

async function menus(width: number, height: number, notch: number) {
  const size = `${width}x${height}`;
  const page = await open(width, height, notch);
  for (const [name, run] of Object.entries(screens())) {
    if (run) await page.evaluate((run) => (window as never as Hook).__xeno.go(run), run);
    await page.waitForTimeout(100);
    // Rewards come in steps; the last one offers the relics.
    for (let step = 0, more = true; more; step++) {
      await picture(page, `${size}-${name}${step || ""}`);
      assert.deepEqual(await flaws(page), [], `${size} ${name} ${step}`);
      const relics = (await page.locator(".relic").count()) > 0;
      const box = (await page.locator(relics ? ".relic" : ".screen .go").first().boundingBox())!;
      assert.ok(box.y >= 0 && box.y + (relics ? 40 : box.height) <= height, `${size} ${name} ${step}: the way on is out of sight at ${Math.round(box.y)}`);
      const adapts = page.locator(".adapts");
      if (await adapts.isVisible()) {
        const { y, height: h } = (await adapts.boundingBox())!;
        assert.ok(y + h <= box.y + 1, `${size} ${name}: the button covers ${Math.round(y + h - box.y)} px of the adaptation`);
      }
      more = await page.locator('[data-a="step"]').isVisible();
      if (more) await page.tap('[data-a="step"]');
    }
    if (name !== "map") continue;
    await page.tap(".relics i");
    assert.ok(await page.locator(".tip").isVisible(), "a relic does not explain itself on tap");
  }
  // Those runs stand in the record now, so the title leads further.
  // With an open run it has one more button.
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), screens().map!);
  for (const name of ["record", "new", "daily", "history"]) {
    if (name !== "new") await page.tap('.strip [data-a="title"]');
    if (name !== "record") await page.tap(`[data-a="${name}"]`);
    await picture(page, `${size}-${name}`);
    assert.deepEqual(await flaws(page), [], `${size} ${name}`);
    if (name === "record") assert.ok((await page.locator(".name > p").first().boundingBox())!.y >= 0 && (await page.locator(".best").boundingBox())!.y < height - 12, `${size}: the title does not fit`);
    if (name === "history") assert.ok((await page.locator(".runs tr").count()) > 2);
    else {
      const { y, height: h } = (await page.locator(".screen .go").last().boundingBox())!;
      assert.ok(y >= 0 && y + h <= height, `${size} ${name}: the way on is out of sight at ${Math.round(y)}`);
    }
  }
  await page.context().close();
  console.log("ok", size, "menus");
}

/** `-- mission` or `-- menus` runs one half, a number like `874` one size. */
const [what = "", only = ""] = [/^[a-z]+$/, /^\d+$/].map((r) => process.argv.slice(2).find((a) => r.test(a)));
const sizes = SIZES.filter(([w]) => !only || w === Number(only));
const jobs = [...(what === "menus" ? [] : sizes.map((s) => () => mission(...s))), ...(what === "mission" ? [] : [...sizes, ...(only && only !== "402" ? [] : [[402, 740, 0] as const])].map((s) => () => menus(...(s as [number, number, number]))))];
const failed: unknown[] = [];
// Three at a time: software WebGL is hungry.
await Promise.all([0, 1, 2].map(async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job().catch((e) => failed.push(e)); }));
await browser.close();
for (const e of failed) console.error((e as Error).message.split("\n").slice(0, 24).join("\n"));
assert.deepEqual(errors, []);
process.exit(failed.length ? 1 : 0);
