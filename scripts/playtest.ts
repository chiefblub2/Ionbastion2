import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PARTS } from "../src/content/parts";
import type { Game } from "../src/sim/game";
import type { BoardView } from "../src/render/view";
import type { Run } from "../src/run/run";
import { check } from "../src/telemetry/contract";
import type { EventName, Events } from "../src/telemetry/events";
import type { Entry } from "../src/telemetry/layer";
import { homeRun, onPaper, wayInto } from "../src/run/sample";
import type { Outbound } from "../src/telemetry/collector";
import { BUILDERS, BUILDER_IDS } from "../src/content/builders";
import { RACES, RACE_IDS } from "../src/content/races";
import { choose, meet, newRun, takeRelic } from "../src/run/run";
import { type RunRecord, newRecord, settle } from "../src/run/record";
import { launch } from "./browser";

/** Plays a whole run through the interface with real mouse and keyboard input (`npm run dev` running). Fails on any page error. Prints how long every step took. `-- acts` (or one, `-- act1` to `-- act3`, for small machines), `-- builders`, `-- races`, `-- faults`, `-- saves`, `-- keys` or `-- events` runs one part. `TRACE=<folder>` writes down what the checks of saves and events have seen. */
type Hook = { __xeno: { game: Game; view: BoardView; go(run: Run): void } };
const browser = await launch();
// All acts at once, each in a window of its own. The later ones start as runs that have just beaten the boss before.
const part = process.argv.slice(2).find((w) => ["acts", "act1", "act2", "act3", "builders", "races", "faults", "saves", "keys", "events"].includes(w));
if (!part || part === "acts") {
  // None plays before all are open: on a small machine the first would leave the others no time to load.
  const [first, second, third] = [await open(), await open(wayInto(2, 5)), await open(wayInto(3, 5))];
  await Promise.all([colony(first), rifts(second), hive(third)]);
}
if (part === "act1") await colony(await open());
if (part === "act2") await rifts(await open(wayInto(2, 5)));
if (part === "act3") await hive(await open(wayInto(3, 5)));
if (!part || part === "builders") await builders(await open());
if (!part || part === "races") await races(await open());
if (!part || part === "faults") await faults(await open());
if (!part || part === "keys") await keys(await open());
if (!part || part === "saves") await saves();
if (!part || part === "events") {
  await Promise.all([attempts(await visitor()), others(await visitor())]);
  await Promise.all([starts(), collectors(await visitor())]);
}
await browser.close();

/** A window with the game and everything a player does in it. */
async function open(run?: Run) {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 600 }, permissions: ["clipboard-read", "clipboard-write"] })).newPage();
  page.setDefaultNavigationTimeout(60000);
  if (run) await page.addInitScript((text) => localStorage.getItem("xeno:run") ?? localStorage.setItem("xeno:run", text), JSON.stringify(run));
  // Set as soon as the page offers the game, so a reload draws nothing either.
  await page.addInitScript(() => {
    let xeno: Hook["__xeno"];
    Object.defineProperty(window, "__xeno", {
      get: () => xeno,
      set(v) {
        xeno = v;
        if (sessionStorage.getItem("skip")) Object.getPrototypeOf(v.view.stage).render = () => {};
      },
    });
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("console", (m) => m.text().startsWith("Telemetry") && errors.push(m.text()));
  // The game keeps what it records to itself.
  page.on("request", (r) => /^(data|blob):/.test(r.url()) || new URL(r.url()).hostname === "localhost" || errors.push(`asked ${r.url()}`));
  // With the switch the events survive the reloads below.
  await page.goto("http://localhost:4180/?quality=low&telemetry");
  await page.waitForFunction("window.__xeno");
  await page.waitForTimeout(500);

  // The first pictures were real, so shader errors show; from here on only the interface matters and software WebGL is slow.
  // Every view of the page shares the prototype, so this holds until the next reload, also for the views of later missions and menus.
  const skipPictures = () => page.evaluate(() => {
    sessionStorage.setItem("skip", "yes");
    Object.getPrototypeOf((window as never as Hook).__xeno.view.stage).render = () => {};
  });
  const reload = async () => {
    await page.reload({ waitUntil: "commit" });
    await page.waitForFunction("window.__xeno");
  };
  /** Waits, and then for the pictures of that time: on a busy machine a single one can take longer, and before the first one the camera is not set up. */
  const settle = async (ms: number) => {
    await page.waitForTimeout(ms);
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  };
  const state = () => page.evaluate(() => (window as never as Hook).__xeno.game.state);
  const click = async (p: { x: number; y: number }) => {
    await settle(0);
    const at = await page.evaluate((p) => (window as never as Hook).__xeno.view.project(p), p);
    await page.mouse.click(at.x, at.y);
    await settle(150);
  };
  /** A cell in the middle of the board, away from the panels, that satisfies a test. */
  const find = (what: "free" | "path" | "ore" | "raised") =>
    page.evaluate((what) => {
      const { game } = (window as never as Hook).__xeno;
      const { map } = game.mission;
      const spots = what === "ore" ? [...map.deposits] : map.cells.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) })).filter((p) => (what === "free" ? !game.blocked(p.x, p.y) : map.cells[p.y * map.width + p.x] === what));
      const off = (p: { x: number; y: number }) => Math.abs(p.x - 8) + Math.abs(p.y - 5) * 1.6;
      const { x, y } = spots.sort((a, b) => off(a) - off(b))[0];
      return { x, y };
    }, what);
  let since = Date.now();
  const step = (name: string) => {
    console.log("ok", name, `${((Date.now() - since) / 1000).toFixed(1)} s`);
    since = Date.now();
  };
  const visible = (q: string) => page.locator(q).isVisible();
  /** Waits for a hint; it follows the next picture, which may take a while with three windows at work. */
  const hint = (text: RegExp) => page.waitForFunction((t) => [...document.querySelectorAll<HTMLElement>(".hud .lesson, .guide:not(.news)")].some((e) => e.checkVisibility() && new RegExp(t).test(e.innerText)), text.source);
  /** Looks through what a mission brought, one step after the other, up to the relics. */
  const toRelics = async () => {
    while (await visible('[data-a="step"]')) await page.click('[data-a="step"]');
  };
  /** Leaves the workshop when it has opened by itself. */
  const toMap = async () => {
    if (await visible('[data-a="close-shop"]')) await page.click('[data-a="close-shop"]');
  };

  const end = async (status: "won" | "lost") => {
    await page.evaluate((status) => {
      const s = (window as never as Hook).__xeno.game.state;
      s.dealt.kinetic = 9;
      s.core = status === "won" ? 12 : 0;
      s.status = status;
    }, status);
    await page.click('[data-a="next"]');
  };
  /** Everything the data layer has recorded so far, also before a reload. */
  const recorded = async () => {
    await page.waitForTimeout(1200);
    const all = (await page.evaluate(() => JSON.parse(localStorage.getItem("xeno:telemetry-2")!).events)) as Entry[];
    assert.deepEqual(all.flatMap((e) => check(e, true)), []);
    assert.equal(new Set(all.map((e) => e.eventInfo.eventId)).size, all.length, "an event was recorded twice");
    const of = <K extends EventName>(name: K) => all.filter((e) => e.event === name).map((e) => e.eventInfo as unknown as Events[K] & { input?: string });
    // Whatever a script changed behind the game's back: waves and missions still end once, and in order.
    const ends = of("wave.end").length;
    assert.ok(of("wave.start").length === ends || of("wave.start").length === ends + 1, `${of("wave.start").length} waves started, ${ends} ended`);
    const seed = await page.evaluate(() => (adobeDataLayer!.getState!("run") as { seed: number }).seed);
    assert.equal(seed, (await page.evaluate(() => JSON.parse(localStorage.getItem("xeno:run")!))).seed);
    return of;
  };
  await skipPictures();
  return { recorded, page, errors, skipPictures, reload, settle, state, click, find, step, visible, hint, toRelics, toMap, end };
}

