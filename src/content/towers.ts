import type { TowerDef, TowerKind } from "../sim/types";
import { KITS } from "./builders";

export const TOWERS = Object.assign({}, ...KITS.map((k) => k.towers)) as Record<TowerKind, TowerDef>;
export const TOWER_KINDS = Object.keys(TOWERS) as TowerKind[];
