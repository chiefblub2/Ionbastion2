import { ALIENS } from "../src/content/aliens";
import { ACTS } from "../src/content/missions";
import { PARTS, PART_IDS } from "../src/content/parts";
import { RELICS, modsOf } from "../src/content/relics";
import { TOWER_KINDS } from "../src/content/towers";
import type { Mission, PartId, RelicKind, TowerKind } from "../src/sim/types";
import { play } from "./bot";

/**
 * How much tougher the aliens may be for the same result when the player has one part, a full set or one relic.
 * A minute or two each. `-- mortar flak` measures the parts of those towers, `-- relics` and `-- strong` the relics, `-- veterans` only that one; several calls at once are faster.
 */
const words = process.argv.slice(2).filter((a) => a !== "--");
/** Each tower with a helper for what it cannot hit; the parts change only the tower itself. */
const TEAMS: Record<TowerKind, TowerKind[]> = {
  railgun: ["railgun", "railgun", "flak"],
  mortar: ["mortar", "mortar", "flak"],
  arc: ["arc", "arc", "railgun"],
  acid: ["acid", "railgun", "acid", "flak"],
  flak: ["railgun", "flak", "flak"],
  cryo: ["railgun", "cryo", "railgun", "flak"],
};
const STEP = 1.09;
const DRILLS = [1, 2, 2, 3];

/** The core that is left at one toughness, as a share. */
function left(mission: Mission, towers: TowerKind[] | "smart", toughness: number) {
  const { state } = play({ ...mission, toughness: (mission.toughness ?? 1) * toughness }, { drills: DRILLS, towers }).game;
  return state.status === "won" ? state.core / mission.core : 0;
}
/** The logarithm of the toughness a defense holds, averaged over missions; the core that is left smooths the steps. What the plain defense holds without a scratch is not played again. */
function scale(missions: Mission[], towers: TowerKind[] | "smart") {
  const holds = (from: number[], change: (m: Mission) => Mission, note?: (i: number, toughness: number) => void) =>
    missions.reduce((sum, m, i) => {
      let area = Math.log(from[i]);
      let whole = true;
      for (let toughness = from[i], lost = 0; lost < 3; toughness *= STEP) {
        const share = left(change(m), towers, toughness);
        whole &&= share === 1;
        if (whole) note?.(i, toughness);
        lost = share ? 0 : lost + 1;
        area += share * Math.log(STEP);
      }
      return sum + area;
    }, 0) / missions.length;
  const from = missions.map(() => 0.25);
  const safe = [...from];
  const plain = holds(from, (m) => m, (i, toughness) => (safe[i] = Math.max(0.25, toughness / STEP ** 2)));
  return (change: (m: Mission) => Mission) => holds(safe, change) - plain;
}
const percent = (log: number) => `${log < 0 ? "" : "+"}${((Math.exp(log) - 1) * 100).toFixed(0)}%`.padStart(5);

const middle: Mission[] = [...ACTS[0].missions.slice(1), ...ACTS[1].missions.slice(0, 3)];
/** Flak needs something to shoot at: every wave flies, with the same health. */
const flying = (m: Mission): Mission => ({ ...m, waves: m.waves.map((w) => [{ alien: "drifter", interval: 0.8, delay: 0, count: Math.ceil(w.reduce((sum, g) => sum + g.count * ALIENS[g.alien].hp, 0) / ALIENS.drifter.hp / 1.5) }]) });
for (const tower of TOWER_KINDS.filter((t) => words.includes(t))) {
  const team = TEAMS[tower];
  const gained = scale(tower === "flak" ? middle.map(flying) : middle, team);
  const gain = (parts: PartId[]) => gained((m) => ({ ...m, parts: { [tower]: parts } }));
  for (const id of PART_IDS.filter((id) => (PARTS[id].tower ?? tower) === tower)) console.log(`${tower.padEnd(8)} ${PARTS[id].name.padEnd(18)} ${percent(gain([id]))}`);
  const slots = ["barrel", "power"].map((slot) => PART_IDS.filter((id) => PARTS[id].tower === tower && PARTS[id].slot === slot));
  for (const a of slots[0]) for (const b of slots[1]) console.log(`${tower.padEnd(8)} ${`${PARTS[a].name}, ${PARTS[b].name}, Tall Mount`.padEnd(48)} ${percent(gain([a, b, "mount"]))}`);
}
for (const [word, strong] of [["relics", false], ["strong", true]] as const) {
  const some = (Object.keys(RELICS) as RelicKind[]).filter((r) => words.includes(r));
  if (!words.includes(word) && !some.some((r) => !!RELICS[r].strong === strong)) continue;
  const gained = scale(middle, "smart");
  for (const id of (Object.keys(RELICS) as RelicKind[]).filter((r) => !!RELICS[r].strong === strong && RELICS[r].mods && (words.includes(word) || some.includes(r)))) {
    const mods = modsOf([id]);
    console.log(`${RELICS[id].name.padEnd(20)} ${percent(gained((m) => ({ ...m, ore: m.ore + mods.ore, mods })))}`);
  }
}