async function colony({ recorded, page, errors, reload, settle, state, click, find, step, visible, hint, toRelics, toMap, end }: Awaited<ReturnType<typeof open>>) {
  await page.click('[data-a="new"]');
  assert.equal(await page.locator(".builder").count(), BUILDER_IDS.length);
  assert.equal(await page.locator('[data-builder="gunner"]').getAttribute("aria-checked"), "true");
  await page.click('[data-a="start"]');
  await settle(400);
  await hint(/Railgun/);
  step("a run starts with a hint");
  await page.click('[data-tool="railgun"]');
  await hint(/marked cell/);
  const spot = await page.evaluate(() => {
    const { view, game } = (window as never as Hook).__xeno;
    const lit = document.querySelector(".hud .lit")!.getBoundingClientRect();
    const { width, height } = game.mission.map;
    const off = (p: { x: number; y: number }) => Math.hypot(view.project(p).x - lit.x - lit.width / 2, view.project(p).y - lit.y - lit.height / 2);
    return Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) })).sort((a, b) => off(a) - off(b))[0];
  });
  await click(spot);
  assert.equal((await state()).towers.length, 1);
  await hint(/Click the Drill/);
  step("the marked cell takes the first tower");
  await page.keyboard.press("2");
  await click(await find("path"));
  assert.equal((await state()).towers.length, 1);
  assert.match(await page.locator(".toast").innerText(), /can't build/);
  await page.keyboard.press("Escape");
  step("the path refuses a tower and says why");
  await page.keyboard.press("7");
  await settle(150);
  assert.equal(await page.locator(".labels span").count(), (await state()).deposits.length);
  assert.match(await page.locator(".labels span >> nth=0").innerText(), /^\d+ ore/);
  await click(await find("ore"));
  await settle(150);
  assert.equal(await page.locator(".labels span").count(), 0);
  assert.equal((await state()).drills.length, 1);
  await hint(/One tower can't stop the whole wave/);
  step("the drill shows what every deposit holds and stands on one");
  await click(spot);
  await page.click('[data-a="upgrade"]');
  assert.equal((await state()).towers[0].level, 2);
  assert.ok(!(await visible(".hud .tour")), "a hint stands beside the card of a tower");
  await page.click('[data-priority="strong"]');
  assert.equal((await state()).towers[0].priority, "strong");
  step("select, upgrade, target priority");
  await page.keyboard.press("n");
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.aliens.length > 0);
  await page.keyboard.press("Space");
  await settle(200);
  const { tick } = await state();
  await settle(400);
  assert.equal((await state()).tick, tick);
  await page.keyboard.press("Space");
  await page.waitForFunction((t) => (window as never as Hook).__xeno.game.state.tick > t, tick);
  step("wave starts, pauses and resumes");
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.mined > 0, null, { timeout: 20000 });
  step("the drill pays ore");

  await page.keyboard.press("Space");
  await settle(200);
  const before = await state();
  await reload();
  await page.click('[data-a="resume"]');
  await settle(300);
  const after = await state();
  assert.ok(after.tick >= before.tick && after.towers.length === 1 && after.drills.length === 1, `resumed at ${after.tick}, left at ${before.tick}`);
  await settle(600);
  assert.equal((await state()).tick, after.tick);
  assert.match(await page.locator(".toast").innerText(), /Paused\. Press Space/);
  await page.keyboard.press("Space");
  step("a reload resumes the mission in the middle of the wave, paused");
  await click(spot);
  await page.click('[data-a="sell"]');
  await settle(150);
  assert.equal((await state()).towers.length, 0);
  step("sell");

  // Bodies dissolve on the clock of the wave, and in real time once the last death has ended it.
  const dying = () => page.evaluate(() => (window as never as { __xeno: { view: { crowd: { dying: unknown[] } } } }).__xeno.view.crowd.dying.length);
  /** Leaves `left` aliens beside one that acid is about to kill. */
  const kill = (left: number) =>
    page.evaluate((left) => {
      const s = (window as never as Hook).__xeno.game.state;
      s.spawns = [];
      const [first] = s.aliens;
      s.aliens = [first, ...Array.from({ length: left }, () => ({ ...first, id: s.nextId++, hp: 1e6, maxHp: 1e6 }))];
      first.acid = { dps: 1e6, left: 9, source: 0 };
    }, left);
  const aliens = (n: number) => page.waitForFunction((n) => (window as never as Hook).__xeno.game.state.aliens.length === n, n);
  await kill(1);
  await aliens(1);
  await page.keyboard.press("Space");
  await settle(300);
  const paused = await dying();
  await settle(1200);
  assert.equal(await dying(), paused, "a body dissolves during the pause");
  await page.keyboard.press("Space");
  await kill(0);
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.status === "ready");
  // The game counts at most a tenth of a second per picture, so slow pictures make this take longer.
  await page.waitForFunction(() => !(window as never as { __xeno: { view: { crowd: { dying: unknown[] } } } }).__xeno.view.crowd.dying.length, null, { timeout: 30000 });
  // That acid was not the player's.
  await page.evaluate(() => void ((window as never as Hook).__xeno.game.state.dealt.acid = 0));
  step("the last alien of a wave dissolves, a pause keeps it");

  await end("won");
  assert.match(await page.locator("main h1").innerText(), /^victory$/i);
  assert.match(await page.locator(".gains").innerText(), /Reward\s+1 \w+\s+Aliens\s+\+\d+% kinetic resistance\s+Weaker/);
  assert.equal(await page.locator(".relic").count(), 0);
  await toRelics();
  await page.click(".relic >> nth=0");
  assert.match(await page.locator(".about").innerText(), /Any genome adds an effect/);
  /** The step of the tour, and that the lit field is the one it speaks of. */
  const lesson = async (step: number, text: RegExp, field: string, of = 7) => {
    await settle(400);
    assert.match(await page.locator(".lesson:visible").innerText(), new RegExp(`^${step}/${of}\\s[^]*${text.source}`));
    const [lit, on, words] = (await Promise.all([".lit", field, ".lesson"].map((q) => page.locator(`${q}:visible`).first().boundingBox()))) as { x: number; y: number; width: number; height: number }[];
    assert.ok(Math.abs(lit.x - on.x) < 8 && Math.abs(lit.y - on.y) < 8 && Math.abs(lit.width - on.width) < 14 && Math.abs(lit.height - on.height) < 14, `step ${step} does not light ${field}`);
    assert.ok(words.x >= on.x + on.width || words.x + words.width <= on.x || words.y >= on.y + on.height || words.y + words.height <= on.y, `step ${step} covers ${field}`);
  };
  const onward = () => page.click('[data-a="tour-next"]:visible');
  await lesson(1, /genomes/, ".strip .genomes");
  await onward();
  await lesson(2, /Click a tower/, ".racks");
  await page.click('[data-rack="mortar"]');
  await lesson(3, /Mortar/, ".genes");
  assert.ok(!(await visible('[data-a="tour-next"]:visible')));
  assert.equal(await page.locator(".gene.hinted").count(), await page.locator(".gene.can").count());
  await page.click('[data-place="barrel"]');
  await page.click(".option >> nth=0");
  await lesson(4, /Green/, ".details");
  await onward();
  await lesson(5, /Press Install/, '[data-a="install"]');
  assert.equal(await page.locator('[data-a="close-shop"].done').count(), 0);
  await page.click('[data-a="install"]');
  await lesson(6, /Weapon parts/, ".slots");
  await onward();
  await lesson(7, /Press Continue/, '[data-a="close-shop"]');
  assert.equal(await page.locator('[data-a="close-shop"].done').innerText(), "Continue");
  await page.click('[data-a="close-shop"]');
  step("the workshop opens by itself and leads on to the map");
  assert.equal(await page.locator(".stop-body").count(), 0);
  await lesson(1, /special wave/, ".stop .special", 3);
  await onward();
  await lesson(2, /damage your towers deal/, ".stop .match", 3);
  await onward();
  await lesson(3, /Details/, '[data-a="details"]', 3);
  await onward();
  assert.equal(await page.locator(".lesson:visible").count(), 0);
  step("the first choice between two missions is explained");
  await page.click('[data-a="details"] >> nth=0');
  assert.equal(await page.locator(".stop-body").count(), 2);
  assert.match(await page.locator(".stop >> nth=0").innerText(), /kinetic resistance[^]*Plating I+ · from your kinetic damage/);
  step("the swarm's answer, then the relics, then the forecast, one at a time");
  const special = await page.locator(".stop >> nth=1").locator(".special").innerText();
  assert.match(special, /^Wave \d: all \w+$/);
  await page.click('[data-choose="1"]');
  // The next picture fills the interface of a new mission.
  await page.waitForFunction(() => document.querySelector(".coming")?.textContent);
  assert.equal(await page.locator(".coming").innerText(), special);
  assert.match(await page.locator(".swarm-now").innerText(), /kinetic resistance/);
  await lesson(1, /resist kinetic damage/, '[data-tool="railgun"]', 2);
  assert.match(await page.locator('[data-tool="railgun"] .mark').innerText(), /−\d+%/);
  await onward();
  await hint(/^2\/2/);
  await onward();
  await settle(150);
  assert.equal(await page.locator(".lesson:visible").count(), 0);
  await click(await find("path"));
  assert.ok(!(await visible(".news")));
  await page.keyboard.press("1");
  await settle(150);
  assert.ok((await page.locator(".labels .boost.yes").count()) > 0, "the cells that help a tower are not marked");
  const cell = await page.evaluate((p) => (window as never as Hook).__xeno.view.project(p), await find("raised"));
  await page.mouse.move(cell.x, cell.y);
  await settle(150);
  assert.match(await page.locator(".labels .near").innerText(), /^Raised cell: \+[\d.]+ range$/);
  await page.keyboard.press("Escape");
  await settle(150);
  assert.equal(await page.locator(".labels .boost").count(), 0);
  assert.ok(!(await visible(".news")), "the news come back after a tool was put away");
  await page.keyboard.press("n");
  await settle(150);
  step("the next mission says what changed and marks the towers");
  const go = page.locator('footer [data-a="wave"]');
  assert.ok(await go.isDisabled());
  await page.evaluate(() => void ((window as never as Hook).__xeno.game.state.spawns.length = 1));
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.spawns.length === 0);
  await settle(150);
  assert.match(await go.innerText(), /Next wave \+\d+ ore/);
  await page.evaluate(() => void ((window as never as Hook).__xeno.game.state.aliens.length = 1));
  await hint(/Only a few aliens are left/);
  assert.equal(await page.locator('.guide [data-a="heed"]').innerText(), "Got it");
  await page.click('.guide [data-a="heed"]');
  await settle(150);
  assert.ok(!(await visible(".guide:not(.news)")));
  const { ore } = await state();
  await go.click();
  await settle(150);
  assert.equal((await state()).wave, 2);
  assert.ok((await state()).ore > ore);
  step("the next wave can be called early");
  await page.click('[data-a="auto"]');
  await page.evaluate(() => {
    const s = (window as never as Hook).__xeno.game.state;
    s.spawns = [];
    s.aliens = [];
  });
  await page.waitForFunction(() => /Next wave in/.test(document.querySelector('footer [data-a="wave"]')!.textContent!));
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.wave === 3, null, { timeout: 60000 });
  await page.keyboard.press("t");
  await settle(150);
  assert.equal(await page.locator('[data-a="auto"].active').count(), 0);
  step("waves start by themselves when the player wants it");
  await end("won");
  await toRelics();
  await page.click(".relic >> nth=1");
  await toMap();
  await page.click('[data-choose="0"]');
  await settle(150);
  assert.match(await page.locator(".lesson:visible").innerText(), /You can do one thing here/);
  await page.click('[data-gather="chitin"]');
  assert.equal(await page.locator(".lesson:visible").count(), 0);
  assert.ok(await page.locator('[data-a="repair"]').isDisabled());
  step("a camp gives genomes instead of the repair");
  await page.click('[data-a="shop"]');
  assert.ok(!(await visible(".tour:visible")), "the tour of the workshop comes back");
  const install = page.locator('[data-a="install"]');
  await page.click('[data-place="barrel"]');
  await page.click('[data-pick="long-rail"]');
  const [from, to] = (await page.locator(".rows li:has-text('Range')").innerText()).match(/[\d.]+/g)!.map(Number);
  assert.equal((to - from).toFixed(2), PARTS["long-rail"].fit.range!.toFixed(2));
  assert.match(await install.innerText(), /^Install · 1 /);
  await install.click();
  assert.match(await page.locator('[data-place="barrel"]').innerText(), /Long Barrel/);
  await page.click('[data-pick="chitin"]');
  assert.match(await install.innerText(), /^Mutate · 1 Chitin/);
  await install.click();
  assert.match(await page.locator(".genes header").innerText(), /Chitin/);
  const { x, y, width, height } = (await page.locator(".turntable").boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 90, y + height / 2);
  await page.mouse.up();
  await page.click('[data-a="close-shop"]');
  await page.click('[data-a="leave"]');
  step("the workshop installs a part and a mutation");
  await toMap();
  await page.click('[data-choose="1"]');
  const mutant = await page.locator('[data-tool="railgun"] span').innerText();
  assert.notEqual(mutant, "Railgun");
  // Special cells come first, then the news.
  await hint(/Select a tower to see all cells/);
  assert.ok(!(await visible(".news")));
  await page.click('.guide [data-a="heed"]');
  await settle(150);
  assert.match(await page.locator(".news").innerText(), /New alien mutations\s+\+\d+%/);
  await page.click('[data-a="mods"]');
  assert.ok(!(await visible(".news")));
  assert.deepEqual(await page.locator(".mods h3").allInnerTexts(), ["Aliens", "Special waves", "Towers", "Relics"]);
  assert.match(await page.locator(".mods").innerText(), new RegExp(`kinetic resistance[^]*${mutant}`));
  assert.equal(await page.locator(".mods > section:last-child li").count(), 2);
  assert.match(await page.locator(".mods .hybrid >> nth=0").innerText(), /Long Barrel/);
  await page.screenshot({ path: "shots/modifiers.png" });
  await page.keyboard.press("Escape");
  assert.ok(!(await visible(".mods")));
  await page.keyboard.press("i");
  assert.ok(await visible(".mods"));
  await click(await find("free"));
  assert.ok(!(await visible(".mods")));
  step("the modifiers panel lists mutations, towers and relics");
  await end("won");
  await toRelics();
  await page.click(".relic >> nth=2");
  await toMap();
  await page.click('[data-choose="0"]');
  await page.click('[data-a="repair"]');
  await page.click('[data-a="leave"]');
  await toMap();
  await page.click('[data-choose="0"]');
  await page.evaluate(() => {
    const { game } = (window as never as Hook).__xeno;
    game.state.wave = game.mission.waves.length - 1;
  });
  await hint(/Hive Matriarch/);
  await page.keyboard.press("Enter");
  await settle(150);
  assert.equal(await page.locator(".lesson:visible").count(), 0);
  step("the boss is announced once");
  await end("won");
  assert.match(await page.locator("main h1").innerText(), /matriarch defeated/i);
  await toRelics();
  assert.ok(await visible(".strong .relic >> nth=0"));
  step("camp, elite and boss: the way into the second act is open");
  await page.click(".relic >> nth=0");
  assert.equal(await page.locator(".race").count(), 2);
  assert.equal(await page.locator('[data-race="colony"]').count(), 0);
  await page.click(".race >> nth=1");
  await toMap();
  assert.match(await page.locator(".act-name").innerText(), /Act II/i);
  const of = await recorded();
  assert.deepEqual(of("race.choose").map((e) => [e.act, e.offered.length, e.offered.indexOf(e.race)]), [[2, 2, 1]]);
  assert.deepEqual(of("run.start").map((e) => e.builder), ["gunner"]);
  assert.deepEqual(of("tower.build").map((e) => [e.tower, e.x, e.y, e.input]), [["railgun", spot.x, spot.y, "mouse"]]);
  assert.deepEqual(of("build.refused").map((e) => [e.what, e.reason]), [["mortar", "blocked"]]);
  assert.deepEqual(["drill.build", "tower.upgrade", "tower.priority", "tower.sell", "run.start", "run.resume", "mutation.buy"].map((e) => of(e as EventName).length), Array(7).fill(1));
  assert.deepEqual(of("part.buy").length, 2);
  assert.deepEqual(of("workshop.open").slice(0, 2).map((e) => [e.screen, e.auto]), [["reward", true], ["camp", false]]);
  assert.deepEqual(of("session.start").map((e) => e.reload), [false, true]);
  assert.deepEqual(of("game.pause").map((e) => e.paused), [true, false, true, false, true, false]);
  assert.deepEqual(of("camp.use").map((e) => e.used), ["genomes", "repair"]);
  assert.deepEqual(of("mission.choose").map((e) => e.stop), ["mission", "mission", "camp", "mission", "camp", "mission"]);
  assert.deepEqual(of("mission.end").map((e) => e.won), [true, true, true, true]);
  assert.equal(of("mission.start").length, 4);
  assert.equal(of("relic.choose").length, 4);
  assert.equal(of("wave.early").length, 1);
  assert.deepEqual(of("wave.start").map((e) => [e.wave, e.early, e.auto]), [[1, false, false], [1, false, false], [2, true, false], [3, false, true]]);
  assert.deepEqual([of("workshop.preview").length, of("workshop.close").slice(0, 2).map((e) => [e.previews, e.bought])], [3, [[1, 1], [2, 2]]]);
  const hints = of("hint.show").map((e) => e.hint);
  assert.deepEqual(hints.slice(0, 3), ["build", "place", "drill"]);
  assert.ok(["deposit", "second"].every((h) => hints.includes(h)), `hints: ${hints}`);
  assert.ok(["title", "mission", "reward", "map", "camp", "workshop"].every((s) => of("screen.view").some((e) => e.screen === s)));
  step("the data layer tells all of it once, also across the reload");
  assert.deepEqual(errors, []);
}

