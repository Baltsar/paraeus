import { describe, expect, it } from "vitest";
import { BACK, dragged, eased, ENTRY_REGIONS, endOf, FRONT, isTurning, otherEnd, pointAt, regionAt, STEPS, TRACK } from "./turn";

describe("the turn on the first screen", () => {
  it("has a point for both places in every still", () => {
    expect(TRACK.length).toBe(STEPS);
    for (const points of TRACK) {
      for (const region of ENTRY_REGIONS) {
        const [x, y] = points[region];
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(1);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(1);
      }
    }
  });

  it("reads the place of the side that is nearer", () => {
    expect(regionAt(BACK)).toBe("spine-lumbar");
    expect(regionAt(FRONT)).toBe("hip-left");
    expect(regionAt(FRONT / 2 - 0.1)).toBe("spine-lumbar");
    expect(regionAt(FRONT / 2)).toBe("hip-left");
    for (const region of ENTRY_REGIONS) expect(regionAt(endOf(region))).toBe(region);
    expect(otherEnd(BACK)).toBe(FRONT);
    expect(otherEnd(FRONT)).toBe(BACK);
  });

  it("marks the place it reads, and the person's left hip on the viewer's right from the front", () => {
    expect(pointAt(BACK)).toEqual(TRACK[BACK]?.["spine-lumbar"]);
    expect(pointAt(FRONT)).toEqual(TRACK[FRONT]?.["hip-left"]);
    expect(pointAt(FRONT)[0]).toBeGreaterThan(0.5);
    expect(pointAt(FRONT)[1]).toBeGreaterThan(pointAt(BACK)[1]);
  });

  it("shows no mark in the middle of the turn, and one at each side", () => {
    expect(isTurning(BACK)).toBe(false);
    expect(isTurning(FRONT)).toBe(false);
    expect(isTurning(FRONT / 2)).toBe(true);
  });

  it("is turned to the other side by a drag in any direction", () => {
    for (const distance of [300, -300]) {
      expect(dragged(BACK, distance, 300)).toBe(FRONT);
      expect(dragged(FRONT, distance, 300)).toBe(BACK);
    }
    expect(dragged(BACK, 0, 300)).toBe(BACK);
    expect(dragged(BACK, 60, 300)).toBeGreaterThan(BACK);
    expect(dragged(BACK, 60, 300)).toBeLessThan(FRONT / 2);
    expect(dragged(BACK, 5000, 300)).toBe(FRONT);
  });

  it("starts and ends at rest", () => {
    expect(eased(-1)).toBe(0);
    expect(eased(0)).toBe(0);
    expect(eased(0.5)).toBeCloseTo(0.5);
    expect(eased(1)).toBe(1);
    expect(eased(2)).toBe(1);
    expect(eased(0.02)).toBeLessThan(0.02);
  });
});
