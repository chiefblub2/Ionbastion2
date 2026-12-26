import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import type { Page } from "playwright-core";
import { choose, finishMission, leaveCamp, meet, splice, takeRelic, type Outcome, type Run } from "../src/run/run";
import { onPaper, wayInto, homeRun } from "../src/run/sample";
import type { Game } from "../src/sim/game";
import type { BoardView } from "../src/render/view";
import type { Command } from "../src/sim/types";
import { launch } from "./browser";

/**
 * Plays with real fingers on phone sizes and walks through the menus (`npm run dev` running). Fails when the interface
 * hides the board, something overflows, a button is too small or a gesture builds by accident. Pictures go to `shots/phone-*`.
 */
type Hook = { __xeno: { game: Game; view: BoardView; command: (c: Command) => unknown; go: (run: Run) => void } };
/** Width, height, what the notch takes at each side, how far the phone is turned (none: unknown), and the smallest a cell may be: width in front, height on average. */
const SIZES: [number, number, number, number | undefined, number, number][] = [[667, 375, 0, 90, 20, 17], [874, 340, 59, 90, 25.5, 21], [874, 378, 62, -90, 25.5, 21], [874, 377, 62, undefined, 23.5, 20], [956, 440, 62, 90, 30, 24.5]];
const browser = await launch();
const errors: string[] = [];
mkdirSync("shots", { recursive: true });

const won = (dealt: Partial<Outcome["dealt"]>): Outcome => ({ status: "won", core: 14, kills: 118, mined: 640, dealt: { kinetic: 0, thermal: 0, shock: 0, acid: 0, ...dealt } });
function screens() {
  const out: Record<string, Run | undefined> = { title: undefined };
  let run = (out.reward = finishMission(choose(homeRun(5), 0), won({ kinetic: 9 })));
  run = out.map = takeRelic(run, run.offers[0]);
  run = out.harvest = finishMission(choose(run, 0), won({ kinetic: 9, thermal: 5, shock: 3, acid: 2 }));
  run = out.camp = choose(takeRelic(run, run.offers[1]), 0);
  run = out.elite = leaveCamp(splice(run, "railgun", (["chitin", "spore", "synapse"] as const).find((g) => run.genomes[g])!));
  out.act = wayInto(2, 5);
  out.race = takeRelic(out.act, out.act.offers[0]);
  const rifts = (out["map-rifts"] = meet(out.race, "ember"));
  out.boss = onPaper(rifts, (r) => r.column === 5 && r.phase === "map");
  out["camp-crew"] = { ...onPaper(rifts, (r) => r.phase === "camp"), relics: ["crew", "optics"], core: 9, genomes: { chitin: 3, spore: 2, synapse: 2 } };
  const hive = meet(takeRelic((out["act-3"] = wayInto(3, 5)), out["act-3"].offers[0]), "hive");
  out["map-hive"] = onPaper(hive, (r) => r.column === 1);
  out["camp-twin"] = { ...onPaper(hive, (r) => r.phase === "camp"), hybrids: { railgun: "chitin", mortar: "chitin", arc: "synapse", flak: "spore" }, potent: ["mortar"], twins: { arc: "spore" }, genomes: { chitin: 4, spore: 7, synapse: 5 } };
  out.won = onPaper(rifts, (r) => r.phase === "won");
  out.result = finishMission(choose(run, 1), { ...won({}), status: "lost", core: 0 });
  return out;
}

async function open(width: number, height: number, notch: number, angle?: number) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  context.setDefaultTimeout(30000);
  const page = await context.newPage();
  await page.addInitScript((angle) => Object.defineProperty(window, "orientation", { get: () => (innerWidth > innerHeight ? angle : 0) }), angle ?? 0);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:4180/?quality=low", { timeout: 60000 });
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
  if (notch) await page.addStyleTag({ content: `:root { --notch-l: ${notch}px !important; --notch-r: ${notch}px !important; --sb: 21px !important; }` });
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  return page;
}

