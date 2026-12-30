import { experienced, launch } from "./browser";
import { type Outcome, type Run, choose, finishMission, leaveCamp, meet, newRun, splice, takeRelic } from "../src/run/run";
import { dayOf, settle } from "../src/run/record";
import { onPaper, someRecord, wayInto, homeRun } from "../src/run/sample";

/** Pictures of every screen of a run into `shots/` (`npm run dev` running), and a check that nothing overflows sideways. `-- map camp` picks some. */
const won = (dealt: Partial<Outcome["dealt"]>): Outcome => ({ status: "won", core: 14, kills: 118, mined: 640, dealt: { kinetic: 0, thermal: 0, shock: 0, acid: 0, ...dealt } });
const today = dayOf(new Date());
const record = someRecord(today);
/** Pages behind the title, by the buttons that lead there. */
const PAGES: Record<string, string[]> = { best: [], new: ["new"], daily: ["daily"], history: ["history"] };
const states: Record<string, Run | undefined> = { title: undefined, ...Object.fromEntries(Object.keys(PAGES).map((k) => [k, undefined])) };
let run = finishMission(choose(homeRun(5), 0), won({ kinetic: 9 }));
states.reward = run;
states.race = newRun(5);
run = states.map = takeRelic(run, run.offers[0]);
run = states.harvest = finishMission(choose(run, 0), won({ kinetic: 9, thermal: 5, shock: 3, acid: 2 }));
run = choose(takeRelic(run, run.offers[1]), 0);
states.camp = run;
const genome = (["chitin", "spore", "synapse"] as const).find((g) => run.genomes[g])!;
run = states["map-elite"] = leaveCamp(splice(run, "railgun", genome));
run = { ...choose(run, 1), hybrids: { railgun: "chitin", mortar: "spore", arc: "synapse", acid: "chitin", flak: "spore", cryo: "synapse" } };
states.hybrids = run;
states.mutants = { ...run, swarm: { plating: 2, frenzy: 1, regrowth: 1, mucus: 1 } };
states["mutants-heat"] = { ...run, swarm: { heatscale: 2, insulation: 2 } };
states.act = wayInto(2, 5);
states["race-2"] = takeRelic(states.act, states.act.offers[0]);
const rifts = meet(states["race-2"], "ember");
states["map-rifts"] = rifts;
states.boss = onPaper(rifts, (r) => r.column === 5 && r.phase === "map");
states["camp-crew"] = { ...onPaper(rifts, (r) => r.phase === "camp"), relics: ["crew", "optics"], core: 9, genomes: { chitin: 3, spore: 2, synapse: 2 } };
states["camp-second"] = {
  ...onPaper(rifts, (r) => r.phase === "camp"),
  hybrids: { railgun: "chitin", mortar: "chitin", arc: "synapse", flak: "spore" },
  potent: ["mortar"],
  campUsed: "genomes",
  genomes: { chitin: 5, spore: 2, synapse: 3 },
};
states["act-3"] = wayInto(3, 5);
const hive = meet(takeRelic(states["act-3"], states["act-3"].offers[0]), "hive");
states["map-hive"] = onPaper(hive, (r) => r.column === 1);
states["boss-hive"] = onPaper(hive, (r) => r.column === 5 && r.phase === "map");
states["camp-twin"] = {
  ...onPaper(hive, (r) => r.phase === "camp"),
  hybrids: { railgun: "chitin", mortar: "chitin", arc: "synapse", flak: "spore", cryo: "spore" },
  potent: ["mortar", "arc"],
  twins: { arc: "spore", railgun: "synapse" },
  genomes: { chitin: 4, spore: 7, synapse: 5 },
};
states.hive = states["hive-boss"] = { ...states["boss-hive"], column: 5, lane: 0, phase: "mission", swarm: {} };
states["hive-mutants"] = { ...states.hive, swarm: { coldblood: 2, bloodlust: 2 } };
states.twins = {
  ...states.hive,
  hybrids: { railgun: "chitin", mortar: "spore", arc: "synapse", acid: "chitin", flak: "spore", cryo: "synapse" },
  potent: ["railgun", "mortar", "arc", "acid", "flak", "cryo"],
  twins: { railgun: "synapse", mortar: "chitin", arc: "spore", acid: "spore", flak: "synapse", cryo: "chitin" },
};
states.won = onPaper(rifts, (r) => r.phase === "won");
states.rifts = states["rift-boss"] = { ...states.boss, column: 5, lane: 0, phase: "mission", swarm: { carapace: 2, overbrood: 1 } };
states.second = {
  ...states.rifts,
  hybrids: { railgun: "chitin", mortar: "spore", arc: "synapse", acid: "chitin", flak: "spore", cryo: "synapse" },
  potent: ["railgun", "mortar", "arc", "acid", "flak", "cryo"],
};
states["level-4"] = { ...states.rifts, hybrids: {} };
states["won-level"] = settle(record, { ...states.won, difficulty: 3, counted: undefined }, today).run;
states["won-daily"] = { ...states.won, daily: today, counted: { daily: true } };
states["map-level"] = { ...states["map-rifts"], difficulty: 5, daily: today };
states.result = finishMission(run, { ...won({}), status: "lost", core: 0 });

