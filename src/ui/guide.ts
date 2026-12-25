import { TOWERS } from "../content/towers";
import { GENOMES, GENOME_KINDS } from "../content/genomes";
import { type Run, owns } from "../run/run";
import type { PartId, State, TowerKind } from "../sim/types";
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
  /** Which of the three steps to the first purchase it is. */
  step?: number;
  /** What it speaks of. */
  at: "racks" | "genes" | "go" | "slots" | "close";
}

/** The way through the first visit to the workshop: a tower, a genome, the purchase, and what comes after. */
export function shopGuideOf(run: Run, { tower, pick, looked, auto }: Bench, touch = false): ShopHint {
  const count = GENOME_KINDS.reduce((sum, g) => sum + run.genomes[g], 0);
  const tap = touch ? "Tap" : "Click";
  const name = TOWERS[tower].name;
  const mine = GENOME_KINDS.filter((g) => run.genomes[g]).map((g) => GENOMES[g].name).join(" or ");
  const leave = `Press ${auto ? "Continue" : "Back"}`;
  const bought = !untouched(run);
  if (!bought && !canSpend(run)) return { id: "shop-empty", at: "close", text: "Genomes upgrade your towers here. You get them for every mission you win." };
  const genome = !!pick && pick in GENOMES;
  // What the tower has already is not for sale, so the hints after the purchase stay.
  if (pick && (genome || !owns(run, tower, pick as PartId))) {
    if (affordable(run, { tower, pick })) return { id: "shop-buy", at: "go", ...(!bought && { step: 3 }), text: `Green is what you gain. Press ${genome ? "Mutate" : "Install"} to buy it for every ${name} in this run.` };
    if (!bought) return { id: "shop-price", at: "genes", step: 2, text: `You don't have enough genomes for this one. ${tap} ${mine} instead.` };
  }
  if (!bought) {
    if (!looked) return { id: "shop-tower", at: "racks", step: 1, text: `You won ${count === 1 ? "a genome" : `${count} genomes`}. Use ${count === 1 ? "it" : "them"} to upgrade a tower. ${tap} the tower you build most.` };
    return { id: "shop-genome", at: "genes", step: 2, text: `${tap} ${mine} to see what it does to the ${name}. Trying is free.` };
  }
  if (canSpend(run)) return { id: "shop-more", at: "slots", text: `You have ${count} genome${count > 1 ? "s" : ""} left. Upgrade another tower, buy a weapon part here, or save ${count > 1 ? "them" : "it"}. ${leave} when you are done.` };
  return { id: "shop-done", at: "close", text: `Upgrade complete. ${leave} when you are done. You can come back from the map.` };
}
