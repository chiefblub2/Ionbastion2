import { defineConfig } from "vitest/config";

export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ["src/**/*.test.ts"] },
});
