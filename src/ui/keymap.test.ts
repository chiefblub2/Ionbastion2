import { describe, expect, test } from "vitest";
import { BUILDER_IDS, towersOf } from "../content/builders";
import { ACTIONS, GROUPS, Keymap } from "./keymap";

const press = (key: string, code = "") => ({ key, code });
const labels = (map: Keymap) => ACTIONS.map(map.label);

describe("which key does what", () => {
  test("every action has a key of its own and stands on the page once", () => {
    expect(new Set(labels(new Keymap())).size).toBe(ACTIONS.length);
    expect(GROUPS.flatMap(([, list]) => list).sort()).toEqual([...ACTIONS].sort());
  });

  test("every tower and the drill can be picked by a key", () => {
    for (const builder of BUILDER_IDS) for (let i = 1; i <= towersOf({ builder }).length + 1; i++) expect(ACTIONS).toContain(`tool${i}`);
  });

  test("Caps Lock and other layouts change nothing", () => {
    const map = new Keymap();
    expect(map.of(press("N", "KeyN"))).toBe("wave");
    expect(map.of(press(" ", "Space"))).toBe("pause");
    // A French keyboard: digits need Shift, and the four keys for the camera type other letters.
    expect(map.of(press("&", "Digit1"))).toBe("tool1");
    expect(map.of(press("z", "KeyW"))).toBe("up");
    expect(map.of(press("ß", "Minus"))).toBeUndefined();
  });

  test("a changed key works at once, and the old one no longer does", () => {
    const map = new Keymap();
    expect(map.assign("wave", press("g", "KeyG"))).toBe(true);
    expect(map.of(press("g", "KeyG"))).toBe("wave");
    expect(map.of(press("n", "KeyN"))).toBeUndefined();
    expect(map.label("wave")).toBe("G");
  });

  test("a key that is in use changes places, so nothing is left without one", () => {
    const map = new Keymap();
    map.assign("wave", press("w", "KeyW"));
    expect([map.label("wave"), map.label("up")]).toEqual(["W", "N"]);
    expect(map.of(press("w", "KeyW"))).toBe("wave");
    expect(map.of(press("n", "KeyN"))).toBe("up");
    expect(new Set(labels(map)).size).toBe(ACTIONS.length);
  });

  test("keys that leave a page or belong to the browser are refused", () => {
    const map = new Keymap();
    for (const key of ["Escape", "Tab", "Shift", "Control", "F5", "Dead"]) expect(map.assign("wave", press(key))).toBe(false);
    expect(map.text).toBe("");
  });

  test("changes are stored and read again, and can be taken back", () => {
    let stored = "";
    const map = new Keymap("", (text) => (stored = text));
    map.assign("sell", press("v", "KeyV"));
    map.assign("pause", press("n", "KeyN"));
    expect(labels(new Keymap(stored))).toEqual(labels(map));
    map.reset();
    expect(stored).toBe("");
    expect(labels(map)).toEqual(labels(new Keymap()));
  });

  test.each(["{", "null", "[]", '{"wave":7}', '{"wave":""}', '{"wave":"x"}', '{"none":"g"}'])("damaged keys %s are the usual ones", (text) => {
    expect(labels(new Keymap(text))).toEqual(labels(new Keymap()));
  });

  test("a sign with a meaning in HTML stays a sign", () => {
    const map = new Keymap();
    map.assign("wave", press("<", "IntlBackslash"));
    expect(map.label("wave")).toBe("<");
    expect(map.html("wave")).toBe("&#60;");
  });
});
