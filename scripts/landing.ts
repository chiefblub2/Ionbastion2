import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { check } from "../src/telemetry/contract";
import type { Entry } from "../src/telemetry/layer";
import { launch, windowOf } from "./browser";

/** Builds the game for its live address and opens it there with the link of a campaign. The browser gets every file from this script, so nothing has to be deployed. `TRACE=<file>` keeps the first events. */
const HOME = "https://chiefblub2.github.io/Ionbastion2/";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };
const UTM = "utm_source=Facebok&utm_medium=Paid+Social&utm_campaign=Weihnachten+%C3%96sterreich";
const root = join(import.meta.dirname, "..");
const dist = mkdtempSync(join(tmpdir(), "landing-"));
execFileSync("npx", ["vite", "build", "--outDir", dist, "--emptyOutDir", "--logLevel", "error"], { cwd: root, env: { ...process.env, VITE_BASE: new URL(HOME).pathname }, stdio: "inherit" });

const browser = await launch();
/** Opens an address and gives the first events of the page and the state after them. */
async function land(query: string, graphics = true) {
  const context = await windowOf(browser, { viewport: { width: 960, height: 600 }, serviceWorkers: "block" });
  const strange: string[] = [];
  await context.route("**/*", (route) => {
    const url = route.request().url().split(/[?#]/)[0];
    if (!url.startsWith(HOME)) {
      strange.push(url);
      return route.abort();
    }
    const file = url.slice(HOME.length) || "index.html";
    return route.fulfill({ body: readFileSync(join(dist, file)), contentType: TYPES[extname(file)] ?? "application/octet-stream" });
  });
  const page = await context.newPage();
  if (!graphics) await page.addInitScript(() => void (HTMLCanvasElement.prototype.getContext = () => null));
  await page.goto(HOME + query);
  await page.waitForFunction((last) => window.adobeDataLayer?.getState && window.adobeDataLayer.some((e) => (e as Entry).event === last), graphics ? "app.ready" : "app.error");
  const [entries, state] = await page.evaluate(() => [[...window.adobeDataLayer!] as Entry[], window.adobeDataLayer!.getState!("page")] as const);
  await context.close();
  assert.deepEqual(strange, [], "the page asked another host");
  assert.deepEqual(entries.flatMap((e) => check(e)), []);
  assert.equal(entries[0].event, "session.start");
  assert.equal(entries.filter((e) => e.event === "session.start").length, 1);
  return { entries, state };
}

const { entries, state } = await land(`?${UTM}&quality=low&gclid=discard#fragment`);
assert.deepEqual(entries[0].eventInfo.campaign, { source: "Facebok", medium: "Paid Social", name: "Weihnachten Österreich", utmQuery: UTM });
const page = { hostname: "chiefblub2.github.io", pathname: "/Ionbastion2/", title: "Ion Bastion 2: Xeno", queryString: `${UTM}&quality=low`, fullUrl: `${HOME}?${UTM}&quality=low` };
assert.deepEqual(entries[0].page, page);
assert.deepEqual(state, page);
console.log("ok the link of a campaign");

const plain = await land("?quality=low");
assert.equal(plain.entries[0].eventInfo.campaign, undefined);
assert.deepEqual(plain.state, { ...page, queryString: "quality=low", fullUrl: `${HOME}?quality=low` });
console.log("ok a visit without one");

const blind = await land("?quality=low", false);
assert.deepEqual(blind.entries.map((e) => e.event), ["session.start", "app.error"]);
assert.equal(blind.entries[1].eventInfo.errorCode, "WEBGL_UNAVAILABLE");
console.log("ok a visit without graphics");

if (process.env.TRACE)
  writeFileSync(
    process.env.TRACE,
    JSON.stringify({ firstEntry: entries[0], pageState: state, withoutGraphics: blind.entries }, (key, v) => (["time", "width", "height", "pixelRatio", "ms"].includes(key) ? undefined : v), 1)
  );
await browser.close();
rmSync(dist, { recursive: true });
