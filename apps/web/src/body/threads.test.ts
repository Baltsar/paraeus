import { describe, expect, it } from "vitest";
import { placeNear, threadPath, type Projected } from "./threads";

describe("placeNear", () => {
  // A figure as small as on a phone: 190 by 253 pixels.
  const box = { width: 190, height: 253 };
  const points: Projected = {
    "hip-left": { x: 0.6, y: 0.5, away: false },
    "hip-right": { x: 0.4, y: 0.5, away: false },
    "spine-lumbar": { x: 0.5, y: 0.44, away: true },
  };
  const at = (place: keyof typeof points, dx: number, dy: number): { x: number; y: number } => {
    const point = points[place];
    if (point === undefined) throw new Error("no such point");
    return { x: point.x * box.width + dx, y: point.y * box.height + dy };
  };

  it("takes a press a finger's width beside the place", () => {
    expect(placeNear(points, at("hip-left", 14, 0), box)).toBe("hip-left");
    expect(placeNear(points, at("hip-left", 0, 22), box)).toBe("hip-left");
  });

  it("takes nothing for a press out of reach", () => {
    expect(placeNear(points, at("hip-left", 30, 0), box)).toBeNull();
    expect(placeNear({}, { x: 10, y: 10 }, box)).toBeNull();
  });

  it("takes the nearest of two places within reach", () => {
    expect(placeNear(points, at("hip-right", 12, 0), box)).toBe("hip-right");
    expect(placeNear(points, at("hip-left", -12, 0), box)).toBe("hip-left");
  });

  it("takes the place turned to the viewer when two are as near", () => {
    const stacked: Projected = { chest: { x: 0.5, y: 0.3, away: false }, "spine-thoracic": { x: 0.5, y: 0.3, away: true } };
    expect(placeNear(stacked, { x: 95, y: 76 }, box)).toBe("chest");
    const turned: Projected = { chest: { x: 0.5, y: 0.3, away: true }, "spine-thoracic": { x: 0.5, y: 0.3, away: false } };
    expect(placeNear(turned, { x: 95, y: 76 }, box)).toBe("spine-thoracic");
  });
});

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
