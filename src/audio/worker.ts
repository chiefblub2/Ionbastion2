import { JOBS, renderJob } from "./mixer";

/** Computes all sounds beside the game, so no frame waits for them. */
JOBS.forEach((job, i) => {
  const wave = renderJob(job);
  postMessage([i, wave], { transfer: [wave.buffer] });
});
close();
