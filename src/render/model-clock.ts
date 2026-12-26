import { afterAll } from "vitest";

/** For tests only: takes the time models need apart from the time it takes to check them, and says both once the file is done. */
export function modelClock(name: string) {
  const models: [ms: number, what: string][] = [];
  const began = performance.now();
  afterAll(() => {
    const spent = models.reduce((sum, [ms]) => sum + ms, 0);
    const slow = [...models].sort((a, b) => b[0] - a[0]).slice(0, 3).map(([ms, what]) => `${what} ${Math.round(ms)} ms`);
    console.log(`${name}: ${models.length} models in ${(spent / 1000).toFixed(1)} s, checks ${((performance.now() - began - spent) / 1000).toFixed(1)} s, slowest ${slow.join(", ")}`);
  });
  return <T>(what: string, make: () => T): T => {
    const start = performance.now();
    try {
      return make();
    } finally {
      models.push([performance.now() - start, what]);
    }
  };
}
