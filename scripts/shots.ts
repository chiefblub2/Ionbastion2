import { mkdirSync } from "node:fs";
import { launch } from "./browser";

/**
 * Screenshots of the running game (`npm run dev`), after a fixed build and a jump into a wave.
 * `npx vite-node scripts/shots.ts -- [quality] [name ...]`
 */
/** Shots taken on the third map, away from the default scene. */
const YARD = ["swarm", "flyers", "fight", "screech", "arsenal", "traps"];
const [quality = "high", ...only] = process.argv.slice(2).filter((a) => a !== "--");
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("GPU stall") && console.log(m.type(), m.text().slice(0, 900)));
page.on("pageerror", (e) => console.log("page error", e.message, e.stack?.split("\n")[1]));
await page.goto(`http://localhost:4180/?quality=${quality}&mission=${process.env.MISSION ?? (only.some((n) => YARD.includes(n)) ? "sunken-yard" : "landfall")}&builder=${process.env.BUILDER ?? (only.includes("traps") ? "trapper" : "gunner")}`);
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
  // Every alien on a straight, seen from the side, and every tower at levels 1 to 3.
  swarm: {
    look: [-2.2, -3.6, 0.36, 0],
    run: `clearInterval(window.__boom); game.state.towers = []; game.state.drills = []; game.state.spawns = [];
      const kinds = ["skitter", "mite", "gnawer", "broodsac", "mender", "bulwark", "burrower", "drifter"];
      game.state.aliens = kinds.map((kind, i) => ({ id: 900 + i, kind, hp: 9e5, maxHp: 9e5, distance: 9.2 + i * 1.12, pace: 1, act: 1 }));
      game.state.aliens.push({ id: 990, kind: "matriarch", hp: 9e5, maxHp: 9e5, distance: 7.2, pace: 1, act: 99 }); game.tick = () => {};`,
  },
  flyers: {
    look: [2.6, -3.6, 0.3, 0],
    run: `clearInterval(window.__boom); game.state.towers = []; game.state.drills = []; game.state.spawns = [];
      game.state.aliens = ["burrower", "drifter", "burrower", "drifter", "mender", "bulwark"].map((kind, i) => ({ id: 900 + i, kind, hp: 9e5, maxHp: 9e5, distance: [17.3, 18.3, 19.8, 16, 15.5, 14.2][i], pace: 1, act: 1, ...(i > 3 ? { [i > 4 ? "acid" : "slow"]: { dps: 0, left: 9, factor: 1, source: 0 } } : {}) })); game.tick = () => {};`,
  },
  // Real shots at a real crowd.
  fight: {
    look: [-1.5, -2.2, 0.5, 0.1],
    run: `game.command({ type: "wave" }); game.state.towers = []; let id = 2000;
      [["arc", 7, 3], ["acid", 9, 3], ["flak", 11, 3], ["cryo", 5, 3], ["arc", 8, 1], ["flak", 6, 1]].forEach(([kind, x, y]) => game.state.towers.push({ id: id++, kind, x, y, level: 3, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 }));
      game.state.spawns = [];
      game.state.aliens = Array.from({ length: 26 }, (_, i) => ({ id: 900 + i, kind: ["skitter", "drifter", "gnawer", "broodsac", "mite", "bulwark"][i % 6], hp: 4e3, maxHp: 9e3, distance: 7 + i * 0.42, pace: 1, act: 1 }));
      // Beams outlive one slow software frame only when the effects run in slow motion.
      const update = view.fx.update.bind(view.fx); view.fx.update = (dt) => update(dt * 0.12);
      window.__boom = setInterval(() => game.state.towers.forEach((t) => (t.cooldown = 0)), 60);`,
  },
  screech: {
    look: [-1.5, -2.6, 0.45, 0.1],
    run: `game.command({ type: "wave" }); game.state.spawns = []; game.state.towers = []; let id = 2000;
      [["arc", 7, 3], ["mortar", 9, 3], ["railgun", 5, 3], ["cryo", 6, 1], ["railgun", 9, 1]].forEach(([kind, x, y]) => game.state.towers.push({ id: id++, kind, x, y, level: 2, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 }));
      game.state.aliens = [{ id: 900, kind: "matriarch", hp: 9e4, maxHp: 2e5, distance: 11, pace: 1, act: 0 }];
      window.__boom = setInterval(() => (game.state.aliens[0].screech = 0), 250);`,
  },
  // The Trapper at work: blades, mines, clouds, netted flyers, a gate and a field that drags.
  traps: {
    look: [-1.5, -2.2, 0.5, 0.1],
    run: `game.command({ type: "wave" }); game.state.towers = []; let id = 2000;
      [["saw", 7, 3], ["minelayer", 9, 3], ["harpoon", 11, 3], ["gravity", 5, 3], ["vent", 8, 1], ["gate", 6, 1]].forEach(([kind, x, y]) => game.state.towers.push({ id: id++, kind, x, y, level: 3, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 }));
      game.state.spawns = game.state.spawns.slice(0, 1).map((x) => ({ ...x, at: 1e6, time: 1e6, delay: 1e6 })); for (let i = 0; i < 300; i++) game.tick();
      game.state.aliens = Array.from({ length: 26 }, (_, i) => ({ id: 900 + i, kind: ["skitter", "drifter", "gnawer", "broodsac", "mite", "drifter"][i % 6], hp: 4e3, maxHp: 9e3, distance: 6 + i * 0.3, pace: 1, act: 1 }));
      const update = view.fx.update.bind(view.fx); view.fx.update = (dt) => update(dt * 0.3);`,
  },
  arsenal: {
    look: [-1.5, 2, 0.42, 0.25],
    run: `game.state.aliens = []; game.state.towers = []; let id = 2000;
      ["railgun", "mortar", "arc", "acid", "flak", "cryo"].forEach((kind, i) => { for (const level of [1, 2, 3]) game.state.towers.push({ id: id++, kind, x: 4 + i * 1.3, y: 6 + level * 1.2, level, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 }); });`,
  },
  build: { run: `clearInterval(window.__boom); pick("mortar"); view.preview("mortar", { x: 16, y: 7 }, true);` },
};
for (const [name, shot] of Object.entries(SHOTS)) {
  if (YARD.includes(name) ? !only.includes(name) : only.some((n) => YARD.includes(n))) continue;
  if (shot.run) await page.evaluate(`{ const { game, view, command, pick } = window.__xeno; ${shot.run} }`);
  if (only.length && !only.includes(name)) continue;
  await page.evaluate(
    (look) => (window as never as { __xeno: { view: { camera: { look: (...a: number[]) => void; reset: () => void } } } }).__xeno.view.camera.look(...(look ?? [0, 0, 1, 0])),
    shot.look
  );
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `shots/${name}.png`, timeout: 120000 });
  console.log(`shots/${name}.png`);
}
await browser.close();
