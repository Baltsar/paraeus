import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { fromZip, repairZipName, toZip } from "./zip";

describe("zip", () => {
  it("round trips the same keys and the same bytes", () => {
    const files = new Map<string, Uint8Array>([
      ["LÄS MIG.md", strToU8("# Läs mig")],
      ["journal/2025-04-01-abc.md", strToU8("Anteckning")],
      ["paraeus.json", strToU8('{"formatVersion":"0.1.0"}')],
      ["ai/LÄS MIG.md", strToU8("AI")],
      ["källor/victor.json", new Uint8Array([0, 1, 2, 250, 255])],
    ]);

    const restored = fromZip(toZip(files));

    expect([...restored.keys()].sort()).toEqual([...files.keys()].sort());
    for (const [path, bytes] of files) {
      expect(restored.get(path)).toEqual(bytes);
    }
  });

  it("strips a single wrapper folder", () => {
    const zip = zipSync({
      "export-2025/": new Uint8Array(0),
      "export-2025/paraeus.json": strToU8('{"formatVersion":"0.1.0"}'),
      "export-2025/journal/a.md": strToU8("a"),
    });

    const files = fromZip(zip);

    expect([...files.keys()].sort()).toEqual(["journal/a.md", "paraeus.json"]);
  });

  it("keeps journal as a top folder", () => {
    const files = fromZip(zipSync({ "journal/a.md": strToU8("a") }));

    expect([...files.keys()]).toEqual(["journal/a.md"]);
  });

  it("drops entries that would leave the folder", () => {
    const zip = zipSync({
      "../x.txt": strToU8("x"),
      "/etc/passwd": strToU8("x"),
      "källor\\victor.json": strToU8("x"),
      "journal/a.md": strToU8("a"),
    });

    const files = fromZip(zip);

    expect([...files.keys()]).toEqual(["journal/a.md"]);
  });

  it("compresses text but stores imported sources uncompressed", () => {
    const repetitive = new Uint8Array(10_000).fill(65);

    const textZip = toZip(new Map([["LÄS MIG.md", repetitive]]));
    const sourceZip = toZip(new Map([["källor/victor.json", repetitive]]));

    expect(textZip.length).toBeLessThan(repetitive.length / 2);
    expect(sourceZip.length).toBeGreaterThanOrEqual(repetitive.length);
  });

  it("reads decomposed Swedish letters from a macOS zip as the folder's names", () => {
    const decomposed = "ka\u0308llor/victor.json";
    const zip = zipSync({ [decomposed]: strToU8("x"), ["LA\u0308S MIG.md"]: strToU8("y") });

    const files = fromZip(zip);

    expect([...files.keys()].sort()).toEqual(["källor/victor.json", "LÄS MIG.md"].sort());
  });

  it("ignores Finder metadata inside and above the wrapper folder", () => {
    const zip = zipSync({
      "__MACOSX/paraeus-2026-11-29/._paraeus.json": strToU8("metadata"),
      "paraeus-2026-11-29/.DS_Store": strToU8("metadata"),
      "paraeus-2026-11-29/journal/a.md": strToU8("a"),
      "paraeus-2026-11-29/paraeus.json": strToU8('{"formatVersion":"0.2.0"}'),
    });

    const files = fromZip(zip);

    expect([...files.keys()].sort()).toEqual(["journal/a.md", "paraeus.json"]);
  });
});

describe("repairZipName", () => {
  it("repairs a UTF-8 name that fflate decoded as latin1", () => {
    const latin1Name = String.fromCharCode(...new TextEncoder().encode("källor/export.json"));

    expect(repairZipName(latin1Name)).toBe("källor/export.json");
  });

  it("leaves a correctly decoded name alone", () => {
    expect(repairZipName("källor/export.json")).toBe("källor/export.json");
  });

  it("leaves a decomposed name alone", () => {
    expect(repairZipName("ka\u0308llor/x.json")).toBe("ka\u0308llor/x.json");
  });

  it("leaves an ASCII name alone", () => {
    expect(repairZipName("journal/a.md")).toBe("journal/a.md");
  });
});
