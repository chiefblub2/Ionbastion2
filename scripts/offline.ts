import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import type { Page } from "playwright-core";
import { newRun } from "../src/run/run";
import { launch } from "./browser";

/**
 * Plays through visits to the built game (`npm run build` before) with `sw.js`: without a network, with new versions that arrive whole, late, broken off or broken,
 * with a full storage, and in two tabs. Works for any base path the build was made for. `TRACE=<file>` writes down what the worker knew after every step.
 */
const DIST = join(import.meta.dirname, "../dist");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };
const page1 = readFileSync(join(DIST, "index.html"), "utf8");
const [, base, main] = /src="([^"]*\/)assets\/(index-[\w-]+)\.js"/.exec(page1)!;
/** What the network does now: the version of the page, whether its files arrive and how slowly, whether the game in it starts, whether there is any network; and what the browser has no room for. */
const net = { version: 1, files: true, delay: 0, broken: false, on: true, full: "" as "" | "files" | "notes" };
const nameOf = (version: number) => (version === 1 ? main : `${main}v${version}`);
const asked: string[] = [];
/** Runs before the worker and lets the storage be full when the server says so: for the script of a new build, or for the note that it takes over. */
const FULL = `{
  const put = Cache.prototype.put;
  Cache.prototype.put = async function (request, answer) {
    const full = await fetch("/full").then((r) => r.text(), () => "");
    const url = typeof request === "string" ? request : request.url;
    if ((full === "files" && /index-[^/]*v\\d+\\.js$/.test(url)) || (full === "notes" && (await answer.clone().text()).includes('"booted":false'))) throw new DOMException("full", "QuotaExceededError");
    return put.call(this, request, answer);
  };
}
`;

const server = createServer(async (request, response) => {
  const whole = decodeURIComponent(request.url!.split("?")[0]);
  if (!net.on) return void request.socket.destroy();
  if (whole === "/full") return void response.end(net.full);
  if (!whole.startsWith(base)) return void response.writeHead(404).end();
  const path = whole.slice(base.length) || "index.html";
  asked.push(path);
  const isFile = path.startsWith("assets/");
  if (isFile && !net.files) return void request.socket.destroy();
  if (isFile && net.delay) await new Promise((done) => setTimeout(done, net.delay));
  const file = join(DIST, path.replace(/v\d+\.js$/, ".js"));
  if (!existsSync(file)) return void response.writeHead(404).end();
  const body =
    path === "index.html" ? page1.replaceAll(main, nameOf(net.version))
    : path === "sw.js" ? FULL + readFileSync(file, "utf8")
    : net.broken && path.includes(main) ? "throw new Error('broken build')"
    : readFileSync(file);
  response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "content-encoding": "gzip", "cache-control": "no-cache" }).end(gzipSync(body));
}).listen(0);
await new Promise((done) => server.once("listening", done));
const address = server.address();
assert.ok(address && typeof address === "object");
const url = `http://localhost:${address.port}${base}?quality=low`;

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 800, height: 450 } });
const versionOf = (page: Page) => page.evaluate(() => Number(/v(\d+)\.js$/.exec(document.querySelector<HTMLScriptElement>("script[src]")!.src)?.[1] ?? 1));
/**
 * Opens the game anew and says which version runs. `whole`: until it has drawn its picture. `blocked`: without graphics it only says so, which is quicker and still shows that its files are there.
 * `dead`: the script of the page fails. `beside`: the other tabs stay open.
 */
async function visit(how: "whole" | "blocked" | "dead" = "whole", beside = false) {
  if (!beside) for (const old of context.pages()) await old.close();
  const page = await context.newPage();
  if (how === "blocked") await page.addInitScript(() => void (HTMLCanvasElement.prototype.getContext = () => null));
  // Pictures take long without a graphics card, and what is in them does not matter here.
  else await page.addInitScript(() => {
    let xeno: { view: { stage: object } };
    Object.defineProperty(window, "__xeno", { get: () => xeno, set: (v) => (Object.getPrototypeOf((xeno = v).view.stage).render = () => {}) });
  });
  const broke = how === "dead" && page.waitForEvent("pageerror", { timeout: 30000 });
  await page.goto(url, { waitUntil: "commit" });
  if (broke) assert.match((await broke).message, /broken build/);
  else await page.locator(how === "whole" ? '[data-a="new"]' : "#app h1").waitFor({ timeout: 30000 });
  return { page, version: await versionOf(page) };
}
type Notes = { active?: string; previous?: string; booted?: boolean; tried?: boolean; bad?: object; clients: Record<string, unknown>; builds: Record<string, number> };
/** What the worker has noted, with the versions of the builds in the place of their names. */
const notesOf = (page: Page) =>
  page.evaluate(async (main) => {
    // Not through `open`, which would make a store anew that the worker is removing.
    const from = (cacheName: string, url: string) => caches.match(url, { cacheName, ignoreVary: true });
    const home = document.baseURI.split("?")[0];
    const notes = await (await from("xeno-notes", home))?.json();
    const versions: Record<string, number> = {};
    for (const name of await caches.keys()) {
      if (!name.startsWith("xeno-build-")) continue;
      const text = await (await from(name, home))?.text();
      const found = text && /index-[\w-]+\.js/.exec(text)![0].slice(main.length).match(/^v(\d+)/);
      versions[name] = text ? Number(found?.[1] ?? 1) : 0;
      if (text) for (const file of JSON.parse(/id="files">(.*?)<\/script>/.exec(text)![1])) if (!(await from(name, new URL(file, document.baseURI).href))) versions[name] = -1;
    }
    return { ...notes, builds: versions } as Notes;
  }, main);