/** Visible buttons under 44 pixels, whatever leaves the screen sideways, and code that shows up as text. */
const flaws = (page: Page) =>
  page.evaluate(() => {
    const seen = (e: Element) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
    const name = (e: Element) => `${e.className || e.tagName} "${e.textContent!.trim().slice(0, 20)}"`;
    const all = [...document.querySelectorAll(".hud *, .screen *, .lesson, .lesson *")].filter(seen);
    return [
      ...all.filter((e) => e.matches("button")).filter((e) => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map((e) => `small: ${name(e)}`),
      ...all.filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).map((e) => `outside: ${name(e)}`),
      ...all.filter((e) => !e.children.length && /\$\{|\bundefined\b|\bNaN\b|\[object/.test(e.textContent!)).map((e) => `code: ${name(e)}`),
    ];
  });

/** What overlaps or is cut off in the tower tiles, and gaps in the box of buttons. */
const tiles = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const box = (e: Element) => {
      // The text itself, not the cell of the grid around it.
      const range = document.createRange();
      range.selectNodeContents(e);
      return (e.tagName === "IMG" ? e : range).getBoundingClientRect();
    };
    for (const tool of document.querySelectorAll(".tool")) {
      const parts = [...tool.querySelectorAll("img, b, small, .mark")].map((e) => ({ is: e.className || e.tagName, r: box(e) }));
      const t = tool.getBoundingClientRect();
      for (const [i, { is, r }] of parts.entries()) {
        if (r.left < t.left - 0.5 || r.right > t.right + 0.5 || r.top < t.top - 1 || r.bottom > t.bottom + 1) out.push(`${tool.className}: ${is} leaves the tile`);
        for (const o of parts.slice(i + 1)) if (Math.min(r.right, o.r.right) - Math.max(r.left, o.r.left) > 0.5 && Math.min(r.bottom, o.r.bottom) - Math.max(r.top, o.r.top) > 2.5) out.push(`${tool.className}: ${is} covers ${o.is}`);
      }
    }
    const controls = document.querySelector(".controls")!.getBoundingClientRect();
    const filled = [...document.querySelectorAll(".controls > button")].map((b) => b.getBoundingClientRect()).reduce((sum, r) => sum + r.width * r.height, 0);
    if (filled < controls.width * controls.height * 0.8) out.push("the box of buttons has a gap");
    return out;
  });

async function picture(page: Page, name: string) {
  await page.evaluate(() => void ((window as never as { __draw: number }).__draw = 2));
  await page.waitForFunction("window.__draw === 0");
  await page.screenshot({ path: `shots/phone-${name}.png` });
}

