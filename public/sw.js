// Lets the game start without a network. The page itself comes from the network when there is one, so updates arrive at once;
// everything else has its content in its name and is taken from the store. A new page only takes the place of the old one when
// all its files are here too: a connection that breaks in between leaves the old version, which still works.
const STORE = "xeno";
/** Milliseconds a new version has to arrive. After that the old one starts, and the new one is used at the next start. */
const PATIENCE = 3000;
const PAGE = self.registration.scope;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(quietly(page(e)));
});
// Earlier workers left a mark of their own.
self.addEventListener("activate", (e) => e.waitUntil(Promise.all([self.clients.claim(), quietly(caches.delete("xeno-late"))])));

/** Storage may be full or forbidden; the game then comes from the network as if this worker were not there. */
const quietly = (work) => work.catch(() => undefined);
// `ignoreVary`: the page asks for its scripts with other headers than this worker does.
const kept = (request) => quietly(caches.open(STORE).then((store) => store.match(request, { ignoreVary: true })));
const keep = (request, answer) => quietly(caches.open(STORE).then((store) => store.put(request, answer)));
/** The files a page needs; the build writes them into it (`vite.config.ts`). */
const filesOf = (text) => JSON.parse(/<script type="application\/json" id="files">(.*?)<\/script>/.exec(text)?.[1] ?? "[]").map((name) => new URL(name, PAGE).href);

async function page(event) {
  const old = await kept(PAGE);
  const before = await old?.clone().text();
  let late = false;
  const load = (async () => {
    const fresh = await fetch(PAGE, { cache: "no-cache" });
    if (!fresh.ok) throw new Error(String(fresh.status));
    const text = await fresh.clone().text();
    const ready = adopt(text, fresh.clone(), () => late);
    // The first visit has nothing to fall back on, and the same version is here already.
    if (!old || text === before) event.waitUntil(quietly(ready));
    else await ready;
    return fresh;
  })();
  if (!old) return load;
  event.waitUntil(quietly(load));
  const tired = new Promise((done) => setTimeout(() => done(undefined), PATIENCE));
  const first = await Promise.race([quietly(load), tired]);
  late = !first;
  return first ?? old;
}

/** Fetches what a page needs, then stores the page itself. `late`: the old version runs already and may still ask for its files. */
async function adopt(text, answer, late) {
  const files = filesOf(text);
  try {
    const store = await caches.open(STORE);
    await Promise.all(files.map(async (url) => {
      if (await store.match(url, { ignoreVary: true })) return;
      const fresh = await fetch(url);
      if (!fresh.ok) throw new Error(`${fresh.status} ${url}`);
      await store.put(url, fresh);
    }));
    await store.put(PAGE, answer);
    if (late()) return;
    for (const { url } of await store.keys()) if (url.startsWith(`${PAGE}assets/`) && !files.includes(url)) await store.delete(url);
  } catch (error) {
    // No room for two versions: the new one comes from the network now and is stored at the next start.
    if (error?.name !== "QuotaExceededError" || late()) throw error;
    await caches.delete(STORE);
  }
}

async function file(request) {
  const own = await kept(request);
  if (own) return own;
  const fresh = await fetch(request);
  if (fresh.ok) await keep(request, fresh.clone());
  return fresh;
}

const ours = (url) => url.startsWith(PAGE) && !url.endsWith("/sw.js");
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !ours(e.request.url)) return;
  const opened = e.request.mode === "navigate";
  // Another file opened by itself, such as the licenses.
  if (opened && /\.\w+$/.test(new URL(e.request.url).pathname)) return;
  e.respondWith(opened ? page(e) : file(e.request));
});

// What the page had loaded before this worker was there.
self.addEventListener("message", (e) => e.waitUntil(Promise.allSettled(e.data.filter(ours).map((url) => file(new Request(url))))));