async function rifts({ recorded, page, errors, reload, settle, state, click, find, step, toRelics, toMap, end }: Awaited<ReturnType<typeof open>>) {
  await page.click('[data-a="resume"]');
  await toRelics();
  await page.click(".relic >> nth=0");
  await page.click('[data-race="ember"]');
  await toMap();
  assert.match(await page.locator(".act-name").innerText(), /Act II/i);
  await toMap();
  await page.click('[data-choose="0"]');
  await page.keyboard.press("1");
  const second = await find("free");
  await click(second);
  await click(second);
  // A relic may let towers start above level one.
  while ((await state()).towers[0].level < 4) {
    await page.click('[data-a="upgrade"]');
    await settle(150);
  }
  assert.equal((await state()).towers[0].level, 4);
  assert.equal(await page.locator(".pips .on").count(), 4);
  await page.keyboard.press("Escape");
  await page.keyboard.press("n");
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.aliens.length > 0);
  await reload();
  await page.click('[data-a="resume"]');
  assert.equal((await state()).towers[0].level, 4);
  step("level four in the rifts, also after a reload");
  await end("won");
  for (let left = 3; left; left--) {
    await toRelics();
    await page.click(".relic >> nth=0");
    await toMap();
    await page.click('[data-choose="0"]');
    if (left === 2) {
      // Enough genomes for the second dose.
      await page.evaluate(() => {
        const run = JSON.parse(localStorage.getItem("xeno:run")!);
        run.genomes[run.hybrids.railgun] = 9;
        localStorage.setItem("xeno:run", JSON.stringify(run));
      });
      await reload();
      await page.click('[data-a="resume"]');
      await page.click('[data-a="shop"]');
      await page.click(".gene.fitted");
      assert.match(await page.locator('[data-a="install"]').innerText(), /^Upgrade to II/);
      await page.click('[data-a="install"]');
      await page.click(".gene.fitted");
      assert.match(await page.locator('[data-a="install"]').innerText(), /Max level/);
      await page.click('[data-a="close-shop"]');
      step("a camp in the rifts raises a mutation to level II");
    }
    if (left < 3) {
      await page.click('[data-a="leave"]');
      await toMap();
      await page.click('[data-choose="0"]');
    }
      await end("won");
  }
  assert.match(await page.locator("main h1").innerText(), /tyrant defeated/i);
  await toRelics();
  await page.click(".strong .relic >> nth=0");
  await page.click(".race >> nth=0");
  await toMap();
  assert.match(await page.locator(".act-name").innerText(), /Act III/i);
  step("the second boss opens the third act");
  const of = await recorded();
  assert.deepEqual(of("tower.upgrade").map((e) => e.level).at(-1), 4);
  assert.deepEqual(of("mutation.buy").map((e) => e.step), ["upgrade"]);
  assert.deepEqual([of("mission.start").length, of("mission.end").length, of("relic.choose").filter((e) => e.strong).length, of("session.start").length], [4, 4, 2, 3]);
  step("the data layer of the rifts is complete");
  assert.deepEqual(errors, []);
}

