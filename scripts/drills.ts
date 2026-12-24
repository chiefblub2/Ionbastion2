import { mkdirSync, writeFileSync } from "node:fs";
import { DRILLS } from "../src/render/drills";
import type { Showcase } from "../src/render/showcase";
import type { Run } from "../src/run/run";
import { homeRun } from "../src/run/sample";
import { launch } from "./browser";

/**
 * The proposals for the drill beside the one of today, into `shots/drills/` (`npm run dev` running):
 * `-- crane crown` picks some, `film` adds the frames of a loop at level 3, `board` a mission with drills of every level.
 */
type Hook = { __xeno: { go: (run: Run) => void; exhibit: () => Showcase; game: any; view: any; command: (c: object) => { ok: boolean; id?: number } } };
const args = process.argv.slice(2).filter((a) => a !== "--");
const names = ["old", ...Object.keys(DRILLS)];
const wanted = names.filter((n) => args.includes(n));
const [film, board] = [args.includes("film"), args.includes("board")];
const [W, H] = film ? [360, 345] : [480, 460];
const FRAMES = 30;
const browser = await launch();
mkdirSync("shots/drills", { recursive: true });
const save = (name: string, url: string) => writeFileSync(`shots/drills/${name}.jpg`, Buffer.from(url.split(",")[1], "base64"));

/** All in one page: loading it costs far more than a picture. */
async function exhibit(names: string[]) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: film ? 1 : 1.5 });
  page.on("pageerror", (e) => console.log("page error", e.message));
  await page.goto(`http://localhost:4180/?quality=${film ? "medium" : "high"}`, { timeout: 60000 });
  await page.waitForFunction("window.__xeno", null, { timeout: 60000 });
  // As text, because vite-node would rewrite the import.
  await page.evaluate(`import("/src/render/scenery.ts").then((m) => void (window.__deposits = m.createDeposits))`);
  await page.evaluate((run) => {
    (window as never as Hook).__xeno.go(run);
    document.querySelector<HTMLElement>('[data-a="shop"]')!.click();
    const shop = (window as never as Hook).__xeno.exhibit() as any;
    shop.room = () => undefined;
    shop.frame = shop.render;
    shop.render = () => {};
    // It stands on a rich deposit, as in the game.
    const map = { width: 1, height: 1, deposits: [{ x: 0, y: 0 }], path: [{ x: 0, y: 1 }] };
    const [deposit] = (window as any).__deposits(map);
    deposit.group.position.set(0, 0, 0);
    deposit.setLeft(0.8);
    shop.table.add(deposit.group);
  }, homeRun(5, { builder: "gunner" }));
  const take = (name: string, level: number, t: number, yaw: number, busy = true) =>
    page.evaluate(({ name, level, t, yaw, busy }) => {
      const shop = (window as never as Hook).__xeno.exhibit() as any;
      if (shop.shown !== name + level) {
        history.replaceState(null, "", `?drill=${name}`);
        shop.now = undefined;
        shop.show({ kind: "drill", level, genes: {} });
        shop.goal = { reach: 0.8, tall: 1.3 };
        shop.now = { ...shop.goal };
        shop.shown = name + level;
      }
      const { gears, barrel } = shop.model;
      // Often enough for what comes to its place little by little.
      if (gears) for (let i = 0; i < 90; i++) for (const g of gears) g.move(g.piece, t, busy);
      else { barrel.rotation.y = -9 * t; barrel.position.y = Math.sin(t * 2.2) * 0.05; }
      for (let i = 0; i < 2; i++) { shop.yaw = yaw; shop.rest = 9; shop.frame.call(shop, 0.001); }
      return [...document.querySelectorAll("canvas")].find((c) => c.width > 100)!.toDataURL("image/jpeg", 0.93);
    }, { name, level, t, yaw, busy });
  for (const name of names) {
  const triangles: number[] = [];
  if (!film) for (const level of [1, 2, 3, 4]) {
    save(`${name}-${level}`, await take(name, level, 1.35, 2.62));
    triangles.push(await page.evaluate(() => { let n = 0; ((window as never as Hook).__xeno.exhibit() as any).model.root.traverse((m: any) => (n += m.geometry ? m.geometry.index.count / 3 : 0)); return n; }));
  }
  if (!film) save(`${name}-idle`, await take(name, 3, 1.35, 2.62, false));
  if (film) for (const level of [3]) for (let i = 0; i < FRAMES; i++) save(`film-${name}-${level}-${String(i).padStart(2, "0")}`, await take(name, level, i / 15, 2.62));
  console.log(name, "triangles by level", triangles.join(" "));
  }
  await page.close();
}

/** Drills of every level on the board, seen as in the game and from close by. */
async function mission(names: string[]) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 675 } });
  page.on("pageerror", (e) => console.log("page error", e.message));
  await page.goto("http://localhost:4180/?quality=medium&mission=landfall", { timeout: 60000 });
  await page.waitForFunction("window.__xeno", null, { timeout: 60000 });
  await page.addStyleTag({ content: ".hud,.guide,.news{opacity:0!important}" });
  const spots = await page.evaluate(() => {
    const { game, command } = (window as never as Hook).__xeno;
    const { state } = game;
    const { map } = game.mission;
    state.ore = 1e5;
    for (const [tower, x, y, ups] of [["railgun", 4, 3, 2], ["mortar", 8, 2, 1], ["railgun", 10, 4, 1], ["mortar", 11, 5, 2], ["railgun", 12, 8, 2]] as const) {
      const r = command({ type: "build", tower, x, y });
      for (let i = 0; i < ups; i++) command({ type: "upgrade", id: r.id });
    }
    for (const d of state.deposits) command({ type: "drill", x: d.x, y: d.y });
    state.drills.forEach((d: object, i: number) => Object.assign(d, { level: (i % 4) + 1, hp: 1e4 }));
    command({ type: "wave" });
    for (let i = 0; i < 200; i++) game.tick();
    // One alien that never comes keeps the wave, and with it the drills, going.
    state.spawns = [{ alien: "skitter", at: 1e6 }];
    game.drain();
    return state.drills.map((d: { x: number; y: number }) => [d.x - (map.width - 1) / 2, d.y - (map.height - 1) / 2]);
  });
  for (const name of names) {
    await page.evaluate((name) => {
      const { view } = (window as never as Hook).__xeno;
      history.replaceState(null, "", `?drill=${name}`);
      for (const u of view.units.values()) view.stage.scene.remove(u.model.root);
      view.units.clear();
      view.camera.look(0, 0, 1, 0);
    }, name);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `shots/drills/board-${name}.png`, timeout: 60000 });
    await page.evaluate(([x, y]) => (window as never as Hook).__xeno.view.camera.look(x, y, 0.36, 0), spots[Math.min(spots.length - 1, 3)]);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `shots/drills/near-${name}.png`, timeout: 60000 });
    console.log("board", name);
  }
  console.log(JSON.stringify(spots));
}

const list = wanted.length ? wanted : names;
await (board ? mission : exhibit)(list);
await browser.close();