/** Waits until the worker keeps exactly these versions, each with all its files, the first of them being on. */
async function kept(page: Page, versions: number[], booted = true) {
  let notes: Notes | undefined;
  for (const end = Date.now() + 20000; Date.now() < end; await page.waitForTimeout(150)) {
    notes = await notesOf(page).catch(() => undefined);
    const same = notes && JSON.stringify(Object.values(notes.builds).sort()) === JSON.stringify([...versions].sort());
    if (same && notes!.booted === booted && notes!.builds[notes!.active!] === versions[0]) return;
  }
  assert.fail(`expected ${versions}, found ${JSON.stringify(notes)}`);
}
const SAVE = JSON.stringify({ ...newRun(42, { races: ["colony"] }), runId: "kept" });
const save = (page: Page) => page.evaluate(() => localStorage.getItem("xeno:run"));

const trace: object[] = [];
let since = Date.now();
const step = async (name: string) => {
  console.log("ok", name, `${((Date.now() - since) / 1000).toFixed(1)} s`);
  if (process.env.TRACE) {
    const { active, previous, booted, tried, bad, builds } = await notesOf(context.pages().at(-1)!);
    trace.push({ step: name, active: builds[active!], previous: previous && builds[previous], booted, tried, leftAlone: !!bad, kept: Object.values(builds) });
  }
  since = Date.now();
};
// The server would keep a failed check from ending.
process.on("unhandledRejection", fail);
process.on("uncaughtException", fail);
function fail(error: unknown) {
  console.error(error);
  process.exit(1);
}

const one = await visit();
assert.equal(one.version, 1);
await kept(one.page, [1]);
await one.page.evaluate((text) => localStorage.setItem("xeno:run", text), SAVE);
net.on = false;
assert.equal((await visit()).version, 1);
await step("starts without a network");

Object.assign(net, { on: true, version: 2, files: false });
const cut = await visit("blocked");
assert.equal(cut.version, 1);
await kept(cut.page, [1]);
net.on = false;
assert.equal((await visit("blocked")).version, 1);
await step("a new version that breaks off leaves the old one and nothing of itself");

Object.assign(net, { on: true, files: true });
const two = await visit("blocked");
assert.equal(two.version, 2);
// Without graphics nobody knows whether it works, so the old one stays.
await kept(two.page, [2, 1], false);
const twoAgain = await visit();
assert.equal(twoAgain.version, 2);
await kept(twoAgain.page, [2]);
net.on = false;
assert.equal((await visit()).version, 2);
await step("a new version starts at once, also offline then, and the old one goes after its first picture");

Object.assign(net, { on: true, version: 3, delay: 5000 });
const slow = await visit("blocked");
assert.equal(slow.version, 2);
await kept(slow.page, [3, 2], false);
net.delay = 0;
const three = await visit();
assert.equal(three.version, 3);
await kept(three.page, [3]);
asked.length = 0;
assert.equal((await visit("blocked")).version, 3);
assert.deepEqual(asked.filter((a) => a.startsWith("assets/")), []);
await step("a slow new version waits for the next start");

let version = 3;
for (const full of ["files", "notes"] as const) {
  Object.assign(net, { on: true, version: ++version, full });
  const online = await visit("blocked");
  assert.equal(online.version, version, "with a network the new version comes from there");
  await kept(online.page, [3]);
  net.on = false;
  const cold = await visit();
  assert.equal(cold.version, 3);
  assert.equal(await save(cold.page), SAVE);
  await cold.page.locator('[data-a="resume"]').waitFor();
  net.full = "";
  await step(`no room for the ${full === "files" ? "files of a new version" : "change to a new version"}: the old one still starts offline, with its save`);
}

Object.assign(net, { on: true, version: 6, broken: true });
assert.equal((await visit("dead")).version, 6);
const back = await visit();
assert.equal(back.version, 3);
assert.equal(await save(back.page), SAVE);
await kept(back.page, [3]);
net.on = false;
assert.equal((await visit()).version, 3);
await step("a version that does not start makes way for the last one that did");

Object.assign(net, { on: true, version: 7, broken: false });
const left = await visit();
await kept(left.page, [7]);
net.version = 8;
const right = await visit("whole", true);
assert.deepEqual([await versionOf(left.page), right.version], [7, 8]);
await kept(right.page, [8, 7]);
net.on = false;
for (const [{ page }, v] of [[left, 7], [right, 8]] as const)
  assert.equal(await page.evaluate((file) => fetch(file).then((r) => r.status), `${base}assets/${nameOf(v)}.js`), 200);
await left.page.close();
await right.page.close();
const last = await visit();
assert.equal(last.version, 8);
await kept(last.page, [8]);
await step("two tabs run two versions, each with its own files");

if (process.env.TRACE) writeFileSync(process.env.TRACE, JSON.stringify(trace, null, 1));
await browser.close();
server.close();
server.closeAllConnections();
