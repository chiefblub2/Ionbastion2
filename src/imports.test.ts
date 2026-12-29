import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { expect, test } from "vitest";

const ROOT = import.meta.dirname;
const files = readdirSync(ROOT, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).map((f) => join(ROOT, f));

/** What a file needs when it runs; types are gone by then. */
function needs(file: string) {
  const all = readFileSync(file, "utf8").matchAll(/^(?:import|export) (type )?([^;"]*?) from "(\.[^"]+)";/gm);
  return [...all].flatMap(([, type, names, from]) => {
    const listed = /^\{([^}]*)\}$/.exec(names)?.[1].split(",").map((n) => n.trim()).filter(Boolean);
    const path = join(dirname(file), `${from}.ts`);
    return type || listed?.every((n) => n.startsWith("type ")) || !existsSync(path) ? [] : [path];
  });
}

test("no files need each other in a circle", () => {
  const known = new Map(files.map((f) => [f, needs(f)]));
  expect([...known.values()].flat().length).toBeGreaterThan(200);
  const done = new Set<string>();
  const circles: string[] = [];
  const visit = (file: string, way: string[]) => {
    if (way.includes(file)) return void circles.push([...way.slice(way.indexOf(file)), file].map((f) => relative(ROOT, f)).join(" → "));
    if (done.has(file)) return;
    for (const next of known.get(file) ?? []) visit(next, [...way, file]);
    done.add(file);
  };
  for (const file of files) visit(file, []);
  expect(circles).toEqual([]);
});
