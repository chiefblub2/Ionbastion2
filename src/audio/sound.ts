import { readFlag, writeFlag } from "../run/storage";
import type { Game } from "../sim/game";
import type { GameEvent, Point } from "../sim/types";
import { cuesOf } from "./cues";
import { JOBS, Mixer, renderJob } from "./mixer";
import type { Wave } from "./synth";

export type Volume = "off" | "low" | "on";
const VOLUME: Record<Volume, number> = { off: 0, low: 0.32, on: 0.85 };
const NEXT: Record<Volume, Volume> = { on: "low", low: "off", off: "on" };

/** Sound of the game in the browser. Reads events, never changes the game. */
export class Sound {
  volume: Volume;
  private context?: AudioContext;
  private mixer?: Mixer;
  private paused = false;

  constructor() {
    const stored = readFlag("sound");
    this.volume = stored === "off" || stored === "low" ? stored : "on";
    // Browsers only allow sound after the first gesture.
    const start = () => this.volume !== "off" && this.open();
    addEventListener("pointerdown", start);
    addEventListener("keydown", start);
    document.addEventListener("visibilitychange", () => void (document.hidden ? this.context?.suspend() : this.volume !== "off" && this.context?.resume()));
  }

  /** On, low, off. */
  toggle() {
    this.volume = NEXT[this.volume];
    writeFlag("sound", this.volume);
    if (this.volume === "off") return void this.context?.suspend();
    this.open();
    this.mixer?.setVolume(VOLUME[this.volume]);
  }

  private open() {
    if (this.context) return void (this.context.state === "suspended" && this.context.resume());
    this.context = new AudioContext();
    const mixer = (this.mixer = new Mixer(this.context));
    mixer.setVolume(VOLUME[this.volume]);
    compute((i, wave) => mixer.add(JOBS[i].id, wave));
  }

  /** Plays the frame's events; `pan` maps a cell to its place on the screen, -1 to 1. */
  play(events: GameEvent[], game: Game, paused: boolean, pan: (at: Point) => number) {
    if (!this.mixer || this.volume === "off" || this.context!.state !== "running") return;
    if (paused !== this.paused) this.mixer.setPaused((this.paused = paused));
    if (events.length) this.mixer.play(events.flatMap((e) => cuesOf(e, game)), pan);
  }
}

/** Computes every sound in a worker, or in small steps on the page where workers are not allowed. */
export function compute(done: (job: number, wave: Wave) => void) {
  let got = 0;
  const here = () => {
    if (got >= JOBS.length) return;
    done(got, renderJob(JOBS[got]));
    got++;
    setTimeout(here, 30);
  };
  try {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: [i, wave] }: MessageEvent<[number, Wave]>) => {
      got = i + 1;
      done(i, wave);
    };
    worker.onerror = () => {
      worker.terminate();
      here();
    };
  } catch {
    here();
  }
}