async function mission(width: number, height: number, notch: number, angle: number | undefined, wide: number, tall: number) {
  const size = `${width}x${height}`;
  const page = await open(width, height, notch, angle);
  const shot = (name: string) => picture(page, `${size}-${name}`);
  await page.tap('[data-a="new"]');
  await page.tap('[data-a="start"]');
  // Always the same board.
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), choose(homeRun(5), 0));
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
  /** The text of a hint stands beside its field, whole on the screen. */
  const told = async (name: string) => {
    await page.waitForTimeout(300);
    assert.deepEqual(await flaws(page), [], `${size} hint ${name}`);
    const lesson = page.locator(".lesson:visible");
    if (!(await lesson.count())) return;
    const [lit, words] = (await Promise.all([page.locator(".lit:visible"), lesson].map((l) => l.boundingBox()))) as { x: number; y: number; width: number; height: number }[];
    // The frame stands a little outside its field.
    const over = Math.min(Math.min(lit.x + lit.width, words.x + words.width) - Math.max(lit.x, words.x), Math.min(lit.y + lit.height, words.y + words.height) - Math.max(lit.y, words.y));
    assert.ok(over <= 7, `${size} hint ${name}: the text covers its field`);
    assert.ok(words.y >= 0 && words.y + words.height <= height, `${size} hint ${name}: the text leaves the screen`);
  };
  /** Reads all hints before the first wave, mission after mission (another seed makes another one), until nothing is new. */
  const learnAll = async (run: Run) => {
    for (let i = 0; ; i++) {
      await page.evaluate((run) => (window as never as Hook).__xeno.go(run), { ...run, seed: run.seed + i });
      await page.waitForTimeout(500);
      const button = page.locator('.hud [data-a="tour-next"]:visible, .guide [data-a="heed"]:visible');
      if (!(await button.count())) return;
      assert.ok(i < 5, "a hint comes back");
      for (let step = 1; await button.count(); step++) {
        await told(`${i}-${step}`);
        await shot(`hint-${i}-${step}`);
        await button.tap();
        await page.waitForTimeout(150);
      }
    }
  };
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
  assert.ok(Math.min(...ys) >= 4 && Math.max(...ys) <= height - (notch ? 21 : 0) - 4, "the board leaves the screen");
  assert.ok(Math.abs(Math.min(...xs) - free[0] - (free[1] - Math.max(...xs))) < 2, "the board is not centred between the columns");
  const row = (Math.max(...ys) - Math.min(...ys)) / 13;
  assert.ok(cell >= wide && row >= tall, `cells of ${cell.toFixed(1)} by ${row.toFixed(1)} px are too small`);
  if (notch) {
    const room = await page.evaluate(() => [document.querySelector(".top")!.getBoundingClientRect().left, innerWidth - document.querySelector(".bottom")!.getBoundingClientRect().right]);
    assert.deepEqual(room.map(Math.round), [angle === -90 ? 34 : notch + 6, angle === 90 ? 34 : notch + 6], "the columns do not mind the cutout");
  }
  assert.deepEqual(await tiles(page), []);
  await shot("start");
  await told("build");

  await page.tap('[data-tool="railgun"]');
  await tap(spots[0]);
  assert.equal((await state()).towers.length, 0, "the first tap already built");
  await page.locator(".confirm").waitFor({ timeout: 4000 });
  await shot("place");
  await tap(spots[0]);
  assert.equal((await state()).towers.length, 1, "the second tap does not build");
  await page.tap('[data-tool="railgun"]');
  await tap({ x: spots[1].x + 0.3, y: spots[1].y - 0.3 });
  await page.tap(".confirm");
  assert.equal((await state()).towers.length, 2, "the check mark does not build");
  await told("start");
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
  assert.deepEqual(await tiles(page), []);
  await shot("zoom");
  await page.tap('[data-a="whole"]');
  await page.waitForTimeout(900);
  await page.tap('[data-tool="mortar"]');

  // An acid tower has the longest card.
  await page.tap('[data-tool="acid"]');
  await tap(spots[2]);
  await page.tap(".confirm");
  await tap(spots[2]);
  await page.locator(".card").waitFor({ timeout: 4000 });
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
  await page.locator(".forecast").waitFor({ timeout: 4000 });
  await shot("forecast");
  await page.tap('[data-a="more"]');
  assert.ok(!(await page.locator(".forecast").isVisible()));
  await page.locator('[data-a="menu"] >> nth=0').waitFor({ timeout: 4000 });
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
  await page.locator(".turn").waitFor({ timeout: 4000 });
  if (height === 340) await picture(page, "upright-mission");
  await page.setViewportSize({ width, height });
  await page.waitForFunction((t) => (window as never as Hook).__xeno.game.state.tick > t, tick);

  // Against a changed swarm: the news leave the columns free, and the fullest card still shows its buttons.
  await learnAll({ ...choose(screens().elite!, 0), swarm: { mucus: 2 }, hybrids: {} });
  await learnAll({ ...choose(screens().elite!, 0), swarm: { mucus: 2, plating: 1, frenzy: 1 }, hybrids: { acid: "chitin" as const } });
  const news = (await page.locator(".news").boundingBox())!;
  const between = await page.evaluate(() => [document.querySelector(".top")!.getBoundingClientRect().right, document.querySelector(".bottom")!.getBoundingClientRect().left]);
  assert.ok(news.x >= between[0] && news.x + news.width <= between[1] && news.height < height * 0.25, "the news cover the columns or a quarter of the board");
  assert.deepEqual(await tiles(page), []);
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
  await page.locator(".card .verdict").waitFor({ timeout: 4000 });
  assert.ok(!(await page.locator(".news").isVisible()));
  assert.deepEqual(await flaws(page), []);
  for (const b of await page.locator(".card .acts button").all()) assert.ok((await b.boundingBox())!.y + 44 <= height - (notch ? 21 : 0), "a button of the full card lies below the screen");
  await shot("card-resisted");
  await page.context().close();
  console.log("ok", size, "mission");
}

