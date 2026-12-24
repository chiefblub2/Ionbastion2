import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { launch } from "./browser";

/**
 * Renders a battle through the real mixer at the usual device rates and checks its loudness, then listens to the output
 * of the running game, with mouse and with touch. Needs `npm run dev`, or `GAME=<url>` for the game part of a built page.
 */
type Measured = { groups: boolean; peak: number; left: number; right: number };
const HOST = "http://localhost:4180";
const browser = await launch();
const errors: string[] = [];
const watch = (page: Page) => page.on("pageerror", (e) => errors.push(e.message));

async function battle() {
  const page = await browser.newPage();
  watch(page);
  await page.goto(`${HOST}/sounds.html`);
  await page.waitForFunction("window.__sounds");
  const run = (towers: number, rate: number) =>
    page.evaluate(([n, r]) => (window as never as { __sounds: { measure: (n: number, r: number) => Promise<Measured> } }).__sounds.measure(n, r), [towers, rate]);
  const few = await run(4, 48000);
  const all: Measured[] = [];
  for (const rate of [44100, 48000, 96000]) {
    const many = await run(40, rate);
    console.log(rate, "Hz, 40 towers", many);
    assert.ok(many.groups, "every sound is on the board");
    assert.ok(many.peak < 1, "clipped");
    assert.ok(many.left - few.left < 12, "a crowd is much louder than a few towers");
    assert.ok(Math.abs(many.left - many.right) < 6, "leans to one side");
    all.push(many);
  }
  assert.ok(Math.max(...all.map((m) => m.left)) - Math.min(...all.map((m) => m.left)) < 1.5, "loudness depends on the device");
}

/** Plays the game and measures what reaches the speakers of a 48 kHz device. */
async function game(touch: boolean) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, hasTouch: touch });
  const page = await context.newPage();
  watch(page);
  await page.addInitScript(() => {
    const w = window as never as { __ear?: AnalyserNode; __context: AudioContext; AudioContext: typeof AudioContext };
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor() {
        super({ sampleRate: 48000 });
        w.__context = this;
      }
    };
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode, ...rest: never[]) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode, ...rest: never[]) {
      if (to instanceof AudioDestinationNode) connect.call(this, (w.__ear = new AnalyserNode(this.context, { fftSize: 32768 })));
      return connect.call(this, to, ...rest);
    } as never;
  });
  await page.goto(`${process.env.GAME ?? `${HOST}/`}?quality=low`);
  await page.waitForFunction("window.__xeno");
  const press = (q: string) => (touch ? page.tap(q) : page.click(q));
  /** Loudest sample of the next moment. */
  const heard = async () => {
    await page.waitForTimeout(600);
    return page.evaluate(() => {
      const { __ear } = window as never as { __ear?: AnalyserNode };
      if (!__ear) return 0;
      const data = new Float32Array(__ear.fftSize);
      __ear.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    });
  };
  await press('[data-a="new"]');
  await press('[data-a="start"]');
  await page.evaluate(() => void ((window as never as { __xeno: { view: { stage: { render: () => void } } } }).__xeno.view.stage.render = () => {}));
  await page.waitForTimeout(6000);
  await press('[data-a="wave"]');
  const wave = await heard();
  // What a phone call or the lock screen does.
  await page.evaluate(() => (window as never as { __context: AudioContext }).__context.suspend());
  await press('[data-tool="railgun"]');
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => (window as never as { __context: AudioContext }).__context.state);
  console.log(touch ? "touch" : "mouse", { wave, state });
  assert.ok(wave > 0.03, "the wave horn is silent");
  assert.equal(state, "running", "sound does not come back after an interruption");
}

const done = await Promise.allSettled([...(process.env.GAME ? [] : [battle()]), game(false), game(true)]);
await browser.close();
for (const d of done) if (d.status === "rejected") throw d.reason;
assert.deepEqual(errors, []);
