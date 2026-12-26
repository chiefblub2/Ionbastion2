import { stagesOf } from "./content/races";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { dependencies } from "../package.json";
import { newJournal, replay } from "./run/journal";
import { newRun } from "./run/run";
import { versionText } from "./ui/screens";

test("the license of everything in the built game is shown", () => {
  const licenses = readFileSync("public/licenses.txt", "utf8");
  for (const name of Object.keys(dependencies)) expect(licenses).toContain(`(${name})\n`);
});

test("the title shows the version in short", () => {
  expect(["0.5.0-beta", "1.0.0", "1.2.3"].map(versionText)).toEqual(["0.5 Beta", "1.0", "1.2.3"]);
});

test("a stored mission that breaks while it is rebuilt starts over", () => {
  const [mission] = stagesOf(1);
  const journal = newJournal(mission);
  expect(replay(mission, { ...journal, entries: [[0, null as never]] })).toBeUndefined();
});

test("the page says which saves the build reads, so the worker goes back only to one that reads the same", () => {
  expect(readFileSync("index.html", "utf8")).toContain(`<meta name="saves" content="${newRun(1).v}" />`);
});