async function hive({ recorded, page, errors, reload, settle, state, click, find, step, visible, hint, toRelics, toMap, end }: Awaited<ReturnType<typeof open>>) {
  await page.click('[data-a="resume"]');
  await toRelics();
  await page.click(".relic >> nth=0");
  await page.click('[data-race="hive"]');
  await settle(150);
  // The workshop opens by itself, the first one in which a tower takes a second genome.
  assert.match(await page.locator(".lesson:visible").innerText(), /two genomes/);
  step("the second genome is explained at the start of the third act");
  await toMap();
  await page.click('[data-choose="0"]');
  await page.keyboard.press("1");
  const nerve = await page.evaluate(() => {
    const { game } = (window as never as Hook).__xeno;
    const { map } = game.mission;
    return map.cells.map((c, i) => ({ c, x: i % map.width, y: Math.floor(i / map.width) })).filter((p) => p.c === "nerve" && p.x > 4 && p.x < 14 && p.y > 2)[0];
  });
  await click(nerve);
  await click(nerve);
  assert.equal((await state()).towers.length, 1);
  assert.match(await page.locator(".card .cell").innerText(), /ignores all alien resistances/);
  await page.keyboard.press("Escape");
  step("a tower on a nerve cell says what it gains");
  await end("won");
  await toRelics();
  await page.click(".relic >> nth=0");
  await toMap();
  await page.click('[data-choose="0"]');
  await end("won");
  await toRelics();
  await page.click(".relic >> nth=0");
  await toMap();
  await page.click('[data-choose="0"]');
  await page.evaluate(() => {
    const run = JSON.parse(localStorage.getItem("xeno:run")!);
    Object.assign(run, { hybrids: { railgun: "chitin" }, potent: [], twins: {}, parts: {}, genomes: { chitin: 0, spore: 9, synapse: 0 } });
    localStorage.setItem("xeno:run", JSON.stringify(run));
  });
  await reload();
  await page.click('[data-a="resume"]');
  await page.click('[data-a="shop"]');
  assert.equal(await page.locator(".lesson:visible").count(), 0, "the second genome is explained twice");
  await page.click('[data-pick="spore"]');
  assert.match(await page.locator('[data-a="install"]').innerText(), /^Add/);
  await page.click('[data-a="install"]');
  assert.match(await page.locator(".genes header").innerText(), /Chitin \+ Spore/);
  await page.click('[data-a="close-shop"]');
  await page.click('[data-a="leave"]');
  step("a camp in the hive adds a second genome");
  await toMap();
  await page.click('[data-choose="0"]');
  await page.keyboard.press("i");
  assert.equal(await page.locator(".mods .hybrid small").count(), 2);
  await page.keyboard.press("Escape");
  await end("won");
  await toRelics();
  await page.click(".relic >> nth=0");
  await toMap();
  await page.click('[data-choose="0"]');
  await page.click('[data-a="leave"]');
  await toMap();
  await page.click('[data-choose="0"]');
  // The boss in the phase in which it turns resistant.
  await page.keyboard.press("n");
  await page.evaluate(() => {
    const { game } = (window as never as Hook).__xeno;
    const s = game.state;
    s.spawns = [];
    s.aliens = [{ id: 9999, kind: "hivemind", hp: 5e5, maxHp: 1e6, wave: 1, distance: 4, pace: 1, act: 9, adapt: 0.1, hurt: { shock: 5 } }];
  });
  await page.waitForFunction(() => /shock damage/.test(document.querySelector(".boss .guard")?.textContent ?? ""));
  step("the boss bar shows what the Hive Mind resists");
  await end("won");
  assert.match(await page.locator("main h1").innerText(), /victory/i);
  assert.equal(await page.locator(".log td:first-child").count(), 12);
  step("the third boss wins the run");
  assert.match(await page.locator(".gained").innerText(), /Difficulty 1 unlocked/);
  await page.click('[data-a="new"]');
  assert.ok(await page.locator('[data-level="2"]').isDisabled());
  await page.click('[data-level="1"]');
  assert.equal(await page.locator('[data-level="1"]').getAttribute("aria-checked"), "true");
  await page.click('[data-a="start"]');
  // Only the first run on a device starts without the choice.
  await page.click(".race >> nth=0");
  // Special cells may be new to the player, the first tower is not.
  await settle(300);
  assert.ok(!(await page.getByText("Build your first tower").isVisible()));
  await page.keyboard.press("i");
  assert.match(await page.locator(".mods").innerText(), /Difficulty 1[^]*\d+% more HP/);
  await page.keyboard.press("Escape");
  step("a win opens the next difficulty");
  await end("lost");
  assert.match(await page.locator("main h1").innerText(), /defeat/i);
  await reload();
  assert.ok(!(await visible('[data-a="resume"]')));
  step("a loss ends the run for good");
  assert.match(await page.locator(".best").innerText(), /Best result: Victory with/);
  await page.click('[data-a="again"]');
  assert.match(await page.locator(".name").innerText(), /Hints are on again/);
  await page.click('[data-a="daily"]');
  await page.click('[data-builder="trapper"]');
  await page.click('[data-a="daily-start"]');
  await page.click(".race >> nth=0");
  await hint(/Traps lie on the path/);
  await page.keyboard.press("1");
  const spot = await find("free");
  await click(spot);
  assert.equal((await state()).towers.length, 1);
  await end("lost");
  await page.click('[data-a="copy"]');
  await page.waitForFunction(() => document.querySelector('[data-a="copy"]')!.textContent === "Copied");
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /daily run \d{4}-\d\d-\d\d\nDefeat after 0 of 12 missions\nTrapper against \w+\nhttp/);
  await page.click('[data-a="title"]');
  await page.click('[data-a="daily"]');
  assert.match(await page.locator(".note >> nth=0").innerText(), /Your result[^]*Defeat after 0/);
  // The same seed again, but nothing of the first try is left.
  await page.click('[data-a="daily-start"]');
  await page.click(".race >> nth=0");
  assert.equal((await state()).towers.length, 0);
  await page.click('.hud [data-a="menu"]');
  await page.click('[data-a="history"]');
  assert.equal(await page.locator(".runs td:first-child").count(), 3);
  step("the daily run counts once and can be shared");
  const of = await recorded();
  assert.deepEqual(of("run.end").map((e) => [e.won, e.missions, e.difficulty, e.daily, e.builder, e.races.length]), [[true, 12, 0, false, "gunner", 3], [false, 0, 1, false, "gunner", 1], [false, 0, 0, true, "trapper", 1]]);
  assert.deepEqual(of("run.start").map((e) => [e.difficulty, e.daily]), [[1, false], [0, true], [0, true]]);
  assert.deepEqual(of("mutation.buy").map((e) => [e.genome, e.step]), [["spore", "add"]]);
  assert.equal(of("run.abandon").length, 0);
  step("the data layer knows how every run ended");
  assert.deepEqual(errors, []);
}

/** Every builder but the first starts a run on the page, builds all its towers and fights; a reload brings the same fight back. */
async function builders({ page, errors, reload, settle, state, step, recorded }: Awaited<ReturnType<typeof open>>) {
  const others = BUILDER_IDS.filter((b) => b !== "gunner");
  for (const id of others) {
    await page.click('[data-a="new"]');
    await page.click(`[data-builder="${id}"]`);
    assert.match(await page.locator(".kit").innerText(), new RegExp(BUILDERS[id].towers.length + "|" + BUILDERS[id].text.split(" ")[0]));
    await page.click('[data-a="start"]');
    if (await page.locator(".race").count()) await page.click(".race >> nth=0");
    await settle(300);
    await page.evaluate(() => void ((window as never as Hook).__xeno.game.state.ore = 3000));
    for (const [i, kind] of BUILDERS[id].towers.entries()) {
      assert.equal(await page.locator(`[data-tool="${kind}"]`).count(), 1);
      const cell = await page.evaluate(() => {
        const { game } = (window as never as Hook).__xeno;
        const { map } = game.mission;
        const by = (p: { x: number; y: number }) => Math.min(...map.path.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
        const free = map.cells.map((_, k) => ({ x: k % map.width, y: Math.floor(k / map.width) })).filter((p) => !game.blocked(p.x, p.y) && p.x > 4 && p.x < 13 && p.y > 2 && p.y < 9);
        return free.sort((a, b) => by(a) - by(b) || a.x - b.x || a.y - b.y)[0];
      });
      await page.keyboard.press(String(i + 1));
      await settle(0);
      const at = await page.evaluate((p) => (window as never as Hook).__xeno.view.project(p), cell);
      await page.mouse.click(at.x, at.y);
      await settle(100);
      assert.equal((await state()).towers.at(-1)?.kind, kind);
      await page.keyboard.press("Escape");
    }
    await page.keyboard.press("n");
    // Until the first wave is beaten or has lasted for fifteen seconds.
    await page.waitForFunction(() => {
      const s = (window as never as Hook).__xeno.game.state;
      return s.tick > 450 || (s.wave === 1 && s.status === "ready");
    }, null, { timeout: 60000 });
    await settle(200);
    // The script gave ore away, which no journal knows: only what the game does with it is compared.
    assert.ok((await state()).towers.some((t) => t.damageDealt > 0), `${id} hurts nothing`);
    await reload();
    await page.click('[data-a="resume"]');
    await settle(200);
    assert.equal(await page.evaluate(() => (window as never as Hook).__xeno.game.mission.builder), id);
    await page.click('.hud [data-a="menu"]');
    step(`${BUILDERS[id].name}: all six towers built by keyboard and mouse, a wave fought`);
  }
  const of = await recorded();
  assert.deepEqual(of("run.start").map((e) => e.builder), others);
  assert.deepEqual([...new Set(of("builder.view").map((e) => e.builder))], others);
  assert.deepEqual([...new Set(of("tower.build").map((e) => e.tower))].sort(), others.flatMap((b) => [...BUILDERS[b].towers]).sort());
  assert.deepEqual(errors, []);
}

/** Everything without a mouse: another key for the waves, then towers and a drill on the board. */
async function keys({ page, errors, reload, settle, state, step, hint }: Awaited<ReturnType<typeof open>>) {
  /** Goes to a button as the Tab key does, and presses it. */
  const enter = async (q: string) => {
    await page.focus(q);
    await page.keyboard.press("Enter");
  };
  const key = (action: string) => page.locator(`[data-key="${action}"]`).innerText();
  await enter('[data-a="keys"]');
  await enter('[data-key="wave"]');
  assert.equal(await key("wave"), "Press a key");
  await page.keyboard.press("F5");
  assert.match(await page.locator(".lead").innerText(), /can't be used/);
  await page.keyboard.press("w");
  assert.deepEqual([await key("wave"), await key("up")], ["W", "N"]);
  assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.key), "wave");
  await enter('[data-key="sell"]');
  await page.keyboard.press("Escape");
  assert.equal(await key("sell"), "Del");
  await reload();
  await enter('[data-a="keys"]');
  assert.deepEqual([await key("wave"), await key("up")], ["W", "N"]);
  await enter('[data-a="title"]');
  step("another key is chosen, changes places with the old one and is kept");

  await enter('[data-a="new"]');
  await enter('[data-a="start"]');
  await settle(400);
  assert.equal(await page.locator('[data-kbd="wave"]').innerText(), "W");
  await page.keyboard.press("1");
  await hint(/marked cell/);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  const [tower] = (await state()).towers;
  assert.ok(tower, "the marked cell took no tower");
  let at = { x: tower.x, y: tower.y };
  const walk = async (to: { x: number; y: number }) => {
    for (; at.x !== to.x; at.x += Math.sign(to.x - at.x)) await page.keyboard.press(to.x > at.x ? "ArrowRight" : "ArrowLeft");
    for (; at.y !== to.y; at.y += Math.sign(to.y - at.y)) await page.keyboard.press(to.y > at.y ? "ArrowDown" : "ArrowUp");
  };
  await page.keyboard.press("7");
  await walk((await state()).deposits[0]);
  await page.keyboard.press("Enter");
  assert.equal((await state()).drills.length, 1);
  step("a tower on the marked cell and a drill, cell by cell");

  await walk(tower);
  await page.keyboard.press("Enter");
  await page.locator(".card >> text=Railgun").waitFor();
  await page.keyboard.press("p");
  assert.notEqual((await state()).towers[0].priority, tower.priority);
  await page.keyboard.press("u");
  assert.equal((await state()).towers[0].level, 2);
  await page.keyboard.press("w");
  await page.waitForFunction(() => (window as never as Hook).__xeno.game.state.status === "wave");
  await page.keyboard.press("Delete");
  assert.equal((await state()).towers.length, 0);
  step("priority, upgrade, the wave by its new key, and the sale");
  assert.deepEqual(errors, []);
}

