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
    // iPhones: silent mode mutes the game, and the player's own music goes on.
    const { audioSession } = navigator as { audioSession?: { type: string } };
    if (audioSession) audioSession.type = "ambient";
    // Browsers only allow sound after a gesture; on touch screens Safari counts the lifted finger, not the touch.
    const start = () => this.volume !== "off" && this.open();
    for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(type, start, { capture: true, passive: true });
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

  /** Starts the sound, or wakes it after a pause, a phone call or the lock screen. */
  private open() {
    // Not only "suspended": Safari also knows "interrupted". A refusal is fine, the next gesture asks again.
    if (this.context) return void (this.context.state !== "running" && this.context.resume().catch(() => {}));
    const context = new AudioContext();
    let mixer: Mixer;
    try {
      mixer = new Mixer(context);
    } catch (e) {
      // The next gesture tries again.
      console.error("Sound could not start", e);
      return void context.close();
    }
    this.context = context;
    this.mixer = mixer;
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
