import { type Plugin, defineConfig } from "vitest/config";

/** Writes the names of all built files into the page, so `sw.js` can fetch a new version as a whole. Browsers that run this take the `woff2` fonts. */
const files = (): Plugin => ({
  name: "files",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (_, { bundle }) =>
      [{ tag: "script", attrs: { type: "application/json", id: "files" }, children: JSON.stringify(Object.keys(bundle ?? {}).filter((f) => !/\.(html|woff)$/.test(f)).sort()), injectTo: "body" }],
  },
});

/** Tests that build many models. */
const GEOMETRY = ["src/render/cell.test.ts", "src/render/fittings.test.ts"];

export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  plugins: [files()],
  build: {
    chunkSizeWarningLimit: 1200,
    // The engine changes far less often than the game: in a file of its own, a new version of the game leaves it in the browser's cache.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "engine", test: /node_modules[\\/](three|postprocessing)[\\/]/ }] } } },
  },
  test: {
    projects: [
      { extends: true, test: { name: "game", include: ["src/**/*.test.ts"], exclude: GEOMETRY, sequence: { groupOrder: 0 } } },
      // They fill a processor each: more of them at once than there are processors would only make every one slower.
      { extends: true, test: { name: "geometry", include: GEOMETRY, maxWorkers: 2, sequence: { groupOrder: 1 } } },
    ],
  },
});