/** Every race brings its waves, its boss and its landscape without an error. */
async function races({ page, errors, settle, state, step, end }: Awaited<ReturnType<typeof open>>) {
  for (const race of RACE_IDS) {
    const run = choose(meet(newRun(77, { races: [] }), race), 0);
    await page.evaluate((run) => (window as never as Hook).__xeno.go(run), run);
    await settle(500);
    const { boss } = RACES[race];
    await page.keyboard.press("n");
    await page.evaluate((boss) => {
      const s = (window as never as Hook).__xeno.game.state;
      s.core = 20;
      s.spawns = [];
      s.aliens = [{ id: 9999, kind: boss, hp: 4e5, maxHp: 1e6, distance: 6, pace: 1, act: 1 }] as never;
    }, boss);
    const { tick } = await state();
    await page.waitForFunction((t) => (window as never as Hook).__xeno.game.state.tick > t + 150, tick, { timeout: 60000 });
    assert.ok(await page.locator(".boss").isVisible(), `${race}: no bar for the boss`);
    assert.equal((await state()).aliens.some((a) => a.kind === boss), true);
    await end("won");
    step(`${RACES[race].name} and its boss`);
  }
  assert.deepEqual(errors, []);
}

/** What once went wrong: presses on a card that changes meanwhile, a new view, many drones, damaged saves, no room to save. */
async function faults({ page, errors, reload, settle, state, click, find, step }: Awaited<ReturnType<typeof open>>) {
  // Another seed each time: the same mission would go on where it stood.
  let seed = 11;
  const play = (builder: "gunner" | "pilot") => page.evaluate((run) => (window as never as Hook).__xeno.go(run), choose(newRun(seed++, { builder, races: ["colony"] }), 0));
  await play("gunner");
  await page.evaluate(() => ((window as never as Hook).__xeno.game.state.ore = 9000));
  await page.keyboard.press("1");
  const at = await find("free");
  await click(at);
  await click(at);
  await page.keyboard.press("n");
  for (const [button, done] of [["upgrade", (s: Game["state"]) => s.towers[0].level === 2], ["sell", (s: Game["state"]) => !s.towers.length]] as const) {
    const box = (await page.locator(`.card [data-a="${button}"]`).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => (window as never as Hook).__xeno.game.state.towers[0].kills++);
      await settle(60);
    }
    await page.mouse.up();
    await settle(60);
    assert.ok(done(await state()), `${button}: the press was lost while the card changed`);
  }
  step("presses count while a fight changes the card");

  const shown = () => page.evaluate(() => {
    const { view } = (window as never as Hook).__xeno;
    let seen = 0;
    view.stage.scene.traverseVisible((o) => void ("isMesh" in o && seen++));
    return seen;
  });
  await page.keyboard.press("1");
  await page.mouse.move(400, 300);
  await settle(200);
  const holding = await shown();
  await page.keyboard.press("Escape");
  await settle(200);
  const empty = await shown();
  assert.ok(holding > empty);
  await page.keyboard.press("1");
  for (let i = 0; i < 3; i++) await page.click('[data-a="quality"]');
  await settle(300);
  assert.equal(await shown(), holding, "after a change of the graphics the tower in hand is gone");
  step("a new view shows what the player holds");

  const third = wayInto(3, 5);
  // The build menu in both sizes: every cell stays in reach, and the choice outlives a reload.
  const menu = async () => {
    await settle(900);
    return page.evaluate(() => {
      const { view, game } = (window as never as Hook).__xeno;
      const { width, height } = game.mission.map;
      const { height: tall } = document.querySelector(".tools")!.getBoundingClientRect();
      const covered = Array.from({ length: width * height }, (_, i) => view.project({ x: i % width, y: Math.floor(i / width) })).filter((p) => !document.elementFromPoint(p.x, p.y)?.closest(".board")).length;
      return { tall, covered };
    });
  };
  await page.keyboard.press("Escape");
  const large = await menu();
  await page.click(".fold");
  const small = await menu();
  assert.ok(small.tall < large.tall * 0.6, `the small build menu is ${small.tall} pixels high, the large one ${large.tall}`);
  assert.equal(large.covered + small.covered, 0, "the interface covers cells of the board");
  await page.click('[data-tool="railgun"]');
  await settle(150);
  assert.ok(await page.locator('[data-tool="railgun"].active').count(), "the small build menu does not pick a tower");
  await reload();
  assert.equal(await page.locator(".hud.slim").count(), 1, "the size of the build menu is forgotten");
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), choose(newRun(seed++, { builder: "gunner", races: ["colony"] }), 0));
  await page.keyboard.press("b");
  assert.equal((await menu()).tall, large.tall);
  step("the build menu can be made small and covers no cell");

  // The panels at the top at their highest: the mutations of the third act, and the lines that come with the first damage.
  await page.evaluate((run) => (window as never as Hook).__xeno.go(run), onPaper(meet(takeRelic(third, third.offers[0]), "hive"), (r) => r.phase === "mission" && r.column === 3));
  await page.keyboard.press("n");
  await page.evaluate(() => void ((window as never as Hook).__xeno.game.state.dealt.kinetic = 50));
  await page.keyboard.press("Space");
  assert.equal((await menu()).covered, 0, "the panels at the top cover cells of the board");
  step("many mutations at the top cover no cell either");

  // Two seconds of the same fight, drawn at 30 and at 60 pictures a second.
  const puffs = await page.evaluate(() => {
    const { view, game } = (window as never as Hook).__xeno as never as { view: { fx: Record<string, unknown>; render(alpha: number, dt: number, real: number): void }; game: Game };
    const s = game.state;
    const before = { ...s };
    const kind = game.mission.waves[0][0].alien;
    s.status = "wave";
    s.aliens = [{ id: 1, kind, hp: 5, maxHp: 9, distance: 4, pace: 1, act: 1, guard: "shock", stun: { left: 9, rest: 0 } }] as never;
    s.shells = [{ from: { x: 1, y: 1 }, to: { x: 5, y: 5 }, time: 0.4, flight: 1 }] as never;
    const count = (rate: number) => {
      let n = 0;
      const puff = view.fx.puff as (...a: unknown[]) => void;
      view.fx.puff = (...a: unknown[]) => void (n++, puff.apply(view.fx, a));
      for (let i = 0; i < rate * 2; i++) view.render(0, 1 / rate, 1 / rate);
      delete view.fx.puff;
      return n;
    };
    const seen = [count(30), count(60)];
    Object.assign(s, before);
    return seen;
  });
  assert.ok(puffs[0] > 200 && Math.abs(puffs[0] / puffs[1] - 1) < 0.15, `effects depend on the pictures per second: ${puffs}`);
  step(`as many effects at 30 pictures a second as at 60 (${puffs.join(" and ")})`);

  await page.emulateMedia({ reducedMotion: "reduce" });
  const hinted = await page.evaluate(() => {
    const button = document.querySelector('[data-tool="drill"]')!;
    button.classList.add("hinted");
    const { animationName, boxShadow } = getComputedStyle(button);
    button.classList.remove("hinted");
    return { animationName, boxShadow };
  });
  assert.equal(hinted.animationName, "none");
  assert.notEqual(hinted.boxShadow, "none");
  await page.emulateMedia({ reducedMotion: null });
  step("a hint stands still for players who want less motion");

  await play("pilot");
  await page.evaluate(() => {
    const { game, command } = (window as never as Hook & { __xeno: { command(c: object): void } }).__xeno;
    const { state, mission: { map } } = game;
    // Those beside the way in come last: they send drones first, and theirs are the ones there was no room for.
    const [from] = map.path;
    const off = (p: { x: number; y: number }) => Math.abs(p.x - from.x) + Math.abs(p.y - from.y);
    const cells = map.cells.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) })).filter((p) => !game.blocked(p.x, p.y));
    for (const at of cells.sort((a, b) => off(a) - off(b)).slice(0, 60).reverse()) {
      state.ore = 1e6;
      command({ type: "build", tower: "fighter", ...at });
    }
    command({ type: "wave" });
  });
  await page.waitForFunction(() => {
    const { drones, towers } = (window as never as Hook).__xeno.game.state;
    return drones.some((d) => towers.slice(50).some((t) => t.id === d.tower));
  });
  await settle(500);
  const drones = await page.evaluate(() => {
    const { game, view } = (window as never as Hook).__xeno;
    let most = 0;
    view.stage.scene.traverse((o) => void ("isInstancedMesh" in o && o.parent === view.helpers.drones.group && (most = (o as never as { count: number }).count)));
    return [game.state.towers.length * 2, most];
  });
  assert.ok(drones[1] >= drones[0], `${drones[1]} of ${drones[0]} drones are drawn`);
  assert.deepEqual(errors, []);
  step(`${drones[0]} drones at once`);

  const over = { ...wayInto(2, 5), phase: "lost", core: 0, counted: undefined };
  const result = { day: "2026-12-24", won: false, missions: 3, difficulty: 0, core: 0, maxCore: 20 };
  for (const [name, run, record] of [["run", { ...over, log: null }, null], ["record", null, { v: 1, wins: [0], runs: [result], best: { ...result, day: 5 } }]] as const) {
    // Leaving the page stores the mission, so the damage is done where nothing writes any more.
    await page.addInitScript(([run, record, name]) => {
      if (sessionStorage.getItem(name)) return;
      sessionStorage.setItem(name, "done");
      localStorage.clear();
      if (run) localStorage.setItem("xeno:run", run);
      if (record) localStorage.setItem("xeno:record", record);
    }, [run && JSON.stringify(run), record && JSON.stringify(record), `fault-${name}`] as const);
    await reload();
    await page.locator('[data-a="new"]').waitFor();
    if (record) assert.match(await page.locator(".best").innerText(), /Best result/);
  }
  step("the title opens with damaged saves");

  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await play("gunner");
  await page.waitForFunction(() => /can't be saved/.test(document.querySelector(".toast.show")?.textContent ?? ""));
  await page.click('[data-a="menu"]');
  assert.match(await page.locator(".name").innerText(), /can't be saved/);
  assert.deepEqual(errors, []);
  step("the player learns that nothing can be saved");
}

/** A player whose pages note every event with the state it goes with. */
async function visitor() {
  type Seen = Entry & { now: { run?: { builder: string; seed: number }; mission?: { map: string }; page?: object } };
  let last = performance.now();
  const step = (what: string) => {
    console.log(`ok ${what} ${((performance.now() - last) / 1000).toFixed(1)} s`);
    last = performance.now();
  };
  const context = await browser.newContext({ viewport: { width: 960, height: 600 } });
  const faults: string[] = [];
  const visit = async (query = "", referer?: string) => {
    const page = await context.newPage();
    page.on("pageerror", (e) => faults.push(e.message));
    page.on("console", (m) => m.text().startsWith("Telemetry") && faults.push(m.text()));
    // Notes every event with the state it goes with; waits for the page to have both.
    await page.addInitScript(() => {
      const seen: unknown[] = Object.assign(window, { seen: [] }).seen;
      const layers: unknown[] = (window.adobeDataLayer = []);
      layers.push((layer: NonNullable<typeof adobeDataLayer>) => layer.addEventListener!("adobeDataLayer:event", (e) => seen.push({ ...e, now: layer.getState!() })));
      let xeno: Hook["__xeno"];
      Object.defineProperty(window, "__xeno", { get: () => xeno, set: (v) => (Object.getPrototypeOf((xeno = v).view.stage).render = () => {}) });
    });
    const go = async (load: () => Promise<unknown>) => {
      await load();
      await page.waitForFunction("window.__xeno && window.adobeDataLayer.getState && seen.some((e) => e.event === 'app.ready')");
    };
    await go(() => page.goto(`http://localhost:4180/${query}`, { referer, timeout: 60000 }));
    const seen = async <K extends EventName>(name?: K) => ((await page.evaluate("seen")) as Seen[]).filter((e) => !name || e.event === name);
    /** The one event of its kind. The game tells most of them with its next picture, which may take a while on a busy machine. */
    const only = async (name: EventName) => {
      await page.waitForFunction((name) => (window as never as { seen: Entry[] }).seen.some((e) => e.event === name), name).catch(() => {});
      const all = await seen(name);
      assert.equal(all.length, 1, `${all.length} times ${name}`);
      return all[0];
    };
    const click = async (...buttons: string[]) => {
      for (const b of buttons) await page.click(b);
      await page.waitForTimeout(300);
      await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    };
    /** Every event fulfils its contract, and they are numbered without a gap. */
    const sound = async () => {
      const all = await seen();
      assert.deepEqual(all.flatMap(({ now: _, ...e }) => check(e as Entry)), []);
      assert.deepEqual(all.map((e) => e.eventInfo.sequence), all.map((_, i) => i + 1));
      assert.equal(new Set(all.map((e) => e.eventInfo.sessionId)).size, 1);
      return all[0].eventInfo.sessionId;
    };
    return { page, seen, only, click, sound, reload: () => go(() => page.reload()) };
  };
  return { visit, step, faults, context };
}
function idsOf({ eventInfo: { runId, missionInstanceId } }: Entry) {
  return { runId, missionInstanceId };
}

/** What the data layer says about a landing, a run and the attempts at its mission. */
async function attempts({ visit, step, faults, context }: Awaited<ReturnType<typeof visitor>>) {
  // The order in the link does not matter, and nothing in the values is changed.
  const utm = "utm_source=Facebok&utm_source=reddit&utm_medium=Paid+Social&utm_campaign=Weihnachten+%C3%96sterreich&utm_content=";
  const one = await visit("?quality=low&utm_content=&utm_campaign=Weihnachten+%C3%96sterreich&utm_medium=Paid%20Social&utm_source=Facebok&utm_source=reddit&gclid=secret#token", "https://www.reddit.com/r/games");
  const landing = await one.only("session.start");
  assert.equal(landing.event, (await one.seen())[0].event);
  assert.deepEqual(landing.eventInfo.campaign, { source: "Facebok", medium: "Paid Social", name: "Weihnachten Österreich", content: "", utmQuery: utm });
  const { page: told } = landing.now;
  assert.deepEqual(told, { fullUrl: `http://localhost:4180/?${utm}&quality=low`, hostname: "localhost", pathname: "/", queryString: `${utm}&quality=low`, referrerDomain: "reddit.com", title: "Ion Bastion 2: Xeno" });
  // A tool that comes after the player has agreed still hears of the landing.
  assert.equal(await one.page.evaluate(() => {
    let late = 0;
    adobeDataLayer!.addEventListener!("session.start", (e) => (late += Number(!!e.eventInfo.campaign)));
    return late;
  }), 1);
  await trace("campaign", await one.seen());
  // The browser may keep the page and bring it back.
  await one.page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await one.only("session.resume");
  await one.only("session.start");
  assert.deepEqual((await one.seen()).at(-1)!.now.page, told);
  step("a landing tells its campaign and page");

  await one.click('[data-a="new"]', '[data-builder="gunner"]', '[data-a="start"]');
  const start = await one.only("run.start");
  const R1 = start.eventInfo.runId;
  assert.deepEqual(idsOf(landing), idsOf({ eventInfo: {} } as Entry));
  assert.ok(R1 && !start.eventInfo.missionInstanceId);
  const M1 = (await one.only("mission.start")).eventInfo.missionInstanceId;
  assert.ok(M1);
  assert.deepEqual((await one.seen()).at(-1)!.now.page, told);
  const S1 = await one.sound();
  // Before the first command as well as in the middle of a wave.
  await one.reload();
  await one.click('[data-a="resume"]');
  assert.equal((await one.seen("mission.start")).length, 0);
  await one.page.keyboard.press("n");
  await one.page.waitForTimeout(400);
  assert.deepEqual(idsOf(await one.only("wave.start")), { runId: R1, missionInstanceId: M1 });
  const S2 = await one.sound();
  await one.reload();
  const resumed = await one.only("session.start");
  assert.deepEqual(idsOf(resumed), idsOf(landing));
  assert.ok(resumed.eventInfo.reload && resumed.eventInfo.campaign);
  await one.click('[data-a="resume"]');
  assert.deepEqual(idsOf(await one.only("run.resume")), { runId: R1, missionInstanceId: undefined });
  assert.equal((await one.seen("mission.start")).length, 0);
  assert.equal(new Set([S1, S2, await one.sound()]).size, 3);
  step("a reload keeps the run and the attempt");

  // The rules have changed since, with and without a command of the player.
  let attempt = M1;
  for (const entries of [[[0, { type: "wave" }]], []]) {
    await one.page.evaluate((entries) => {
      // The page stores the mission on both events while it goes.
      const spoil = () => localStorage.setItem("xeno:journal", JSON.stringify({ ...JSON.parse(localStorage.getItem("xeno:journal")!), entries, hash: -1 }));
      addEventListener("pagehide", spoil);
      document.addEventListener("visibilitychange", spoil);
    }, entries);
    await one.reload();
    await one.click('[data-a="resume"]');
    const { eventInfo } = await one.only("mission.start");
    assert.equal(eventInfo.again, true);
    assert.equal(eventInfo.runId, R1);
    assert.ok(eventInfo.missionInstanceId && eventInfo.missionInstanceId !== attempt);
    attempt = eventInfo.missionInstanceId;
    await one.sound();
  }
  step("a mission that starts over is a new attempt");

  const old = await one.page.evaluate(() => JSON.parse(localStorage.getItem("xeno:run")!) as Run);
  const three = await visit("?quality=low");
  assert.ok(!(await three.only("session.start")).eventInfo.campaign);
  await three.click('[data-a="new"]', '[data-builder="pilot"]', '[data-a="start"]');
  const gone = await three.only("run.abandon");
  assert.deepEqual([gone.now.run!.builder, gone.now.run!.seed], ["gunner", old.seed]);
  assert.deepEqual(idsOf(gone), { runId: R1, missionInstanceId: attempt });
  const next = await three.only("run.start");
  assert.deepEqual([next.now.run!.builder, next.now.run!.seed, next.now.mission], ["pilot", next.eventInfo.seed, undefined]);
  assert.ok(next.eventInfo.runId && next.eventInfo.runId !== R1 && !next.eventInfo.missionInstanceId);
  // The first tab has let go of its mission.
  await one.click('[data-a="new"]');
  const { now } = (await one.seen()).at(-1)!;
  assert.deepEqual([now.run!.builder, now.mission], ["pilot", undefined]);
  await one.sound();
  await one.page.close();
  // Given up from within a mission.
  await three.click('.hud [data-a="menu"]', '[data-a="new"]', '[data-builder="trapper"]', '[data-a="start"]');
  const [, second] = await three.seen("run.abandon");
  assert.deepEqual([second.now.run!.builder, !!second.now.mission, idsOf(second)], ["pilot", true, { runId: next.eventInfo.runId, missionInstanceId: (await three.seen("mission.start"))[0].eventInfo.missionInstanceId }]);
  await three.sound();
  step("a run given up is told as what it was");
  assert.deepEqual(faults, []);
  await context.close();
}

/** Runs with the same seed, old saves, test missions and recordings. */
async function others({ visit, step, faults, context }: Awaited<ReturnType<typeof visitor>>) {
  const three = await visit("?quality=low");
  // Daily runs come after the first run.
  const { record } = settle(newRecord(), { ...newRun(1), phase: "lost" }, "2026-01-01");
  await three.page.evaluate((record) => localStorage.setItem("xeno:record", JSON.stringify(record)), record);
  await three.reload();
  await three.click('[data-a="daily"]', '[data-a="daily-start"]', ".race >> nth=0", '.hud [data-a="menu"]', '[data-a="daily"]', '[data-a="daily-start"]');
  const [first, again] = await three.seen("run.start");
  assert.equal(first.eventInfo.seed, again.eventInfo.seed);
  assert.ok(first.eventInfo.runId && again.eventInfo.runId && first.eventInfo.runId !== again.eventInfo.runId);
  await three.page.evaluate(() => {
    addEventListener("pagehide", () => {
      const run = JSON.parse(localStorage.getItem("xeno:run")!);
      delete run.runId;
      localStorage.setItem("xeno:run", JSON.stringify(run));
    });
  });
  await three.reload();
  await three.click('[data-a="resume"]');
  const given = (await three.only("run.resume")).eventInfo.runId;
  assert.ok(given && given !== again.eventInfo.runId);
  assert.equal(await three.page.evaluate(() => JSON.parse(localStorage.getItem("xeno:run")!).runId), given);
  step("the same seed is another run, and an old save gets its ID");

  const test = await visit("?mission=caravan-gate&quality=low");
  const alone = await test.only("mission.start");
  assert.deepEqual([alone.eventInfo.act, alone.eventInfo.column, alone.eventInfo.test, alone.eventInfo.runId, alone.now.run], [0, 0, true, undefined, undefined]);
  assert.ok(alone.eventInfo.missionInstanceId);
  assert.ok((await test.only("session.start")).eventInfo.returning);
  await test.sound();
  await test.click('.hud [data-a="menu"]', '[data-a="resume"]');
  const back = await test.only("run.resume");
  assert.deepEqual([back.eventInfo.test, back.eventInfo.runId, back.now.mission], [undefined, given, undefined]);
  await test.sound();
  await test.page.goto("about:blank");
  const act = await visit("?act=2&quality=low");
  while (await act.page.locator('[data-a="step"]:visible').count()) await act.click('[data-a="step"]');
  await act.click(".relic >> nth=0");
  assert.ok((await act.only("relic.choose")).eventInfo.test);
  await act.sound();
  await act.page.close();
  step("test missions are marked and leave the player's run alone");

  // Recordings of the first version stay until they are deleted.
  await test.page.goto("http://localhost:4180/?quality=low", { timeout: 60000 });
  await test.page.evaluate(() => localStorage.setItem("xeno:telemetry", JSON.stringify({ game: "ion-bastion-2-xeno", schema: 1, version: "0", state: {}, events: [{ event: "app.error", page: { fullUrl: "https://chiefblub2.github.io/Ionbastion2/?utm_source=Facebok" }, eventInfo: { time: Date.now(), message: "secret words" } }] })));
  const panel = await visit(`?telemetry&quality=low&utm_source=reddit`);
  await panel.page.click(".telemetry .chip");
  assert.match(await panel.page.locator(".telemetry .old").innerText(), /Version 1: 1 events/);
  await panel.page.waitForTimeout(1200);
  const kept = await panel.page.evaluate(() => [localStorage.getItem("xeno:telemetry"), localStorage.getItem("xeno:telemetry-2")]);
  assert.equal(JSON.parse(kept[0]!).events.length, 1);
  assert.equal(JSON.parse(kept[1]!).schema, 2);
  assert.ok(!kept[1]!.includes("utm_") && !kept[1]!.includes("fullUrl"), "a recording holds where the player came from");
  const [file] = await Promise.all([panel.page.waitForEvent("download"), panel.page.click(".telemetry .old button >> nth=0")]);
  assert.match(file.suggestedFilename(), /-v1-/);
  const silent = (text: string) => assert.doesNotMatch(text, /utm_|Facebok|fullUrl|github\.io|secret words/);
  silent(readFileSync((await file.path())!, "utf8"));
  // Phones hand the file on; it is the same one.
  await panel.page.evaluate(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q === "(pointer: coarse)" ? ({ matches: true } as MediaQueryList) : real(q));
    Object.assign(navigator, { canShare: () => true, share: async ({ files }: { files: File[] }) => void Object.assign(window, { shared: [...((window as never as { shared?: string[] }).shared ?? []), await files[0].text()] }) });
  });
  await panel.page.click(".telemetry .old button >> nth=0");
  await panel.page.click(".telemetry .save");
  await panel.page.waitForFunction("window.shared?.length === 2");
  const shared = (await panel.page.evaluate("window.shared")) as string[];
  assert.deepEqual(shared.map((text) => JSON.parse(text).schema), [1, 2]);
  shared.forEach(silent);
  assert.match(await panel.page.locator(".telemetry .room").innerText(), /of 10000 events, .* MB\. Recording/);
  await panel.page.click(".telemetry .clear");
  await panel.page.waitForTimeout(1200);
  assert.ok(!(await panel.page.evaluate(() => localStorage.getItem("xeno:telemetry-2")))!.includes("utm_"));
  await panel.page.click(".telemetry .old button >> nth=1");
  assert.equal(await panel.page.evaluate(() => localStorage.getItem("xeno:telemetry")), null);
  step("recordings of the first version are kept, and none says where the player came from");
  assert.deepEqual(faults, []);
  await context.close();
}

