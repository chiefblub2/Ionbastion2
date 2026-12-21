import { mkdirSync } from "node:fs";
import { launch } from "./browser";

/**
 * Screenshots of the running game (`npm run dev`), after a fixed build and a jump into a wave.
 * `npx vite-node scripts/shots.ts -- [quality] [name ...]`
 */
const [quality = "high", ...only] = process.argv.slice(2).filter((a) => a !== "--");
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("GPU stall") && console.log(m.type(), m.text().slice(0, 900)));
page.on("pageerror", (e) => console.log("page error", e.message));
await page.goto(`http://localhost:4180/?quality=${quality}`);
await page.waitForFunction("window.__xeno");
mkdirSync("shots", { recursive: true });

const SHOTS: Record<string, { look?: [number, number, number, number]; run: string }> = {
  empty: { run: "" },
  board: {
    run: `
      game.state.ore = 5000;
      for (const [tower, x, y, ups] of [["railgun",4,3,2],["mortar",8,2,1],["railgun",10,4,1],["mortar",11,5,2],["railgun",7,7,0],["railgun",12,8,2],["mortar",15,7,0],["railgun",3,7,1],["railgun",14,4,0]]) {
        const r = command({ type: "build", tower, x, y }); if (!r.ok) console.warn(tower, x, y, r.reason);
        for (let i = 0; i < ups; i++) command({ type: "upgrade", id: r.id });
      }
      for (const [x, y] of [[7,5],[11,7],[1,4]]) command({ type: "drill", x, y });
      game.state.wave = 6;
      command({ type: "wave" });
      for (let i = 0; i < 30 * 17; i++) game.tick();
      game.drain();`,
  },
  near: { look: [-1, 0, 0.36, 0.25], run: "" },
  aliens: { look: [-6, -1.5, 0.28, 0.7], run: "" },
  nest: { look: [-7.5, -4, 0.32, -0.3], run: "" },
  core: { look: [6.5, 0, 0.32, 0.4], run: "" },
  blast: {
    look: [2, 0, 0.45, 0.2],
    run: `
      for (let i = 0; i < 400 && !game.drain().some((e) => e.type === "blast"); i++) game.tick();
      window.__boom = setInterval(() => view.consume([{ type: "blast", at: { x: 9, y: 5 }, radius: 1.2 }]), 700);`,
  },
  build: { run: `clearInterval(window.__boom); pick("mortar"); view.preview("mortar", { x: 16, y: 7 }, true);` },
};
for (const [name, shot] of Object.entries(SHOTS)) {
  if (shot.run) await page.evaluate(`{ const { game, view, command, pick } = window.__xeno; ${shot.run} }`);
  if (only.length && !only.includes(name)) continue;
  await page.evaluate((look) => (window as never as { __xeno: { view: { camera: { look: (...a: number[]) => void; reset: () => void } } } }).__xeno.view.camera.look(...(look ?? [0, 0, 1, 0])), shot.look);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `shots/${name}.png`, timeout: 120000 });
  console.log(`shots/${name}.png`);
}
await browser.close();
