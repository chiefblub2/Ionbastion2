import { expect, test } from "vitest";
import { stable } from "./hash";
import { streamOf } from "./rng";

const take = (seed: number, key: string) => {
  const r = streamOf(seed, key);
  return [r(), r(), r()];
};

test("streams repeat per seed and purpose and differ between purposes", () => {
  expect(take(7, "waves")).toEqual(take(7, "waves"));
  expect(take(7, "waves")).not.toEqual(take(7, "offers"));
  expect(take(7, "waves")).not.toEqual(take(8, "waves"));
});

test("stable text ignores key order and unset fields", () => {
  expect(stable({ a: 1, b: undefined, c: [2] })).toBe(stable({ c: [2], a: 1 }));
});
