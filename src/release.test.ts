import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { dependencies } from "../package.json";
import { ACTS } from "./content/missions";
import { newJournal, replay } from "./run/journal";
import { versionText } from "./ui/screens";

test("the license of everything in the built game is shown", () => {
  const licenses = readFileSync("public/licenses.txt", "utf8");
  for (const name of Object.keys(dependencies)) expect(licenses).toContain(`(${name})\n`);
});

test("the title shows the version in short", () => {
  expect(["0.5.0-beta", "1.0.0", "1.2.3"].map(versionText)).toEqual(["0.5 Beta", "1.0", "1.2.3"]);
});

test("a stored mission that breaks while it is rebuilt starts over", () => {
  const [mission] = ACTS[0].missions;
  const journal = newJournal(mission);
  expect(replay(mission, { ...journal, entries: [[0, null as never]] })).toBeUndefined();
});
