import { mkdirSync, rmSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { build } from "vite";
import type { Job, Result } from "./jobs";

/** Seconds a job may take (`LIMIT=<s>` changes it). The longest take a few; whoever is still busy then is stuck, gets ended and is reported. */
const LIMIT = Number(process.env.LIMIT ?? 60);

/**
 * Does the jobs of `jobs.ts` on all cores and returns their results in order, `undefined` for those that failed. `done` hears of every job that is over.
 * They run as one plain file, which is faster than file by file through `vite-node`. The workers belong to this process: they end with it, whatever they are doing.
 */
export async function crew<J extends Job>(jobs: J[], nameOf: (job: J) => string, done?: (i: number, results: (Result<J> | undefined)[]) => void): Promise<(Result<J> | undefined)[]> {
  const outDir = resolve(`node_modules/.cache/crew-${process.pid}`);
  mkdirSync(outDir, { recursive: true });
  const clean = () => rmSync(outDir, { recursive: true, force: true });
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => (clean(), process.exit(1)));
  const results: (Result<J> | undefined)[] = Array(jobs.length).fill(undefined);
  try {
    await build({
      configFile: false,
      logLevel: "error",
      build: { ssr: resolve("scripts/jobs.ts"), outDir, emptyOutDir: true, minify: false, target: "esnext", rolldownOptions: { output: { entryFileNames: "jobs.mjs", codeSplitting: false } } },
    });
    let next = 0;
    const fail = (i: number, why: string) => {
      process.exitCode = 1;
      console.error(`FAILED ${nameOf(jobs[i])}: ${why}`);
    };
    /** One worker does job after job; a new one takes the place of one that got stuck. */
    const shift = async (): Promise<void> => {
      if (next >= jobs.length) return;
      const worker = new Worker(`${outDir}/jobs.mjs`);
      let sound = true;
      while (sound && next < jobs.length) {
        const i = next++;
        sound = await new Promise<boolean>((settle) => {
          const end = (ok: boolean) => {
            clearTimeout(clock);
            worker.off("message", heard);
            worker.off("error", broke);
            settle(ok);
          };
          const heard = (m: { result?: Result<J>; error?: string }) => {
            if (m.error) fail(i, m.error);
            else results[i] = m.result;
            end(true);
          };
          const broke = (e: unknown) => (fail(i, String(e)), end(false));
          const clock = setTimeout(() => (fail(i, `not done after ${LIMIT} s`), end(false)), LIMIT * 1000);
          worker.on("message", heard);
          worker.on("error", broke);
          worker.postMessage(jobs[i]);
        });
        done?.(i, results);
      }
      await worker.terminate();
      return shift();
    };
    await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, shift));
  } finally {
    clean();
  }
  return results;
}
