import { describe, expect, it } from "vitest";
import { markdownToPlain } from "./markdown";

describe("markdownToPlain", () => {
  it("removes emphasis and leading heading markers", () => {
    expect(markdownToPlain("## Aktuellt\n**Anamnes:** text")).toBe("Aktuellt\nAnamnes: text");
  });

  it("keeps line breaks and everything else", () => {
    expect(markdownToPlain("__A__\n# B\nPunkt 1.\nPunkt 2.")).toBe("A\nB\nPunkt 1.\nPunkt 2.");
  });

  it("does not remove a line break that follows a bare heading marker", () => {
    expect(markdownToPlain("#\nText")).toBe("\nText");
  });
});
