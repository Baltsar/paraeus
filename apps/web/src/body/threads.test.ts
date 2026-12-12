import { describe, expect, it } from "vitest";
import { threadPath } from "./threads";

describe("threadPath", () => {
  it("leaves a left slot rightwards and turns in the middle of the gap", () => {
    expect(threadPath({ x: 100, y: 20 }, 132, { x: 200, y: 300 })).toBe("M100.0 20.0H116.0L200.0 300.0");
  });

  it("leaves a right slot leftwards", () => {
    expect(threadPath({ x: 500, y: 20 }, 452, { x: 400, y: 80 })).toBe("M500.0 20.0H476.0L400.0 80.0");
  });

  it("writes one decimal, so a measurement never prints a long fraction", () => {
    expect(threadPath({ x: 1 / 3, y: 2 / 3 }, 1, { x: 10.04, y: 10.06 })).toBe("M0.3 0.7H0.7L10.0 10.1");
  });
});
