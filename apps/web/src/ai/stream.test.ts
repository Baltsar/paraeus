import { describe, expect, it } from "vitest";
import { splitFinished } from "./stream";

describe("splitFinished", () => {
  it("keeps a line that has not ended yet", () => {
    expect(splitFinished("A :: x\nB :: y")).toEqual({ finished: ["A :: x"], rest: "B :: y" });
  });

  it("is empty for an empty buffer", () => {
    expect(splitFinished("")).toEqual({ finished: [], rest: "" });
  });

  it("treats a carriage return before the newline as the line ending", () => {
    expect(splitFinished("A :: x\r\nB")).toEqual({ finished: ["A :: x"], rest: "B" });
  });
});
