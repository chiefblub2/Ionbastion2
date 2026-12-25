/** The built game also works without a network. The page tells the worker what it has already loaded. */
export function keepOffline() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then(() => navigator.serviceWorker.ready)
    .then(({ active }) => active?.postMessage(performance.getEntriesByType("resource").map((e) => e.name)))
    .catch(() => {});
}
