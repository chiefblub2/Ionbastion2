import { describe, expect, it } from "vitest";
import { notchSide } from "./notch";

describe("notchSide", () => {
  it("follows the way the phone is turned", () => {
    expect(notchSide(90)).toBe("left");
    expect(notchSide(-90)).toBe("right");
    expect(notchSide(270)).toBe("right");
  });
  it("names no side for an upright or unknown phone", () => {
    for (const angle of [0, 180, undefined]) expect(notchSide(angle)).toBeUndefined();
  });
});
