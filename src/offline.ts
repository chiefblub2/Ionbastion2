/** How the start of this page went: a picture was drawn, the game broke before that, or the browser has no graphics, which says nothing about this build. */
export type Boot = "ok" | "failed" | "blocked";

/** The built game also works without a network. The page tells the worker how it has started, so that a build that does not start makes way for the one before (`public/sw.js`). */
export function keepOffline(boot: Boot) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // Workers of older builds expect nothing but a list of files.
  const files = performance.getEntriesByType("resource").map((e) => e.name);
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then(() => navigator.serviceWorker.ready)
    .then(({ active }) => active?.postMessage(Object.assign(files, { boot })))
    .catch(() => {});
}
