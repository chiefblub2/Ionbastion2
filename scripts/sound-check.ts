import assert from "node:assert/strict";
import { launch } from "./browser";

/** Renders a battle with 4 and 40 towers through the real mixer (`npm run dev` running) and checks its loudness. */
type Measured = { computeMs: number; groups: boolean; peak: number; left: number; right: number; perSecond: number[] };
const browser = await launch();
const page = await browser.newPage();
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://localhost:4180/sounds.html");
await page.waitForFunction("window.__sounds");
const run = (towers: number) => page.evaluate((n) => (window as never as { __sounds: { measure: (n: number) => Promise<Measured> } }).__sounds.measure(n), towers);
const few = await run(4);
const many = await run(40);
console.log("4 towers", few, "\n40 towers", many);
assert.deepEqual(errors, []);
assert.ok(many.groups, "every sound is on the board");
assert.ok(many.peak < 1 && few.peak < 1, "clipped");
assert.ok(many.left - few.left < 12, "a crowd is much louder than a few towers");
assert.ok(Math.abs(many.left - many.right) < 6, "leans to one side");
await browser.close();
