// Lets the game start without a network. The page itself always comes from the network when there is one, so updates arrive at once;
// everything else has its content in its name and is taken from the store.
const STORE = "xeno";
/** Exists while a newer page is known that came too late: the next start waits longer for it. */
const LATE = "xeno-late";
/** Milliseconds the stored page waits for the one from the network. */
const PATIENCE = 3000;
const LONG_PATIENCE = 15000;
const PAGE = self.registration.scope;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(quietly(page(e)));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

/** Storage may be full or forbidden; the game then comes from the network as if this worker were not there. */
const quietly = (work) => work.catch(() => undefined);
// `ignoreVary`: the page asks for its scripts with other headers than this worker does.
const kept = (request) => quietly(caches.open(STORE).then((store) => store.match(request, { ignoreVary: true })));
const keep = (request, answer) => quietly(caches.open(STORE).then((store) => store.put(request, answer)));

async function page(event) {
  const old = await kept(PAGE);
  const before = await old?.clone().text();
  let late = false;
  const load = (async () => {
    const fresh = await fetch(PAGE, { cache: "no-cache" });
    if (!fresh.ok) throw new Error(String(fresh.status));
    const text = await fresh.clone().text();
    // The game already runs from the store: its files stay, so two versions never mix.
    if (late) return void (text !== before && (await quietly(caches.open(LATE))));
    // A new version: its files have other names, the old ones are of no use any more.
    if (text !== before) await quietly(caches.delete(STORE));
    await quietly(caches.delete(LATE));
    await keep(PAGE, fresh.clone());
    return fresh;
  })();
  if (!old) return load;
  event.waitUntil(quietly(load));
  const patience = (await quietly(caches.has(LATE))) ? LONG_PATIENCE : PATIENCE;
  const tired = new Promise((done) => setTimeout(() => done(undefined), patience));
  const first = await Promise.race([quietly(load), tired]);
  late = !first;
  return first ?? old;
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