const INJECT: Record<string, string> = {
  hybrids: `["railgun", "mortar", "arc", "acid", "flak", "cryo"].forEach((kind, i) => { for (const level of [1, 3]) game.state.towers.push({ id: 100 + i * 3 + level, kind, x: 6 + i * 1.4, y: 5 + level * 0.9, level, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 }); }); view.camera.look(-0.2, 0.2, 0.36, 0.1);`,
  mutants: `game.state.aliens = ["skitter", "mite", "gnawer", "broodsac", "mender", "bulwark", "burrower", "drifter"].map((kind, i) => ({ id: 900 + i, kind, hp: 9e5, maxHp: 9e5, distance: 15.4 + i * 1.12 + (kind === "burrower" ? 1.5 : 0), pace: 1, act: 1 })); const p = game.mission.map.path[19]; view.camera.look(p.x - 9.5, p.y - 6, 0.4, 0);`,
};
INJECT["mutants-heat"] = INJECT.mutants;
const line = (kinds: string, gap: number, look: string) =>
  `game.state.aliens = ${kinds}.map((kind, i) => ({ id: 900 + i, kind, hp: 9e5, maxHp: 9e5, distance: 6.4 - i * ${gap}, pace: 1, act: 1, ...(kind === "slagback" ? { crust: 9 } : {}) })); const p = game.mission.map.path[4]; view.camera.look(p.x - 9.5, p.y - 6, ${look});`;
INJECT.rifts = line('["cinderling", "slagback", "emberwing", "ashweaver"]', 1.15, "0.3, 0");
INJECT["rift-boss"] = line('["tyrant"]', 1, "0.34, 0.2");
INJECT["level-4"] = `["railgun", "mortar", "arc", "acid", "flak", "cryo"].forEach((kind, i) => { for (const level of [3, 4]) game.state.towers.push({ id: 100 + i * 9 + level, kind, x: 6 + i * 1.4, y: 3 + level * 1.1, level, cooldown: 0, spent: 0, priority: "first", damageDealt: 0, kills: 0 }); }); view.camera.look(0, 1, 0.36, 0.1);`;

INJECT.second = INJECT["level-4"];
INJECT.twins = INJECT["level-4"];
INJECT.hive = line('["ravager", "shade", "carrier", "binder", "gnawer"]', 1.1, "0.3, 0");
INJECT["hive-mutants"] = INJECT.hive;
INJECT["hive-boss"] = line('["hivemind"]', 1, "0.34, 0.2").replace("act: 1", 'act: 99, adapt: 99, guard: "kinetic", hp: 5e5');

const only = process.argv.slice(2).filter((a) => a !== "--");
const browser = await launch();
const wanted = Object.entries(states).filter(([name]) => !only.length || only.includes(name));
// Three at a time: more of them starve each other of the processor.
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let next = wanted.shift(); next; next = wanted.shift()) await shoot(...next);
  }),
);
await browser.close();

async function shoot(name: string, state: Run | undefined) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (state) await context.addInitScript((text) => localStorage.setItem("xeno:run", text), JSON.stringify(state));
  if (name in PAGES || /level|daily/.test(name)) await context.addInitScript((text) => localStorage.setItem("xeno:record", text), JSON.stringify(record));
  const page = await context.newPage();
  await experienced(page);
  page.on("pageerror", (e) => console.log("PAGE ERROR", name, e.message));
  await page.goto(`http://localhost:4180/?quality=${INJECT[name] ? "medium" : "low"}`, { timeout: 60000 });
  await page.waitForFunction("window.__xeno");
  if (state) await page.evaluate("window.__xeno.enter()");
  // Behind a page one picture of the board is enough; software WebGL would draw it again and again.
  if (!INJECT[name]) await page.evaluate("requestAnimationFrame(() => { Object.getPrototypeOf(window.__xeno.view.stage).render = () => {}; })");
  for (const button of PAGES[name] ?? []) await page.click(`[data-a="${button}"]`);
  if (INJECT[name]) await page.evaluate(`{ const { game, view } = window.__xeno; ${INJECT[name]} }`);
  await page.waitForTimeout(INJECT[name] ? 2500 : 600);
  const wide = await page.evaluate(() => [...document.querySelectorAll(".screen *, .hud *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1).length);
  if (wide) console.log(`OVERFLOW ${name}: ${wide} elements`);
  const hidden = await page.evaluate(() => [...document.querySelectorAll(".screen .go")].filter((b) => b.getBoundingClientRect().bottom > innerHeight).length);
  if (hidden) console.log(`OUT OF SIGHT ${name}: the way on`);
  // Rewards come in steps.
  for (let step = 0, more = true; more; step++) {
    const path = `shots/screen-${name}${step || ""}.png`;
    await page.screenshot({ path, timeout: 60000 });
    console.log(path);
    more = await page.locator('[data-a="step"]').isVisible();
    if (more) await page.click('[data-a="step"]');
  }
  await context.close();
}