/** A first mission in which the player does only what the hints say: nothing gets through, and no two texts lie on each other. */
async function guide(width: number, height: number, notch: number, angle?: number) {
  const size = `${width}x${height}`;
  const page = await open(width, height, notch, angle);
  await page.tap('[data-a="new"]');
  await page.tap('[data-a="start"]');
  const state = () => page.evaluate(() => (window as never as Hook).__xeno.game.state);
  const shown = new Set<string>();
  /** Looks at the screen, the first time a text is there. */
  const look = async (name: string) => {
    if (shown.has(name)) return;
    shown.add(name);
    await picture(page, `${size}-guide-${shown.size}-${name}`);
    assert.deepEqual(await flaws(page), [], `${size} ${name}`);
    const boxes = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".lesson, .guide, .tip, .next, .card")].filter((e) => e.checkVisibility() && (e.className !== "next" || getComputedStyle(e).position === "absolute")).map((e) => ({ is: e.className, ...e.getBoundingClientRect().toJSON() })) as { is: string; left: number; right: number; top: number; bottom: number }[]);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(Math.min(a.right, b.right) <= Math.max(a.left, b.left) || Math.min(a.bottom, b.bottom) <= Math.max(a.top, b.top), `${size} ${name}: ${a.is} lies on ${b.is}`);
  };
  for (let i = 0; (await state()).wave < 5; i++) {
    assert.ok(i < 80, `${size}: the hints lead nowhere`);
    await page.waitForTimeout(250);
    // The hint follows the next picture, which may take a while with three windows at work.
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const { status, core, wave } = await state();
    assert.equal(core, 20, `${size}: aliens got through in wave ${wave}`);
    if (status === "wave") {
      await page.waitForTimeout(400);
      await look(`wave-${wave}`);
      // The rest of the wave without pictures.
      await page.evaluate(() => {
        const { game } = (window as never as Hook).__xeno;
        while (game.state.status === "wave") game.tick();
      });
      continue;
    }
    const next = page.locator('.hud [data-a="tour-next"]:visible, .guide [data-a="heed"]:visible');
    const text = await page.locator(".hud .lesson p:visible, .guide:not(.news):visible").allInnerTexts();
    const name = (text[0] ?? "none").replace(/[^a-z]+/gi, "-").slice(0, 28);
    await look(name);
    if (await next.count()) {
      // The wave's window is read alone.
      await page.tap(".learning");
      await page.locator(".forecast").waitFor({ timeout: 4000 });
      await page.waitForTimeout(200);
      await look("forecast");
      await page.tap(".wave");
      await page.waitForTimeout(200);
      await next.tap();
      continue;
    }
    if (!text.length) {
      await page.tap('footer [data-a="wave"]');
      continue;
    }
    // Presses what is lit: a button, or a cell of the board, there twice to build.
    const lit = (await page.locator(".hud .lit").boundingBox())!;
    const [x, y] = [lit.x + lit.width / 2, lit.y + lit.height / 2];
    const placing = await page.evaluate(() => !!document.querySelector(".tool.active"));
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(200);
    if (placing) {
      await page.locator(".confirm").waitFor({ timeout: 4000 });
      await page.touchscreen.tap(x, y);
    } else if (await page.locator(".card").isVisible()) {
      await look("card");
      assert.ok(!(await page.locator(".hud .lit").isVisible()), `${size}: something is lit below the card`);
      await page.tap('.card [data-a="upgrade"]');
      await page.tap('.card [data-a="close"]');
    }
  }
  await page.context().close();
  console.log("ok", size, "guide", shown.size);
}

