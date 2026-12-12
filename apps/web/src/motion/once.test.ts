import { describe, expect, it } from "vitest";
import { playOnce } from "./once";

describe("playOnce", () => {
  it("is true the first time a key is asked for, and false after that", () => {
    const seen = new Set<string>();
    expect(playOnce("a", seen)).toBe(true);
    expect(playOnce("a", seen)).toBe(false);
    expect(playOnce("a", seen)).toBe(false);
  });

  it("keeps each key apart, and each set", () => {
    const seen = new Set<string>();
    expect(playOnce("a", seen)).toBe(true);
    expect(playOnce("b", seen)).toBe(true);
    const other = new Set<string>();
    expect(playOnce("a", other)).toBe(true);
    expect(playOnce("b", seen)).toBe(false);
  });
});
