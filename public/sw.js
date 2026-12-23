// Lets the game start without a network. The page itself always comes from the network when there is one, so updates arrive at once;
// everything else has its content in its name and is taken from the store.
const STORE = "xeno";
const PAGE = self.registration.scope;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(quietly(page()));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

/** Storage may be full or forbidden; the game then comes from the network as if this worker were not there. */
const quietly = (work) => work.catch(() => undefined);
// `ignoreVary`: the page asks for its scripts with other headers than this worker does.
const kept = (request) => quietly(caches.open(STORE).then((store) => store.match(request, { ignoreVary: true })));
const keep = (request, answer) => quietly(caches.open(STORE).then((store) => store.put(request, answer)));

async function page() {
  try {
    const fresh = await fetch(PAGE, { cache: "no-cache" });
    if (!fresh.ok) throw new Error(String(fresh.status));
    const [text, old] = [await fresh.clone().text(), await (await kept(PAGE))?.text()];
    // A new version: its files have other names, the old ones are of no use any more.
    if (old !== text) await quietly(caches.delete(STORE));
    await keep(PAGE, fresh.clone());
    return fresh;
  } catch (error) {
    const old = await kept(PAGE);
    if (old) return old;
    throw error;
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
  e.respondWith(e.request.mode === "navigate" ? page() : file(e.request));
});

// What the page had loaded before this worker was there.
self.addEventListener("message", (e) => e.waitUntil(Promise.allSettled(e.data.filter(ours).map((url) => file(new Request(url))))));
