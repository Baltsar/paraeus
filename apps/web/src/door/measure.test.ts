import { describe, expect, it } from "vitest";
import { measure, shown } from "./measure";

const VH = 800;
const HEIGHTS = [800, 800, 800, 800, 2080, 800, 1920, 800] as const;
// s4's travel: the part of its height past one window, of which 80 % turns the figure.
const TRAVEL = (2080 - VH) * 0.8;
// The view screen's travel, measured the same way.
const VIEW_TRAVEL = (1920 - VH) * 0.8;

// The tops of the eight screens when s<index> stands at `top`.
const topsWith = (index: number, top: number): number[] => {
  const starts = HEIGHTS.map((_, i) => HEIGHTS.slice(0, i).reduce((sum, h) => sum + h, 0));
  const scroll = (starts[index] ?? 0) - top;
  return starts.map((start) => start - scroll);
};

describe("measure", () => {
  it("starts on the first screen with the figure's back to you", () => {
    expect(measure(topsWith(0, 0), HEIGHTS, VH, false)).toEqual({ act: 0, frame: 0, change: "none" });
  });

  it("reaches the turn when its top crosses the middle of the window", () => {
    expect(measure(topsWith(4, VH * 0.5), HEIGHTS, VH, false)).toEqual({ act: 4, frame: 0, change: "none" });
  });

  it("is half turned half-way through the turn", () => {
    expect(measure(topsWith(4, -TRAVEL / 2), HEIGHTS, VH, false)).toEqual({ act: 4, frame: 6, change: "none" });
  });

  it("has turned all the way at the end of the turn, and stays turned", () => {
    expect(measure(topsWith(4, -TRAVEL), HEIGHTS, VH, false)).toEqual({ act: 4, frame: 12, change: "none" });
    expect(measure(topsWith(4, -TRAVEL - 300), HEIGHTS, VH, false)).toEqual({ act: 4, frame: 12, change: "none" });
  });

  it("keeps the figure turned after the turn", () => {
    expect(measure(topsWith(5, 0), HEIGHTS, VH, false)).toEqual({ act: 5, frame: 12, change: "none" });
  });

  it("shows only the first and the last still with reduced motion", () => {
    expect(measure(topsWith(4, -TRAVEL / 2), HEIGHTS, VH, true)).toEqual({ act: 4, frame: 12, change: "none" });
    expect(measure(topsWith(4, -TRAVEL * 0.4), HEIGHTS, VH, true)).toEqual({ act: 4, frame: 0, change: "none" });
  });

  it("follows the screens in a tall window too", () => {
    expect(measure(topsWith(2, 700), HEIGHTS, 1600, false).act).toBe(2);
  });

  it("has no change before the view screen", () => {
    expect(measure(topsWith(5, 0), HEIGHTS, VH, false).change).toBe("none");
  });

  it("shows the figure alone as the view screen starts", () => {
    expect(measure(topsWith(6, VH * 0.5), HEIGHTS, VH, false).change).toBe("none");
  });

  it("shows the bone a third of the way through", () => {
    expect(measure(topsWith(6, -VIEW_TRAVEL * 0.4), HEIGHTS, VH, false).change).toBe("bone");
  });

  it("shows the view past 60 %", () => {
    expect(measure(topsWith(6, -VIEW_TRAVEL * 0.7), HEIGHTS, VH, false).change).toBe("view");
  });

  it("keeps the view on the last screen", () => {
    expect(measure(topsWith(7, 0), HEIGHTS, VH, false)).toEqual({ act: 7, frame: 12, change: "view" });
  });

  it("changes the same with reduced motion", () => {
    expect(measure(topsWith(6, -VIEW_TRAVEL * 0.4), HEIGHTS, VH, true).change).toBe("bone");
  });
});

describe("shown", () => {
  it("selects the word on the screen that explains it", () => {
    expect(shown({ act: 3, frame: 0, change: "none" }).noteA).toBe("selected");
    expect(shown({ act: 2, frame: 0, change: "none" }).noteA).toBe("on");
    expect(shown({ act: 1, frame: 0, change: "none" }).noteA).toBe("off");
  });

  it("shows the second note only once the figure has turned", () => {
    expect(shown({ act: 4, frame: 11, change: "none" }).noteB).toBe(false);
    expect(shown({ act: 4, frame: 12, change: "none" }).noteB).toBe(true);
  });

  it("puts the tags and the ink on their own screens", () => {
    expect(shown({ act: 1, frame: 0, change: "none" }).tagsA).toBe(true);
    expect(shown({ act: 5, frame: 12, change: "none" }).tagsB).toBe(true);
    expect(shown({ act: 7, frame: 12, change: "view" }).ink).toBe(true);
    expect(shown({ act: 6, frame: 12, change: "view" }).ink).toBe(false);
    expect(shown({ act: 5, frame: 12, change: "none" }).ink).toBe(false);
    expect(shown({ act: 4, frame: 7, change: "none" }).still).toBe(7);
  });
});
