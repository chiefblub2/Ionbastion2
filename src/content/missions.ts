import type { AlienKind, Mission, SpawnGroup } from "../sim/types";
import { LANDFALL } from "./maps";

const g = (alien: AlienKind, count: number, interval: number, delay = 0): SpawnGroup => ({ alien, count, interval, delay });

export const MISSION_LANDFALL: Mission = {
  id: "landfall",
  name: "Landfall",
  map: LANDFALL,
  ore: 230,
  core: 20,
  hpGrowth: 0.2,
  waves: [
    [g("skitter", 8, 1.1)],
    [g("skitter", 14, 0.8)],
    [g("skitter", 10, 0.8), g("gnawer", 2, 3, 4)],
    [g("skitter", 22, 0.5), g("gnawer", 2, 4, 6)],
    [g("gnawer", 6, 2.2), g("skitter", 12, 0.6, 5)],
    [g("skitter", 34, 0.35), g("gnawer", 4, 2.5, 4)],
    [g("gnawer", 10, 1.6), g("skitter", 20, 0.5, 6)],
    [g("skitter", 45, 0.28), g("gnawer", 12, 1.5, 3)],
  ],
};
