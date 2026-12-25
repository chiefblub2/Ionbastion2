import { TOWERS } from "../content/towers";
import { GENOMES, GENOME_KINDS } from "../content/genomes";
import type { Run } from "../run/run";
import type { State, TowerKind } from "../sim/types";
import { type Bench, affordable, canSpend, untouched } from "./workshop";

export interface Hint {
  /** Names it for the data layer, whatever the text says. */
  id: string;
  text: string;
  /** The button it speaks of. */
  at?: TowerKind | "drill" | "wave";
}

/** What the player has done or holds, as far as the state does not tell. */
export interface Seen {
  /** A tower was looked at. */
  selected: boolean;
  tool?: string;
}

/** The next thing a first-time player should do, from the state alone. One thought at a time. `first` is the tower to begin with. */
export function guideOf(s: State, seen: Seen, touch = false, first: TowerKind = "railgun"): Hint | undefined {
  if (s.status === "won" || s.status === "lost" || s.wave > 4) return;
  const { name } = TOWERS[first];
  const tap = touch ? "Tap" : "Click";
  if (!s.towers.length) return { id: "build", at: first, text: touch ? `Tap the ${name}, then a cell next to the path. Tap the cell again to build.` : `Select the ${name} and place it next to the path. Corners cover the most path.` };
  if (s.wave === 0) return { id: "start", at: "wave", text: `The ${name} attacks automatically. Start the wave.` };
  if (!s.drills.length) {
    if (s.wave === 1 && s.status === "wave") return { id: "kills", text: "Every kill gives ore. You can build at any time, even during a wave." };
    if (seen.tool === "drill") return { id: "deposit", text: touch ? "Tap a glowing crystal. Tap it again to build." : "Place it on a glowing crystal. Crystals near the path hold the most ore." };
    return { id: "drill", at: "drill", text: `You need ore to build towers. ${tap} the Drill and place it on a green crystal to mine more.` };
  }
  if (s.wave <= 2) return s.status === "ready" ? { id: "next", at: "wave", text: "Drills only work during waves. Start the next wave." } : { id: "mining", text: "Your drill is mining ore. You can spend it right away." };
  if (!seen.selected) return { id: "upgrade", text: `${tap} a tower to upgrade it or change its target.` };
  if (s.kills) return { id: "adapt", text: "Aliens become resistant to the damage type you use most. Use different towers." };
}

export interface ShopHint {
  id: string;
  text: string;
  /** Which of all steps it is. */
  step: number;
  of: number;
  /** The field it speaks of. */
  at: "genomes" | "racks" | "genes" | "values" | "go" | "slots" | "close";
  /** It only explains: the player reads it and goes on. Without it the step is done by doing it. */
  next?: boolean;
}
const SHOP_STEPS = 7;

/** The tour through the first visit to the workshop, field by field. Nothing once the player goes on alone after the first purchase. */
export function shopGuideOf(run: Run, { tower, pick, looked, auto, read = [] }: Bench, touch = false): ShopHint | undefined {
  const count = GENOME_KINDS.reduce((sum, g) => sum + run.genomes[g], 0);
  const tap = touch ? "Tap" : "Click";
  const name = TOWERS[tower].name;
  const mine = GENOME_KINDS.filter((g) => run.genomes[g]).map((g) => GENOMES[g].name).join(" or ");
  const hint = (step: number, at: ShopHint["at"], id: string, text: string, next = false): ShopHint => ({ id: `shop-${id}`, step, of: SHOP_STEPS, at, text, ...(next && { next }) });
  if (untouched(run)) {
    if (!canSpend(run)) return read.includes("shop-empty") ? undefined : { ...hint(1, "genomes", "empty", "Genomes pay for upgrades here. You get them for every mission you win.", true), of: 1 };
    if (!looked && !read.includes("shop-genomes")) return hint(1, "genomes", "genomes", "These are your genomes. You win them in missions and spend them here to upgrade your towers.", true);
    if (!looked) return hint(2, "racks", "tower", `${tap} a tower you build often. An upgrade counts for all towers of its type.`);
    if (!pick) return hint(3, "genes", "genome", `Each genome gives the ${name} a different effect. ${tap} ${mine} to try it. Trying is free.`);
    if (!affordable(run, { tower, pick })) return hint(3, "genes", "price", `You don't have enough genomes for this one. ${tap} ${mine} instead.`);
    if (!read.includes("shop-values")) return hint(4, "values", "values", `This is how the ${name} changes. Green is what you gain.`, true);
    return hint(5, "go", "buy", `Press ${pick in GENOMES ? "Mutate" : "Install"} to buy it. Every ${name} has it for the rest of the run.`);
  }
  if (looked) return;
  if (!read.includes("shop-parts")) return hint(6, "slots", "parts", "Weapon parts are smaller upgrades. Every tower has three slots for them, and they cost genomes too.", true);
  const rest = canSpend(run) ? `You have ${count} genome${count > 1 ? "s" : ""} left. Spend ${count > 1 ? "them" : "it"} here or save ${count > 1 ? "them" : "it"} for later. ` : "Upgrade complete. ";
  return hint(7, "close", "done", `${rest}Press ${auto ? "Continue to choose your next mission" : "Back when you are done"}. You can come back from the map.`);
}
