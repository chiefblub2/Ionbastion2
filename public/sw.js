// Lets the game start without a network. Every build is kept as a whole in a store of its own (a generation). The page itself comes from the network when
// there is one, so updates arrive at once; but a new build only takes over when all its files are here and sound. The one before stays until the new one
// has drawn its first picture (`src/offline.ts`), and comes back when that never happens. `scripts/offline.ts` plays all of this through.
const PAGE = self.registration.scope;
const ASSETS = `${PAGE}assets/`;
const GENERATION = "xeno-build-";
/** The one store of earlier workers; the build in it counts as a generation too. */
const FIRST = "xeno";
const NOTES = "xeno-notes";
/** Milliseconds a new version has to arrive. After that the old one starts, and the new one is used at the next start. */
const PATIENCE = 3000;
/** Milliseconds a build that did not start is left alone. It may only have been closed too early. */
const PAUSE = 3600_000;
/** Milliseconds a page has to appear among the open ones after it was asked for. */
const OPENING = 60_000;

/** Storage may be full or forbidden; the game then comes from the network as if this worker were not there. */
const quietly = (work) => work.catch(() => undefined);
// `ignoreVary`: the page asks for its scripts with other headers than this worker does.
// Never through `open`, which would make a store anew that is being removed.
const from = (name, request) => caches.match(request, { cacheName: name, ignoreVary: true });
const isBuild = (name) => name === FIRST || name.startsWith(GENERATION);
const builds = async () => (await caches.keys()).filter(isBuild);
async function anywhere(request) {
  for (const name of await builds()) {
    const own = await from(name, request);
    if (own) return own;
  }
}

/**
 * What is known about the builds:
 * `active` starts next, `booted`: it has drawn a picture, `tried`: it was opened before that; `previous` is the last one that worked;
 * `bad`: did not start, `until` then it is not tried again; `clients`: which page runs which build, `seen` once it was open.
 */
async function readNotes() {
  const notes = (await quietly(from(NOTES, PAGE).then((r) => r?.json()))) ?? { clients: {} };
  const here = await builds();
  if (!here.includes(notes.previous)) notes.previous = undefined;
  if (!here.includes(notes.active)) Object.assign(notes, { active: notes.previous, previous: undefined, booted: !!notes.previous, tried: false });
  if (!notes.active && here.includes(FIRST) && (await from(FIRST, PAGE))) Object.assign(notes, { active: FIRST, booted: true });
  return notes;
}
let turn = Promise.resolve();
/** Changes the notes, one change after the other. When they cannot be written everything stays as it was. */
function change(edit) {
  const mine = turn.then(async () => {
    const notes = await readNotes();
    await edit(notes);
    await (await caches.open(NOTES)).put(PAGE, new Response(JSON.stringify(notes)));
    return notes;
  });
  turn = quietly(mine);
  return mine;
}

/** The files a page needs; the build writes them into it (`vite.config.ts`). */
const filesOf = (text) => JSON.parse(/<script type="application\/json" id="files">(.*?)<\/script>/.exec(text)?.[1] ?? "[]").map((name) => new URL(name, PAGE).href);
const scriptsOf = (text) => [...text.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)].map((m) => new URL(m[1], PAGE).href);
/** Version of the saves a build reads and writes; builds from before there was a mark have the second. */
const savesOf = (text) => /<meta name="saves" content="(\d+)"/.exec(text ?? "")?.[1] ?? "2";
async function nameOf(text) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return GENERATION + Array.from(hash.slice(0, 8), (n) => n.toString(16).padStart(2, "0")).join("");
}
/** A server may answer with a page of its own where a file is missing. */
const isSound = (url, answer) => answer?.status === 200 && (url === PAGE || !answer.headers.get("content-type")?.includes("text/html"));

/** Goes back to the last build that worked, when that one can read the saves. */
async function goBack(notes) {
  const { active, previous } = notes;
  if (!previous) return;
  const [now, then] = await Promise.all([active, previous].map(async (name) => savesOf(await (await from(name, PAGE))?.text())));
  if (now !== then) return;
  // Its page is open by now, or closed for good.
  for (const client of Object.values(notes.clients)) if (client.name === active) client.seen = true;
  Object.assign(notes, { active: previous, previous: undefined, booted: true, tried: false, bad: { name: active, until: Date.now() + PAUSE } });
}

/** Removes the builds nobody needs any more. A page that nobody knows may need any of them. */
const tidy = () =>
  change(async (notes) => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter((c) => !isFile(c.url)).map((c) => c.id);
    for (const [id, client] of Object.entries(notes.clients)) {
      if (open.includes(id)) client.seen = true;
      else if (client.seen || Date.now() - client.at > OPENING) delete notes.clients[id];
    }
    if (open.some((id) => !notes.clients[id])) return;
    const used = new Set(Object.values(notes.clients).map((c) => c.name));
    if (notes.booted && !used.has(notes.previous)) notes.previous = undefined;
    for (const name of [notes.active, notes.previous, ...adopting.keys()]) used.add(name);
    for (const name of await builds()) if (!used.has(name)) await caches.delete(name);
  });