/** Writes down what a check has seen, without screen sizes and times of the machine it ran on. */
async function trace(name: string, what: unknown) {
  const folder = process.env.TRACE;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  const machine = ["time", "width", "height", "pixelRatio", "ms"];
  writeFileSync(join(folder, `${name}.json`), JSON.stringify(what, (key, v) => (machine.includes(key) ? undefined : v), 1));
}

/** The first events of a page: with and without graphics, and with a tool that breaks on every event. */
async function starts() {
  const began = performance.now();
  const seen: Record<string, Entry[]> = {};
  for (const [name, graphics, broken] of [["graphics", true, false], ["no graphics", false, false], ["graphics, a broken tool", true, true], ["no graphics, a broken tool", false, true]] as const) {
    const context = await browser.newContext({ viewport: { width: 960, height: 600 } });
    const page = await context.newPage();
    await page.addInitScript(([graphics, broken]) => {
      if (!graphics) HTMLCanvasElement.prototype.getContext = () => null as never;
      const seen: Entry[] = Object.assign(window, { seen: [] as Entry[] }).seen;
      const note = (e: Entry) => void (e.event && !seen.some((s) => s.eventInfo.eventId === e.eventInfo.eventId) && seen.push(e));
      const layers: unknown[] = (window.adobeDataLayer = []);
      layers.push((layer: NonNullable<typeof adobeDataLayer>) => layer.addEventListener!("adobeDataLayer:event", (e) => {
        note(e);
        if (broken) throw new Error("tool");
      }));
      // Until Adobe's library is there the events only lie in the list. A tool that breaks while it takes the list over keeps it from telling the rest.
      layers.push = (...items) => {
        items.forEach((e) => note(e as Entry));
        return Array.prototype.push.apply(layers, items);
      };
    }, [graphics, broken] as const);
    await page.goto("http://localhost:4180/?quality=low", { timeout: 60000 });
    if (graphics) await page.waitForFunction("seen.some((e) => e.event === 'app.ready')");
    else await page.waitForFunction("seen.some((e) => e.event === 'app.error')");
    await page.waitForTimeout(500);
    assert.ok(await page.getByText(graphics ? "Start run" : "The game can't start because 3D graphics (WebGL) are not available").first().isVisible());
    seen[name] = (await page.evaluate("seen")) as Entry[];
    const names = seen[name].map((e) => e.event);
    assert.equal(names[0], "session.start");
    assert.equal(names.filter((n) => n === "session.start").length, 1);
    assert.deepEqual(names.filter((n) => n.startsWith("app.")), [graphics ? "app.ready" : "app.error"]);
    if (!graphics) {
      const { errorCode, stage, fatal } = seen[name].at(-1)!.eventInfo;
      assert.deepEqual({ errorCode, stage, fatal }, { errorCode: "WEBGL_UNAVAILABLE", stage: "graphics_init", fatal: true });
      assert.equal(names.length, 2);
    }
    assert.deepEqual(seen[name].flatMap((e) => check(e)), []);
    await context.close();
  }
  await trace("startup", seen);
  console.log(`ok a page tells its start first, then its first picture or why there is none ${((performance.now() - began) / 1000).toFixed(1)} s`);
}

