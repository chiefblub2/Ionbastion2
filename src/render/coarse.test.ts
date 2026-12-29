import { Box3, type BufferGeometry, type Mesh } from "three";
import { describe, expect, test } from "vitest";
import type { AlienKind } from "../sim/types";
import { Swarm } from "./aliens";
import { coarse } from "./coarse";
import { QUALITY } from "./quality";

const KINDS: AlienKind[] = ["skitter", "gnawer", "bulwark", "drifter"];
const body = (kind: AlienKind, simple: boolean) => (new Swarm([kind], {}, simple).group.children[0] as Mesh).geometry as BufferGeometry;
const box = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.attributes.position as never);

describe("simple models of the low quality", () => {
  test.each(KINDS)("%s needs clearly fewer triangles and keeps its outline", (kind) => {
    const [full, simple] = [body(kind, false), body(kind, true)];
    expect(simple.index!.count).toBeLessThan(full.index!.count * 0.8);
    const [a, b] = [box(full), box(simple)];
    const size = a.max.distanceTo(a.min);
    expect(a.min.distanceTo(b.min)).toBeLessThan(size * 0.1);
    expect(a.max.distanceTo(b.max)).toBeLessThan(size * 0.1);
  });

  test("colours, painted surfaces and moving legs are those of the full model", () => {
    const [full, simple] = [body("gnawer", false), body("gnawer", true)];
    const values = (g: BufferGeometry, name: string, from = 0, to = g.attributes[name].itemSize) => {
      const a = g.attributes[name];
      return new Set(Array.from({ length: a.count }, (_, i) => Array.from({ length: to - from }, (_, k) => a.getComponent(i, from + k).toFixed(3)).join()));
    };
    expect(Object.keys(simple.attributes).sort()).toEqual(Object.keys(full.attributes).sort());
    for (const name of ["color", "surf", "limb"]) for (const v of values(simple, name)) expect(values(full, name)).toContain(v);
    // The third number says which surface it is: a mean of two would be a third one.
    for (const v of values(simple, "skin", 2, 3)) expect(values(full, "skin", 2, 3)).toContain(v);
  });

  test("a model is made simple once, and only the low quality asks for it", () => {
    const full = body("skitter", false);
    expect(coarse(full)).toBe(coarse(full));
    expect(Object.values(QUALITY).filter((q) => q.coarse).map((q) => q.level)).toEqual(["low"]);
  });
});