const adopting = new Map();
/** Fetches a new build and lets it take over. Two pages may ask for the same one at once. */
function adopt(name, text, answer) {
  if (!adopting.has(name)) adopting.set(name, stage(name, text, answer).finally(() => adopting.delete(name)));
  return adopting.get(name);
}
async function stage(name, text, answer) {
  const files = filesOf(text);
  if (!files.length || !files.every((url) => url.startsWith(PAGE)) || !scriptsOf(text).every((url) => files.includes(url))) throw new Error("the page was built for another address");
  await quietly(tidy());
  const { active, previous, bad, clients } = await readNotes();
  // A build may come back that is still here, because a page runs on it or the network has gone back to it.
  const known = [active, previous, bad?.name, ...Object.values(clients).map((c) => c.name)].includes(name);
  if (!known) await caches.delete(name);
  try {
    const store = await caches.open(name);
    const loaded = await Promise.allSettled(files.map(async (url) => {
      if (await store.match(url, { ignoreVary: true })) return;
      const file = (await anywhere(url)) ?? (await fetch(url));
      if (!isSound(url, file)) throw new Error(`${file.status} ${url}`);
      await store.put(url, file);
    }));
    const failed = loaded.find((l) => l.status === "rejected");
    if (failed) throw failed.reason;
    await store.put(PAGE, answer);
    for (const url of [PAGE, ...files]) if (!isSound(url, await store.match(url, { ignoreVary: true }))) throw new Error(`${url} is not here`);
    await change((notes) => {
      if (notes.active === name) return;
      // What has never started is nothing to go back to, unless there is nothing else.
      const last = notes.booted ? notes.active : (notes.previous ?? notes.active);
      Object.assign(notes, { active: name, previous: last === name ? undefined : last, booted: false, tried: false, bad: undefined });
    });
  } catch (error) {
    // Only what was begun here; the build that works is not touched.
    if (!known) await quietly(caches.delete(name));
    throw error;
  }
}

async function page(event) {
  // Opened before, and never heard of since: it did not start.
  const notes = (await quietly(change((n) => (!n.booted && n.tried ? goBack(n) : undefined)))) ?? (await readNotes());
  const { active, bad } = notes;
  const old = active && (await quietly(from(active, PAGE)));
  let served = active;
  let late = false;
  const load = (async () => {
    const fresh = await fetch(PAGE, { cache: "no-cache" });
    if (!fresh.ok) throw new Error(String(fresh.status));
    const text = await fresh.clone().text();
    const name = await nameOf(text);
    if (old && (name === active || (name === bad?.name && Date.now() < bad.until))) return old;
    const ready = adopt(name, text, fresh.clone());
    // The first visit has nothing to fall back on.
    if (!old) {
      event.waitUntil(quietly(ready));
      served = undefined;
      return fresh;
    }
    try {
      await ready;
    } catch (error) {
      // No room for two builds: the new one comes from the network as long as there is one, and the old one stays for the time without.
      if (error?.name !== "QuotaExceededError" || late) throw error;
      served = undefined;
      return fresh;
    }
    const own = await from(name, PAGE);
    if (!late) served = name;
    return own;
  })();
  if (!old) return load;
  event.waitUntil(quietly(load));
  const tired = new Promise((done) => setTimeout(() => done(undefined), PATIENCE));
  const first = await Promise.race([quietly(load), tired]);
  late = !first;
  if (served) {
    await quietly(change((n) => {
      n.clients[event.resultingClientId] = { name: served, at: Date.now() };
      if (served === n.active && !n.booted) n.tried = true;
    }));
  }
  return first ?? old;
}

/** A page has started, or not. `files`: what it has loaded, and with it which build it is. */
async function started(id, files) {
  const script = files.find((url) => url.startsWith(ASSETS) && url.endsWith(".js"));
  await change(async (notes) => {
    // Pages from before this worker. Two builds may share a script; then the page runs the one that is on.
    for (const name of [notes.active, ...(await builds())]) if (script && !notes.clients[id] && name && !adopting.has(name) && (await from(name, script))) notes.clients[id] = { name, at: Date.now() };
    const client = notes.clients[id];
    if (!client) return;
    client.seen = true;
    const { name } = client;
    if (files.boot === "ok") {
      // It was only slow, and another page has given up on it meanwhile.
      if (name === notes.bad?.name) Object.assign(notes, { previous: notes.active, active: name, bad: undefined });
      if (name === notes.active) Object.assign(notes, { booted: true, tried: false });
    } else if (name === notes.active && !notes.booted) {
      if (files.boot === "failed") await goBack(notes);
      // Without graphics no build can show whether it works.
      if (files.boot === "blocked") notes.tried = false;
    }
  });
  await quietly(tidy());
}

async function file(request) {
  const own = await quietly(anywhere(request));
  if (own) return own;
  const fresh = await fetch(request);
  // Pictures for the home screen and the like. Files of a build only ever come here with all the others.
  if (fresh.ok && !request.url.startsWith(ASSETS)) {
    const copy = fresh.clone();
    await quietly(readNotes().then(async ({ active }) => active && (await caches.open(active)).put(request, copy)));
  }
  return fresh;
}

/** Another file opened by itself, such as the licenses. */
const isFile = (url) => /\.\w+$/.test(new URL(url).pathname) && !url.split("?")[0].endsWith("/index.html");
const ours = (url) => url.startsWith(PAGE) && !url.endsWith("/sw.js");

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(quietly((async () => {
    const fresh = await fetch(PAGE, { cache: "no-cache" });
    if (!fresh.ok) return;
    const text = await fresh.clone().text();
    const name = await nameOf(text);
    if ((await readNotes()).active !== name) await adopt(name, text, fresh);
  })()));
});
self.addEventListener("activate", (e) => e.waitUntil(Promise.all([self.clients.claim(), quietly(caches.delete("xeno-late"))])));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !ours(e.request.url)) return;
  const opened = e.request.mode === "navigate";
  if (opened && isFile(e.request.url)) return;
  e.respondWith(opened ? page(e) : file(e.request));
});
self.addEventListener("message", (e) => {
  if (!Array.isArray(e.data) || !e.source) return;
  // What the page had loaded before this worker was there.
  const extra = e.data.filter((url) => ours(url) && !url.startsWith(ASSETS)).map((url) => file(new Request(url)));
  e.waitUntil(Promise.allSettled([started(e.source.id, e.data), ...extra]));
});
