import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { dependencies, version } from "../package.json";
import { ACTS } from "./content/missions";
import { newJournal, replay } from "./run/journal";

test("the license of everything in the built game is shown", () => {
  const licenses = readFileSync("public/licenses.txt", "utf8");
  for (const name of Object.keys(dependencies)) expect(licenses).toContain(`(${name})\n`);
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
});

test("a stored mission that breaks while it is rebuilt starts over", () => {
  const [mission] = ACTS[0].missions;
  const journal = newJournal(mission);
  expect(replay(mission, { ...journal, entries: [[0, null as never]] })).toBeUndefined();
});
