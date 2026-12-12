import { describe, expect, it } from "vitest";
import { kindOf, READABLE } from "./kind";

describe("kindOf", () => {
  it("tells what a file is by its type first", () => {
    expect(kindOf({ name: "journal.json", type: "application/json" })).toBe("record");
    expect(kindOf({ name: "paraeus-kopia.zip", type: "application/zip" })).toBe("saved");
    expect(kindOf({ name: "anteckning.txt", type: "text/plain" })).toBe("text");
    expect(kindOf({ name: "remiss.pdf", type: "application/pdf" })).toBe("pdf");
    expect(kindOf({ name: "IMG_0412.HEIC", type: "image/heic" })).toBe("image");
    expect(kindOf({ name: "besok.m4a", type: "audio/mp4" })).toBe("audio");
  });

  it("falls back on the name when a phone gives no type", () => {
    expect(kindOf({ name: "IMG_0412.HEIC", type: "" })).toBe("image");
    expect(kindOf({ name: "Besök 3 maj.M4A", type: "" })).toBe("audio");
    expect(kindOf({ name: "export.JSON", type: "" })).toBe("record");
    expect(kindOf({ name: "kopia.zip", type: "application/x-zip-compressed" })).toBe("saved");
  });

  it("says other for what it does not know, and never reads it", () => {
    expect(kindOf({ name: "brev.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })).toBe("other");
    expect(kindOf({ name: "utan-namn", type: "" })).toBe("other");
    expect(READABLE.has("other")).toBe(false);
    expect(READABLE.has("audio")).toBe(false);
    expect([...READABLE].sort()).toEqual(["image", "pdf", "record", "saved", "text"]);
  });
});
