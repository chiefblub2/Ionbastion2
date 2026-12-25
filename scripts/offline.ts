import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { launch } from "./browser";

/** Plays through visits to the built game (`npm run build` before) with `sw.js`: without a network, with a new version, and with one that breaks off on its way. */
const DIST = join(import.meta.dirname, "../dist");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };
const page1 = readFileSync(join(DIST, "index.html"), "utf8");
const main = /assets\/(index-[\w-]+)\.js/.exec(page1)![1];
/** What the network does now: the version of the page, whether its files arrive and how slowly, whether there is any. */
const net = { version: 1, files: true, delay: 0, on: true };
const nameOf = (version: number) => (version === 1 ? main : `${main}v${version}`);
const asked: string[] = [];

const server = createServer(async (request, response) => {
  const path = decodeURIComponent(request.url!.split("?")[0]).slice(1) || "index.html";
  asked.push(path);
  const isFile = path.startsWith("assets/");
  if (!net.on || (isFile && !net.files)) return void request.socket.destroy();
  if (isFile && net.delay) await new Promise((done) => setTimeout(done, net.delay));
  const file = join(DIST, path.replace(/v\d+\.js$/, ".js"));
  if (!existsSync(file)) return void response.writeHead(404).end();
  const body = path === "index.html" ? page1.replaceAll(main, nameOf(net.version)) : readFileSync(file);
  response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "content-encoding": "gzip", "cache-control": "no-cache" }).end(gzipSync(body));
}).listen(0);
await new Promise((done) => server.once("listening", done));
const address = server.address();
assert.ok(address && typeof address === "object");
const url = `http://localhost:${address.port}/?quality=low`;

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 800, height: 450 } });
/** Opens the game anew and says which version runs. Without `whole` it gets no graphics and only says so, which is much quicker than software WebGL and still shows that its files are there. */
async function visit(whole = false) {
  for (const old of context.pages()) await old.close();
  const page = await context.newPage();
  if (!whole) await page.addInitScript(() => void (HTMLCanvasElement.prototype.getContext = () => null));
  await page.goto(url, { waitUntil: "commit" });
  await page.locator(whole ? '[data-a="new"]' : "#app h1").waitFor({ timeout: 30000 });
  const src = await page.evaluate(() => document.querySelector<HTMLScriptElement>("script[src]")!.src);
  return { page, version: Number(/v(\d+)\.js$/.exec(src)?.[1] ?? 1) };
}
const stored = (version: number) =>
  context.pages()[0].waitForFunction(async (name) => {
    const store = await caches.open("xeno");
    const page = await (await store.match("/"))?.text();
    return page?.includes(`${name}.js`) && (await store.match(`/assets/${name}.js`, { ignoreVary: true }));
  }, nameOf(version), { polling: 200, timeout: 20000 });
let since = Date.now();
const step = (name: string) => {
  console.log("ok", name, `${((Date.now() - since) / 1000).toFixed(1)} s`);
  since = Date.now();
};
// The server would keep a failed check from ending.
process.on("unhandledRejection", fail);
process.on("uncaughtException", fail);
function fail(error: unknown) {
  console.error(error);
  process.exit(1);
}

assert.equal((await visit(true)).version, 1);
await stored(1);
net.on = false;
assert.equal((await visit(true)).version, 1);
step("starts without a network");

Object.assign(net, { on: true, version: 2, files: false });
assert.equal((await visit()).version, 1);
net.on = false;
assert.equal((await visit()).version, 1);
step("a new version that breaks off leaves the old one");

Object.assign(net, { on: true, files: true });
const { page, version } = await visit();
assert.equal(version, 2);
await stored(2);
await page.waitForFunction(async (old) => !(await (await caches.open("xeno")).keys()).some((r) => r.url.endsWith(old)), `${nameOf(1)}.js`);
net.on = false;
assert.equal((await visit()).version, 2);
step("a new version starts at once, also offline then, and the old files are gone");

Object.assign(net, { on: true, version: 3, delay: 5000 });
assert.equal((await visit()).version, 2);
await stored(3);
net.delay = 0;
assert.equal((await visit()).version, 3);
asked.length = 0;
assert.equal((await visit()).version, 3);
assert.deepEqual(asked.filter((a) => a.startsWith("assets/")), []);
step("a slow new version waits for the next start");

await browser.close();
server.close();
server.closeAllConnections();