async function menus(width: number, height: number, notch: number, angle?: number) {
  const size = `${width}x${height}`;
  const page = await open(width, height, notch, angle);
  for (const [name, run] of Object.entries(screens())) {
    if (run) await page.evaluate((run) => (window as never as Hook).__xeno.go(run), run);
    await page.waitForTimeout(100);
    // On the way to a mission the workshop opens by itself.
    if (name === "map") {
      await picture(page, `${size}-shop-auto`);
      assert.deepEqual(await flaws(page), [], `${size} workshop by itself`);
      const on = (await page.locator('[data-a="close-shop"]').boundingBox())!;
      assert.ok(on.x >= 0 && on.x + on.width <= width && on.y >= 0 && on.height >= 44, `${size} workshop: the way on is out of sight`);
      // The tour lights one field after the other, and its text never covers it.
      const tour = async (field: string, tap: string, of = "") => {
        await page.waitForTimeout(350);
        const step = await page.locator(".lesson:visible b").first().innerText();
        await picture(page, `${size}-tour-${of.trim()}${step[0]}`);
        assert.deepEqual(await flaws(page), [], `${size} tour ${step}`);
        const [on, words] = (await Promise.all([field, ".lesson"].map((q) => page.locator(`${q}:visible`).first().boundingBox()))) as { x: number; y: number; width: number; height: number }[];
        const over = Math.min(Math.min(on.x + on.width, words.x + words.width) - Math.max(on.x, words.x), Math.min(on.y + on.height, words.y + words.height) - Math.max(on.y, words.y));
        assert.ok(over <= 0, `${size} tour ${step}: the text covers ${Math.round(over)} px of ${field}`);
        assert.ok(words.y >= 0 && words.y + words.height <= height, `${size} tour ${step}: the text leaves the screen`);
        await page.locator(`${tap}:visible`).first().tap();
      };
      await tour(".strip .genomes", '[data-a="tour-next"]');
      await tour(".racks", '[data-rack="railgun"]');
      await tour(".genes", ".gene.can");
      await tour(".details", '[data-a="tour-next"]');
      await tour('[data-a="install"]', '[data-a="install"]');
      await tour(".slots", '[data-a="tour-next"]');
      await tour('[data-a="close-shop"]', '[data-a="close-shop"]');
      await tour(".stop .special", '[data-a="tour-next"]', "map ");
      await tour(".stop .match", '[data-a="tour-next"]', "map ");
      await tour('[data-a="details"]', '[data-a="tour-next"]', "map ");
      await page.evaluate((run) => (window as never as Hook).__xeno.go(run), run!);
    }
    if (name === "camp") {
      await page.waitForTimeout(350);
      assert.ok(await page.locator(".lesson:visible").count(), `${size}: the first camp is not explained`);
      await picture(page, `${size}-camp-hint`);
      assert.deepEqual(await flaws(page), [], `${size} camp hint`);
      await page.locator('[data-a="tour-skip"]:visible').tap();
    }
    // Rewards come in steps; the last one offers the relics.
    for (let step = 0, more = true; more; step++) {
      await picture(page, `${size}-${name}${step || ""}`);
      assert.deepEqual(await flaws(page), [], `${size} ${name} ${step}`);
      const relics = (await page.locator(".relic").count()) > 0;
      const cards = relics ? ".relic" : name === "race" ? ".race" : undefined;
      const box = (await page.locator(cards ?? ".screen .go").first().boundingBox())!;
      assert.ok(box.y >= 0 && box.y + (cards ? 40 : box.height) <= height, `${size} ${name} ${step}: the way on is out of sight at ${Math.round(box.y)}`);
      const gains = page.locator(".gains");
      if (await gains.isVisible()) {
        const { y, height: h } = (await gains.boundingBox())!;
        assert.ok(y + h <= box.y + 1, `${size} ${name}: the button covers ${Math.round(y + h - box.y)} px of the reward`);
      }
      more = await page.locator('[data-a="step"]').isVisible();
      if (more) await page.tap('[data-a="step"]');
    }
    if (["map", "camp-twin"].includes(name)) {
      await page.tap('[data-a="shop"]');
      // On the smallest phones its text lies over some of the towers until it is closed.
      const twin = page.locator('[data-a="tour-skip"]:visible');
      if (await twin.count()) {
        await picture(page, `${size}-twin-hint`);
        assert.deepEqual(await flaws(page), [], `${size} second genome`);
        await twin.tap();
      }
      for (const [i, taps] of (name === "map" ? [[], ['[data-place="barrel"]', '[data-pick="long-rail"]'], ['[data-pick="spore"]']] : [['[data-rack="arc"]', '[data-pick="chitin"]']]).entries()) {
        for (const t of taps) await page.tap(t);
        await picture(page, `${size}-shop-${name}${i || ""}`);
        assert.deepEqual(await flaws(page), [], `${size} workshop ${name} ${i}`);
        const go = (await page.locator('[data-a="install"]').boundingBox())!;
        assert.ok(go.y >= 0 && go.y + go.height <= height, `${size} workshop: the button is out of sight at ${Math.round(go.y)}`);
        const stand = (await page.locator(".turntable").boundingBox())!;
        assert.ok(stand.width > 180 && stand.height > 90, `${size} workshop: ${Math.round(stand.width)}x${Math.round(stand.height)} is too little for the tower`);
      }
      await page.tap('[data-a="close-shop"]');
    }
    if (name !== "map") continue;
    // Both ways to start stand on the first screen, with nothing to scroll for; the rest only when asked for.
    const cards = await page.locator(".stop").evaluateAll((all) => all.map((e) => e.getBoundingClientRect().bottom));
    if (width > height) assert.ok(Math.max(...cards) <= height, `${size}: the missions need ${Math.round(Math.max(...cards) - height)} px more than there is`);
    await page.tap('[data-a="details"] >> nth=0');
    await picture(page, `${size}-map-details`);
    assert.deepEqual(await flaws(page), [], `${size} details`);
    await page.tap('[data-a="details"] >> nth=0');
    await page.evaluate(() => document.querySelector(".screen")!.scrollTo(0, 0));
    await page.tap(".relics i");
    assert.ok(await page.locator(".tip").isVisible(), "a relic does not explain itself on tap");
  }
  // Those runs stand in the record now, so the title leads further.
  // With an open run it has one more button.
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), screens().map!);
  await page.tap('[data-a="close-shop"]');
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

