import { launch } from "./browser";

/**
 * A landscape and its aliens in four pictures, `shots/land-<mission>-<name>.png` (`npm run dev` running): the board, close by, everyone in a row, the boss.
 * `npx vite-node scripts/land.ts -- icefall frostling,stalker,revenant warden [quality] [race]`; with a race only the picture on its card.
 */
const [mission = "icefall", aliens = "frostling,stalker,revenant,rimecaller,frostwing,glacier", boss = "warden", quality = "high", card] = process.argv.slice(2).filter((a) => a !== "--");
const browser = await launch();
const page = await browser.newPage({ viewport: card ? { width: 640, height: 280 } : { width: 1600, height: 900 } });
page.on("pageerror", (e) => console.log("page error", e.message, e.stack?.split("\n")[1]));
page.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 900)));
await page.goto(`http://localhost:4180/?quality=${quality}&mission=${mission}`);
await page.waitForFunction("window.__xeno");
await page.addStyleTag({ content: ".hud,.guide{opacity:0!important}" });
const shoot = async (name: string, wait = 2500) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `shots/land-${mission}-${name}.png`, timeout: 120000 });
  console.log(`shots/land-${mission}-${name}.png`);
};
if (!card) await shoot("board");
/** The longest straight of the path, and the camera over it. */
await page.evaluate(() => {
  const { game, view } = (window as never as { __xeno: any }).__xeno;
  const { path, width, height } = game.mission.map;
  let best = [0, 0];
  for (let i = 6; i < path.length; i++) {
    let n = i;
    while (path[n + 1] && path[n + 1].y === path[i].y) n++;
    if (n - i > best[1] - best[0]) best = [i, n];
  }
  const mid = path[Math.round((best[0] + best[1]) / 2)];
  Object.assign(window, { __row: { from: best[0], to: best[1], x: mid.x - (width - 1) / 2, z: mid.y - (height - 1) / 2 } });
  view.camera.look(mid.x - (width - 1) / 2, mid.y - (height - 1) / 2 + 0.6, 0.42, 0.25);
});
if (!card) await shoot("near");
for (const [name, kinds, zoom] of card ? ([["boss", boss, 0.36]] as const) : ([["row", aliens, 0.3], ["boss", boss, 0.26]] as const)) {
  await page.evaluate(
    ({ kinds, zoom }) => {
      const { game, view } = (window as never as { __xeno: any }).__xeno;
      const row = (window as never as { __row: { from: number; to: number; x: number; z: number } }).__row;
      game.tick = () => {};
      const gap = Math.min(1.15, (row.to - row.from) / kinds.length);
      const mid = (row.from + row.to) / 2;
      game.state.aliens = kinds.map((kind, i) => ({ id: 900 + i, kind, hp: 9e5, maxHp: 9e5, distance: mid + ((kinds.length - 1) / 2 - i) * gap, pace: 1, act: 99 }));
      view.camera.look(row.x, row.z + 0.1, zoom, 0.15);
    },
    { kinds: kinds.split(","), zoom },
  );
  if (!card) await shoot(name);
}
if (card) {
  // The picture on the card of the race; belongs into src/assets/races/.
  await page.evaluate(() => {
    const { view } = (window as never as { __xeno: any }).__xeno;
    const row = (window as never as { __row: { x: number; z: number } }).__row;
    view.camera.look(row.x, row.z + 0.2, 0.36, 0.2);
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `shots/card-${card}.jpg`, type: "jpeg", quality: 82, timeout: 120000 });
}
await browser.close();
