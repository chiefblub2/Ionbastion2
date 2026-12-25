import { type Plugin, defineConfig } from "vitest/config";

/** Writes the names of all built files into the page, so `sw.js` can fetch a new version as a whole. Browsers that run this take the `woff2` fonts. */
const files = (): Plugin => ({
  name: "files",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (_, { bundle }) => [{ tag: "script", attrs: { type: "application/json", id: "files" }, children: JSON.stringify(Object.keys(bundle ?? {}).filter((f) => !/\.(html|woff)$/.test(f)).sort()), injectTo: "body" }],
  },
});

export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  plugins: [files()],
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ["src/**/*.test.ts"] },
});