/** What a tool sends, by what it may know of the time before the player agreed. Its requests are real and end in this script. */
async function collectors({ visit, step, faults, context }: Awaited<ReturnType<typeof visitor>>) {
  const traces: Record<string, unknown> = {};
  for (const [history, past] of [["none", []], ["landing", ["session.start"]], ["all", ["session.start", "screen.view", "app.ready", "ui.click", "screen.view"]]] as const) {
    const { page, click, seen } = await visit("?quality=low&utm_source=Facebok");
    const asked: Outbound[] = [];
    await page.route("**/collect", async (route) => {
      assert.equal(route.request().headers().referer, undefined);
      asked.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });
    await click('[data-a="new"]');
    // A script of the page, so the development server gives it the module.
    await page.addScriptTag({ type: "module", content: `
      import { Collector } from "/src/telemetry/collector.ts";
      const send = (out, signal) => fetch("/collect", { method: "POST", signal, referrerPolicy: "no-referrer", body: JSON.stringify(out) });
      window.collector = new Collector({ history: "${history}", send });` });
    await page.waitForFunction("window.collector");
    await click('[data-builder="pilot"]');
    assert.equal(asked.length, 0, "something was sent before the player agreed");
    // What had happened by then depends on the policy; the click and view of the builder come on top.
    const before = (await seen()).map((e) => e.eventInfo.eventId);
    await page.evaluate("collector.grant(), collector.grant()");
    await click('[data-builder="trapper"]');
    await page.evaluate("collector.withdraw()");
    await click('[data-builder="pilot"]');
    const until = asked.length;
    await page.evaluate("collector.grant()");
    await page.waitForTimeout(300);
    assert.equal(asked.length, until, "nothing of the time without consent is sent");
    await click('[data-builder="gunner"]');
    const old = asked.filter((o) => before.includes(o.eventInfo.eventId));
    assert.deepEqual(old.map((o) => o.event), history === "all" ? [...past, "ui.click", "builder.view"] : past);
    assert.deepEqual(asked.slice(old.length).map((o) => [o.event, o.eventInfo.builder ?? o.eventInfo.button]), ["trapper", "gunner"].flatMap((b) => [["ui.click", `builder:${b}`], ["builder.view", b]]));
    assert.equal(new Set(asked.map((o) => o.eventInfo.eventId)).size, asked.length);
    // The landing belongs to its own event.
    assert.deepEqual(asked.filter((o) => JSON.stringify(o).includes("utm_")).map((o) => o.event), past.slice(0, 1));
    traces[history] = asked.map(({ event, eventInfo, page, state }) => ({ event, eventId: eventInfo.eventId, page: !!page, campaign: !!eventInfo.campaign, state: state && Object.keys(state) }));
    await page.close();
  }
  await trace("collector", traces);
  step("a tool sends what the player has agreed to, and each event once");
  assert.deepEqual(faults, []);
  await context.close();
}

