import { existsSync } from "node:fs";
import { type Browser, type BrowserContextOptions, type Page, chromium } from "playwright-core";
import { BUILDER_IDS } from "../src/content/builders";
import { RACES } from "../src/content/races";

const bundled = "/opt/pw-browsers/chromium";

/** Headless Chrome with software WebGL. Looks are real, frame rates are not. `CHROME_PATH` picks another browser. */
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME_PATH ?? (existsSync(bundled) ? bundled : undefined),
    channel: process.env.CHROME_PATH || existsSync(bundled) ? undefined : "chrome",
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });

/** A player who has seen all hints, so pictures show the game without them. Call it before the page opens. */
export const experienced = (page: Page) => {
  const cells = ["raised", "vent", "ice", "ruin", "nerve"].map((c) => `cells-${c}`);
  const topics = ["first", "shop", "map", "camp", "twin", "resist", "early", ...cells, ...BUILDER_IDS.map((b) => `builder-${b}`), ...Object.values(RACES).map((r) => `boss-${r.boss}`)];
  return page.addInitScript((told) => localStorage.setItem("xeno:told", told), topics.join(","));
};

/** Waits, and then for the pictures of that time: the interface follows the next picture, and on a busy machine a single one can take longer than any fixed pause. */
export async function pause(page: Page, ms: number) {
  await page.waitForTimeout(ms);
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
}

/** A window of its own. What is waited for may take long: with software WebGL and few processors a page alone can need half a minute to load. */
export async function windowOf(browser: Browser, options: BrowserContextOptions) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(120000);
  return context;
}
