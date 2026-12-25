import { HOMES, RACES } from "../content/races";
import { ACTS } from "../content/act";
import { SPECIALS } from "../content/race";
import { expect, test } from "vitest";
import { MAX_DIFFICULTY, rulesTo } from "../content/difficulty";
import { GENOMES, HYBRIDS, second } from "../content/genomes";
import { MAX_MUTATION, MUTATIONS, MUTATION_KINDS } from "../content/mutations";
import { RELICS } from "../content/relics";
import { ALIENS } from "../content/aliens";
import { BUILDERS } from "../content/builders";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { PART_IDS } from "../content/parts";
import { alienTraits, bossTraits, graftShort, graftText, mutationName, mutationText, partText } from "./facts";
import { bossText } from "./screens";
import { verdictOf } from "./swarm";

const swarm = Object.fromEntries(MUTATION_KINDS.map((k, i) => [k, 1 + (i % 2)]));
const sentences = [
  ...Object.values(RELICS).map((r) => r.text),
  ...Object.values(GENOMES).map((g) => g.role),
  ...Object.values(TOWERS).map((t) => t.role),
  ...Object.values(HYBRIDS).flatMap((h) => Object.values(h).flatMap((g) => [graftText(g), graftShort(g)])),
  ...Object.values(HYBRIDS).flatMap((h) => Object.values(h).map((g) => graftText(second(g)))),
  ...Object.values(SPECIALS).map((s) => s.text),
  ...PART_IDS.map(partText),
  ...rulesTo(MAX_DIFFICULTY),
  ...Object.values(ALIENS).flatMap((a) => [...alienTraits(a), ...bossTraits(a)]),
  ...Object.values(BUILDERS).map((b) => b.hint ?? ""),
  ...ACTS.flatMap((a, i) => [bossText({ act: i + 1, races: HOMES }), ...a.news]),
  ...Object.values(RACES).flatMap((r) => r.news),
  ...MUTATION_KINDS.flatMap((k) => Array.from({ length: MAX_MUTATION }, (_, i) => mutationText(k, i + 1))),
  ...TOWER_KINDS.map((k) => verdictOf({ swarm, builder: "gunner" }, k)?.text ?? ""),
];

test("a damage type never stands alone, and nobody has to guess what a word means", () => {
  for (const text of sentences) {
    expect(text).not.toMatch(/\b(kinetic|thermal|shock|acid)\b(?! (damage|resistance))/i);
    expect(text).not.toMatch(/\b(swarm|hybrids?|splic\w+|silenc\w+|paralys\w+|burst|crust|hull)\b/i);
  }
});

test("mutations say their main effect first and are named by level", () => {
  for (const k of MUTATION_KINDS) {
    const { resists, weakTo } = MUTATIONS[k];
    if (resists) expect(mutationText(k, 2)).toMatch(new RegExp(`^\\+\\d+% ${resists} resistance, \\d+% weaker to ${weakTo} damage$`));
    expect(mutationName(k, 2)).toBe(`${MUTATIONS[k].name} II`);
  }
});
