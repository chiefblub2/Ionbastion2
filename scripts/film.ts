import { launch } from "./browser";
import { TOWERS } from "../src/content/towers";
import { towersOf } from "../src/content/builders";
import type { BuilderId } from "../src/sim/types";

/**
 * Six moments of a fight with all towers of a builder in one picture, `shots/film-<builder>-<mission>.png` (`npm run dev` running).
 * `npx vite-node scripts/film.ts -- trapper [level 1-4] [mission] [aliens a,b,c] [ms between two moments]`
 */
const [builder = "gunner", level = "3", mission = "sunken-yard", aliens = "skitter,drifter,gnawer,mite,drifter", every = "1300"] = process.argv.slice(2).filter((a) => a !== "--");
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
page.on("pageerror", (e) => console.log("page error", e.message, e.stack?.split("\n")[1]));
page.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 600)));
await page.goto(`http://localhost:4180/?quality=high&mission=${mission}&builder=${builder}`);
await page.waitForFunction("window.__xeno");
await page.addStyleTag({ content: ".hud,.guide{opacity:0!important}" });
await page.evaluate(
  ({ kinds, aliens, level }) => {
    const { game, view, command } = (window as never as { __xeno: any }).__xeno;
    command({ type: "wave" });
    const { state } = game;
    // Beside the way, not too close to the nest.
    const { map } = game.mission;
    const free = ({ x, y }: { x: number; y: number }) => x > 0 && y > 0 && x < map.width - 1 && y < map.height - 1 && !["path", "rock", "nest", "core"].includes(map.cells[y * map.width + x]);
    const spots: number[][] = [];
    for (let i = 7; spots.length < kinds.length && i < map.path.length; i++) {
      const p = map.path[i];
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const [x, y] = [p.x + dx, p.y + dy];
        if (spots.length < kinds.length && free({ x, y }) && !spots.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 2)) spots.push([x, y]);
      }
    }
    const middle = (axis: 0 | 1) => spots.reduce((sum, s) => sum + s[axis], 0) / spots.length;
    view.camera.look(middle(0) - (map.width - 1) / 2, middle(1) - (map.height - 1) / 2 + 0.6, 0.42, 0.1);
    state.towers = kinds.map((kind, i) => ({ id: 2000 + i, kind, x: spots[i][0], y: spots[i][1], level, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 }));
    // One alien that never comes keeps the wave going while everything is set up.
    state.spawns = state.spawns.slice(0, 1).map((s: object) => ({ ...s, at: 1e6 }));
    for (let i = 0; i < 300; i++) game.tick();
    state.aliens = Array.from({ length: 22 }, (_, i) => ({ id: 900 + i, kind: aliens[i % aliens.length], hp: 4e3, maxHp: 9e3, distance: 5 + i * 0.35, pace: 1, act: 1 }));
  },
  { kinds: towersOf({ builder: builder as BuilderId }).flatMap((k) => (k === "pylon" ? [k, k] : [k])).filter((k) => k in TOWERS), aliens: aliens.split(","), level: +level },
);
// The towers were put there by hand, so the grid has to be told.
await page.evaluate(`import("/src/sim/links.ts").then((m) => m.relink(window.__xeno.game))`);
const shots: string[] = [];
await page.waitForTimeout(1500);
for (let i = 0; i < 6; i++) { shots.push((await page.screenshot({ type: "jpeg", quality: 88 })).toString("base64")); await page.waitForTimeout(+every); }
await page.setViewportSize({ width: 2000, height: 1800 });
await page.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap">${shots.map((s) => `<img src="data:image/jpeg;base64,${s}" width=1000 height=600>`).join("")}`);
await page.screenshot({ path: `shots/film-${builder}-${mission}.png` });
await browser.close();