/** Finished runs while the storage fails, in two tabs and from older versions; and a choice of relics that was lost. */
async function saves() {
  let last = performance.now();
  const step = (what: string) => {
    console.log(`ok ${what} ${((performance.now() - last) / 1000).toFixed(1)} s`);
    last = performance.now();
  };
  const errors: string[] = [];
  const log: Record<string, unknown> = {};
  const device = async (kept: Record<string, unknown> = {}) => {
    const context = await browser.newContext({ viewport: { width: 960, height: 600 } });
    const tab = async () => {
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => (m.type() === "error" || m.text().startsWith("Telemetry")) && errors.push(m.text()));
      await page.addInitScript((kept) => {
        if (!localStorage.getItem("set")) for (const [key, value] of Object.entries({ ...kept, set: 1 })) localStorage.setItem(key, JSON.stringify(value));
        // The writes with these numbers fail, counted anew for each of them.
        for (const name of ["add", "put"] as const) {
          const real = IDBObjectStore.prototype[name];
          IDBObjectStore.prototype[name] = function (this: IDBObjectStore, ...given: [unknown, IDBValidKey?]) {
            const faults = JSON.parse(sessionStorage.getItem("faults") ?? "[]") as number[];
            const request = real.apply(this, given);
            if (faults.length && faults[0]-- === 0) {
              faults.shift();
              this.transaction.abort();
            }
            sessionStorage.setItem("faults", JSON.stringify(faults));
            return request;
          };
        }
        let xeno: Hook["__xeno"];
        Object.defineProperty(window, "__xeno", { get: () => xeno, set: (v) => (Object.getPrototypeOf((xeno = v).view.stage).render = () => {}) });
      }, kept);
      const ready = () => page.waitForFunction("window.__xeno && window.adobeDataLayer?.some?.((e) => e.event === 'app.ready')");
      await page.goto("http://localhost:4180/?quality=low", { timeout: 60000 });
      await ready();
      const go = (run: Run) => page.evaluate((run) => (window as never as Hook).__xeno.go(run), run);
      const fail = (...faults: number[]) => page.evaluate((faults) => sessionStorage.setItem("faults", JSON.stringify(faults)), faults);
      const reload = async () => {
        await page.reload();
        await ready();
      };
      return { page, go, fail, reload };
    };
    return { context, tab };
  };
  /** What stands in the ledger. */
  const ledger = (page: Awaited<ReturnType<typeof browser.newPage>>) =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((done) => {
        const r = indexedDB.open("xeno", 1);
        r.onsuccess = () => done(r.result);
      });
      const tx = db.transaction(["receipts", "book"]);
      const get = <T>(r: IDBRequest<T>) => new Promise<T>((done) => (r.onsuccess = () => done(r.result)));
      const [receipts, record] = await Promise.all([get(tx.objectStore("receipts").getAll()), get(tx.objectStore("book").get("record"))]);
      db.close();
      return { receipts: receipts.length, wins: (record as RunRecord).wins[0], runs: (record as RunRecord).runs.length, days: (record as RunRecord).runs.map((r) => r.day), pending: localStorage.getItem("xeno:pending") };
    });
  const won: Run = { ...onPaper(homeRun(5), (r) => r.phase === "won"), runId: "R1" };
  const once = { receipts: 1, wins: 1, runs: 1, days: [new Date().toISOString().slice(0, 10)], pending: null };

  for (const n of [0, 1, 2]) {
    const { context, tab } = await device();
    const { page, go, fail, reload } = await tab();
    await page.waitForFunction(async () => JSON.parse(localStorage.getItem("xeno:record") ?? "{}").rev === 1);
    await fail(n, n);
    await go(won);
    await page.locator(".saving >> text=not saved yet").waitFor();
    assert.ok(!(await page.locator(".gained").count()), "nothing is unlocked before it is saved");
    const [first] = JSON.parse((await ledger(page)).pending!) as Run[];
    // Also on the way through the menu, and the first new try fails too.
    await page.click('[data-a="title"]');
    await page.click('[data-a="retry"]');
    await page.locator(".saving >> text=not saved yet").waitFor();
    const [second] = JSON.parse((await ledger(page)).pending!) as Run[];
    assert.deepEqual([first.runId, first.ended], [second.runId, second.ended]);
    const failed = await ledger(page);
    assert.deepEqual([failed.receipts, failed.wins, failed.runs], [0, 0, 0]);
    await page.click('[data-a="retry"]');
    await page.locator(".saving").waitFor({ state: "detached" });
    await page.waitForFunction(() => !localStorage.getItem("xeno:pending"));
    assert.deepEqual(await ledger(page), once);
    for (let i = 0; i < 2; i++) await reload();
    await page.waitForTimeout(300);
    assert.deepEqual(await ledger(page), once);
    await page.click('[data-a="new"]');
    assert.deepEqual([await page.locator('[data-level="1"]').isDisabled(), await page.locator('[data-level="2"]').isDisabled()], [false, true]);
    log[`write ${n} fails twice`] = { afterFailures: { ...failed, pending: [{ runId: second.runId, ended: second.ended }] }, afterRetryAndTwoReloads: await ledger(page) };
    await context.close();
  }
  step("a win counts once, whichever write fails");

  const two = await device();
  const [a, b] = [await two.tab(), await two.tab()];
  await Promise.all([a.go(won), b.go(won)]);
  await a.page.waitForFunction(() => !localStorage.getItem("xeno:pending"));
  await b.page.waitForTimeout(500);
  assert.deepEqual(await ledger(a.page), once);
  log["two tabs"] = await ledger(a.page);
  // A new run begins before the last one is saved.
  await b.page.close();
  await a.fail(0);
  await a.go({ ...won, runId: "R2" });
  await a.page.locator(".saving >> text=not saved yet").waitFor();
  await a.page.click('[data-a="new"]');
  await a.page.click('[data-a="start"]');
  await a.reload();
  await a.page.waitForFunction(() => !localStorage.getItem("xeno:pending"));
  assert.deepEqual([(await ledger(a.page)).wins, (await ledger(a.page)).receipts], [2, 2]);
  assert.ok(await a.page.locator('[data-a="resume"]').isVisible());
  await two.context.close();
  step("two tabs count a run once, and a result outlives the next run");

  const old = settle(newRecord(), won, "2026-01-01");
  const legacy = await device({ "xeno:record": old.record, "xeno:run": old.run });
  const c = await legacy.tab();
  await c.page.waitForFunction(async () => JSON.parse(localStorage.getItem("xeno:record")!).rev === 1);
  assert.deepEqual(await ledger(c.page), { ...once, days: ["2026-01-01"] });
  // The database is lost and cannot be made again at once: the copy still shows everything.
  await c.page.evaluate(() => {
    const record = JSON.parse(localStorage.getItem("xeno:record")!);
    delete record.rev;
    localStorage.setItem("xeno:record", JSON.stringify(record));
    sessionStorage.setItem("faults", "[0]");
  });
  await c.reload();
  assert.match(await c.page.locator(".best").first().innerText(), /Best result: Victory/);
  await c.reload();
  await c.page.waitForFunction(async () => JSON.parse(localStorage.getItem("xeno:record")!).rev > 1);
  assert.deepEqual(await ledger(c.page), { ...once, days: ["2026-01-01"] });
  await legacy.context.close();
  step("the record of an older version is taken over, and stays readable when that fails");

  const reward: Run = { ...onPaper(homeRun(42), (r) => r.phase === "reward"), runId: "R3" };
  for (const [name, spoiled] of Object.entries({ mended: { ...reward, offers: [] }, renewed: { ...reward, offers: [], pool: 1 } })) {
    const lost = await device({ "xeno:run": spoiled });
    const { page } = await lost.tab();
    await page.click('[data-a="resume"]');
    await page.click('[data-a="step"]');
    if (name === "renewed") {
      await page.screenshot({ path: process.env.TRACE ? join(process.env.TRACE, "relics-lost.png") : undefined });
      assert.equal(await page.locator(".relic").count(), 0);
      await page.click('[data-a="renew"]');
    }
    const offered = await page.locator("[data-relic]").evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.relic));
    assert.equal(offered.length, 3);
    if (name === "mended") assert.deepEqual(offered, reward.offers);
    await page.click("[data-relic] >> nth=1");
    const now = await page.evaluate(() => JSON.parse(localStorage.getItem("xeno:run")!) as Run);
    assert.deepEqual([now.phase, now.column, now.log.length, now.genomes, now.relics], ["map", reward.column + 1, reward.log.length, reward.genomes, [offered[1]]]);
    log[`relics ${name}`] = { stored: spoiled.offers, offered, chosen: now.relics, column: [reward.column, now.column], missions: [reward.log.length, now.log.length] };
    await lost.context.close();
  }
  step("lost relics are put back, or the page offers a way on");
  assert.deepEqual(errors, []);
  await trace("saves", log);
}
