import { stagesOf } from "../src/content/races";
import { ALIENS } from "../src/content/aliens";
import { PARTS, PART_IDS } from "../src/content/parts";
import { RELICS, modsOf } from "../src/content/relics";
import { BUILDERS, BUILDER_IDS, builderOf } from "../src/content/builders";
import { TOWER_KINDS } from "../src/content/towers";
import type { BuilderId, Mission, PartId, RelicKind, TowerKind } from "../src/sim/types";
import { type Role, roleOf, towerFor } from "./bot";
import { crew } from "./crew";
import type { HoldJob, HoldResult } from "./jobs";

/**
 * How much tougher the aliens may be for the same result when the player has one part, a full set or one relic.
 * `-- mortar flak` measures the parts of those towers, `-- trapper` of all towers of a builder, `-- relics` and `-- strong` the relics, `-- veterans` only that one. All cores work on it.
 */
const words = process.argv.slice(2).filter((a) => a !== "--");
/** Each tower with a helper for what it cannot hit; the parts change only the tower itself. */
const TEAMS: Record<Role, Role[]> = {
  lead: ["lead", "lead", "air"],
  blast: ["blast", "blast", "air"],
  shock: ["shock", "shock", "lead"],
  acid: ["acid", "lead", "acid", "air"],
  air: ["lead", "air", "air"],
  slow: ["lead", "slow", "lead", "air"],
};
const STEP = 1.09;

type Change = (m: Mission) => Mission;
interface Ask {
  label: string;
  missions: Mission[];
  towers: TowerKind[] | "smart";
  change: Change;
  /** Towers of a builder made up for the comparison. */
  mixed?: TowerKind[];
}
const asked: Ask[] = [];
/** Notes a question: how much more toughness the defense holds after the change, averaged over the missions. All are answered together at the end. */
const ask = (label: string, missions: Mission[], towers: Ask["towers"], change: Change, mixed?: TowerKind[]) => asked.push({ label, missions, towers, change, mixed });
async function answer() {
  const start = performance.now();
  const plain = [...new Map(asked.flatMap((a) => a.missions.map((m) => [keyOf(m, a.towers), { do: "hold" as const, mission: m, towers: a.towers, from: START, step: STEP }]))).entries()];
  const base = new Map((await crew(plain.map(([, job]) => job), (j) => `plain ${j.mission.id}`)).map((r, i) => [plain[i][0], r]));
  // What the plain defense holds nearly unharmed is not played again: up to there the result is taken as the same.
  const jobs = asked.flatMap((a) =>
    a.missions.map((m): HoldJob & { label: string } => ({
      do: "hold", label: a.label, mission: a.change(m), towers: a.towers, from: START * STEP ** skipped(base.get(keyOf(m, a.towers))), step: STEP,
      mixed: a.mixed,
    })));
  const results = await crew(jobs, (j) => `${j.label.trim()} ${j.mission.id}`);
  let next = 0;
  for (const { label, missions, towers } of asked) {
    const gains = missions.map((m) => [results[next++], base.get(keyOf(m, towers))] as const);
    const sum = gains.reduce((total, [r, b]) => total + (r && b ? r.area + lentBy(b) - b.area : NaN), 0);
    console.log(label, percent(sum / missions.length));
  }
  console.log(`${plain.length + jobs.length} missions with rising toughness in ${((performance.now() - start) / 1000).toFixed(0)} s`);
}
/** Low enough for the weakest team, or nothing would be measured. */
const START = 0.12;
/** Tries left out, up to two before the plain defense first loses a tenth of the core. */
const skipped = (plain?: HoldResult) => Math.max(0, (plain?.shares.findIndex((s) => s < 0.9) ?? 0) - 2);
/** What the plain defense gained in the tries that were taken from it, and not as if it had held everything. */
const lentBy = (plain: HoldResult) => plain.shares.slice(0, skipped(plain)).reduce((sum, s) => sum - (1 - s) * Math.log(STEP), 0);
const keyOf = (m: Mission, towers: Ask["towers"]) => JSON.stringify([m.id, m.builder, towers, m.waves.length, m.waves[0]]);
const percent = (log: number) => `${log < 0 ? "" : "+"}${((Math.exp(log) - 1) * 100).toFixed(0)}%`.padStart(5);

const middle: Mission[] = [...stagesOf(1).slice(1), ...stagesOf(2).slice(0, 3)];
/** Flak needs something to shoot at: every wave flies, with the same health. */
const flying = (m: Mission): Mission => ({
  ...m,
  waves: m.waves.map((w) => [{ alien: "drifter", interval: 0.8, delay: 0, count: Math.ceil(w.reduce((sum, g) => sum + g.count * ALIENS[g.alien].hp, 0) / ALIENS.drifter.hp / 1.5) }]),
});
for (const tower of words.includes("swap") ? [] : TOWER_KINDS.filter((t) => words.includes(t) || words.includes(builderOf(t)))) {
  const role = roleOf(tower);
  const builder = builderOf(tower);
  const team = TEAMS[role].map((r) => towerFor(builder, r));
  const missions = (role === "air" ? middle.map(flying) : middle).map((m) => ({ ...m, builder }));
  const fit = (label: string, parts: PartId[]) => ask(`${tower.padEnd(10)} ${label.padEnd(48)}`, missions, team, (m) => ({ ...m, parts: { [tower]: parts } }));
  for (const id of PART_IDS.filter((id) => (PARTS[id].tower ?? tower) === tower)) fit(PARTS[id].name, [id]);
  const slots = ["barrel", "power"].map((slot) => PART_IDS.filter((id) => PARTS[id].tower === tower && PARTS[id].slot === slot));
  for (const a of slots[0]) for (const b of slots[1]) fit(`${PARTS[a].name}, ${PARTS[b].name}, Tall Mount`, [a, b, "mount"]);
}
/* `-- swap trapper`: the Gunner with one tower of another builder instead of its own, and that builder whole (`swap whole trapper`: only that). 0% is as strong as the Gunner. */
const other = BUILDER_IDS.find((b) => words.includes(b));
if (other && words.includes("swap")) {
  const some = BUILDERS[other].towers.filter((t) => words.includes(t));
  for (const tower of words.includes("whole") ? [] : some.length ? some : BUILDERS[other].towers) {
    const mixed = BUILDERS.gunner.towers.map((t) => (roleOf(t) === roleOf(tower) ? tower : t));
    ask(`${tower.padEnd(12)} instead of ${towerFor("gunner", roleOf(tower)).padEnd(8)}`, middle, "smart", (m) => ({ ...m, builder: "mixed" as BuilderId }), mixed);
  }
  if (!some.length) ask(other.padEnd(12), middle, "smart", (m) => ({ ...m, builder: other }));
}
for (const [word, strong] of [["relics", false], ["strong", true]] as const) {
  for (const id of (Object.keys(RELICS) as RelicKind[]).filter((r) => !!RELICS[r].strong === strong && RELICS[r].mods && (words.includes(word) || words.includes(r)))) {
    const mods = modsOf([id]);
    ask(RELICS[id].name.padEnd(20), middle, "smart", (m) => ({ ...m, ore: m.ore + mods.ore, mods }));
  }
}
await answer();