/** A tablet has the layout of the desktop: the bars, the modifiers and the card of a tower fit, with buttons for fingers. */
async function tablet(width: number, height: number) {
  const size = `${width}x${height}`;
  const page = await open(width, height, 0);
  const run = onPaper(homeRun(5), (r) => r.phase === "mission" && r.column === 5);
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), run);
  await page.waitForTimeout(700);
  assert.deepEqual(await flaws(page), [], size);
  await picture(page, `${size}-mission`);
  await page.tap('[data-a="mods"]');
  const box = (await page.locator(".mods").boundingBox())!;
  assert.ok(box.y >= 0 && box.y + box.height <= height, `${size}: the modifiers leave the screen`);
  assert.deepEqual(await flaws(page), [], `${size} modifiers`);
  for (const line of await page.locator(".mods .hybrid small").all()) assert.ok((await line.boundingBox())!.width > 90, `${size}: a line of the modifiers is squeezed`);
  await picture(page, `${size}-modifiers`);
  await page.context().close();
  console.log("ok", size, "mission");
}

/** The last ones are narrow windows, just wider than a phone held upright. */
const TABLETS: [number, number][] = [[1180, 820], [820, 1180], [744, 1133], [610, 900]];
/** `-- mission`, `-- guide` (the first mission by its hints) or `-- menus` runs one part, a number like `874` one size. */
const [what = "", only = ""] = [/^[a-z]+$/, /^\d+$/].map((r) => process.argv.slice(2).find((a) => r.test(a)));
const sizes = SIZES.filter(([w]) => !only || w === Number(only));
const jobs = [...(what && what !== "guide" ? [] : sizes.map(([w, h, notch, angle]) => () => guide(w, h, notch, angle))), ...(what && what !== "mission" ? [] : sizes.map((s) => () => mission(...s))), ...(what && what !== "menus" ? [] : [...sizes, ...(only && only !== "402" ? [] : [[402, 740, 0] as const])].map((s) => () => menus(...(s as unknown as [number, number, number, number | undefined]))))];
for (const [w, h] of TABLETS) if (!only || w === Number(only)) jobs.push(...(what && what !== "mission" ? [] : [() => tablet(w, h)]), ...(what && what !== "menus" ? [] : [() => menus(w, h, 0)]));
const failed: unknown[] = [];
// Three at a time: software WebGL is hungry.
await Promise.all([0, 1, 2].map(async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job().catch((e) => failed.push(e)); }));
await browser.close();
for (const e of failed) console.error((e as Error).stack!.split("\n").slice(0, 24).join("\n"));
assert.deepEqual(errors, []);
process.exit(failed.length ? 1 : 0);
