import { describe, expect, it } from "vitest";
import { aiBoxLine, createFirstOpened, offerCount, tooLongForCloud } from "./offer";

describe("the offer of AI in Sweden", () => {
  it("counts the words the note still has unexplained", () => {
    expect(offerCount([])).toBe(0);
    expect(offerCount(["spondylit", "Radikulit"])).toBe(2);
  });

  it("is too long only past 8000 characters", () => {
    expect(tooLongForCloud("")).toBe(false);
    expect(tooLongForCloud("a".repeat(8000))).toBe(false);
    expect(tooLongForCloud("a".repeat(8001))).toBe(true);
  });
});

describe("the first AI explanation opened in the tab", () => {
  it("is the one that was opened first, and stays that one", () => {
    const first = createFirstOpened();
    expect(first.is("note-a-12")).toBe(false);
    first.open("note-a-12");
    first.open("note-b-40");
    expect(first.is("note-a-12")).toBe(true);
    expect(first.is("note-b-40")).toBe(false);
    first.open("note-a-12");
    expect(first.is("note-a-12")).toBe(true);
  });
});

describe("the line the AI box shows", () => {
  it("says no words, all known or missing from the two counts", () => {
    expect(aiBoxLine(0, 0)).toBe("no-words");
    expect(aiBoxLine(3, 0)).toBe("all-known");
    expect(aiBoxLine(3, 2)).toBe("missing");
    expect(aiBoxLine(0, 2)).toBe("missing");
  });
});
