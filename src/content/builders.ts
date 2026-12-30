import type { BuilderId, TowerKind } from "../sim/types";
import { COMMANDER } from "./builders/commander";
import { ENGINEER } from "./builders/engineer";
import { GUNNER } from "./builders/gunner";
import { PILOT } from "./builders/pilot";
import { TRAPPER } from "./builders/trapper";
import type { Kit } from "./kit";

const ALL: Record<BuilderId, Kit<never, never>> = { gunner: GUNNER, trapper: TRAPPER, pilot: PILOT, engineer: ENGINEER, commander: COMMANDER };
export const KITS = Object.values(ALL);

export interface Builder {
  name: string;
  text: string;
  hint?: string;
  towers: TowerKind[];
}
export const BUILDER_IDS = Object.keys(ALL) as BuilderId[];
export const BUILDERS = Object.fromEntries(BUILDER_IDS.map((id) => [
  id,
  { name: ALL[id].name, text: ALL[id].text, hint: ALL[id].hint, towers: Object.keys(ALL[id].towers) },
])) as Record<BuilderId, Builder>;
/** The towers a mission or run can build; without a builder those of the first. */
export const towersOf = ({ builder = "gunner" }: { builder?: BuilderId }) => BUILDERS[builder].towers;
export const builderOf = (tower: TowerKind) => BUILDER_IDS.find((b) => BUILDERS[b].towers.includes(tower))!;
