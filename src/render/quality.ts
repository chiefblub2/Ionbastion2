export type QualityLevel = "low" | "medium" | "high";

export interface Quality {
  level: QualityLevel;
  /** Upper bound of the device pixel ratio. */
  pixelRatio: number;
  shadowMap: number;
  ambientOcclusion: boolean;
  bloom: boolean;
  /** Share of the ground plants. */
  flora: number;
  /** Lights that flare up with shots and blasts. */
  flashLights: number;
  /** Pixels of a painted surface, pixels per cell of the painted ground, and strength of the mist. */
  skins: number;
  ground: number;
  mist: number;
}

export const QUALITY: Record<QualityLevel, Quality> = {
  low: { level: "low", pixelRatio: 1, shadowMap: 1024, ambientOcclusion: false, bloom: false, flora: 0.3, flashLights: 0, skins: 512, ground: 56, mist: 0.6 },
  medium: { level: "medium", pixelRatio: 1.25, shadowMap: 2048, ambientOcclusion: false, bloom: true, flora: 0.65, flashLights: 2, skins: 512, ground: 72, mist: 1 },
  high: { level: "high", pixelRatio: 2, shadowMap: 4096, ambientOcclusion: true, bloom: true, flora: 1, flashLights: 4, skins: 1024, ground: 96, mist: 1 },
};

const KEY = "xeno:quality";

/** Storage may be missing or refuse (private windows, embedded pages); the game then just starts with the default. */
function stored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function loadQuality(): QualityLevel {
  const asked = new URLSearchParams(location.search).get("quality") ?? stored();
  if (asked === "low" || asked === "medium" || asked === "high") return asked;
  // Phones and tablets have a battery and no fan.
  return matchMedia("(pointer: coarse)").matches ? "medium" : "high";
}

export function saveQuality(level: QualityLevel) {
  try {
    localStorage.setItem(KEY, level);
  } catch {
    // Not remembered, still applied.
  }
}
