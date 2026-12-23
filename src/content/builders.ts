import type { BuilderId, Mission, TowerKind } from "../sim/types";

export interface Builder {
  name: string;
  /** How it plays, in one sentence. */
  text: string;
  /** Its towers in the order of the build menu; the first one is cheap and hits everything the first waves bring. */
  towers: TowerKind[];
}

export const BUILDERS: Record<BuilderId, Builder> = {
  gunner: { name: "Gunner", text: "Towers shoot at aliens in range", towers: ["railgun", "mortar", "arc", "acid", "flak", "cryo"] },
};
export const BUILDER_IDS = Object.keys(BUILDERS) as BuilderId[];
/** The towers a mission or run can build; without a builder those of the first. */
export const towersOf = ({ builder = "gunner" }: Pick<Mission, "builder">) => BUILDERS[builder].towers;
export const builderOf = (tower: TowerKind) => BUILDER_IDS.find((b) => BUILDERS[b].towers.includes(tower))!;
