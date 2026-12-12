import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STILLS = fileURLToPath(new URL("../../public/door/stills/", import.meta.url));
const OG = fileURLToPath(new URL("../../public/door/og.png", import.meta.url));
const NAMES = Array.from({ length: 13 }, (_, i) => `${String(i).padStart(2, "0")}.webp`);

describe("the door's stills", () => {
  it("has the 13 frames of the turn", () => {
    expect(readdirSync(STILLS).filter((name) => name.endsWith(".webp")).sort()).toEqual(NAMES);
  });

  // Lossless, as the approved PNGs are: about 203 KB in all when converted.
  it("stays small enough to load after the page", () => {
    const total = NAMES.reduce((sum, name) => sum + statSync(`${STILLS}${name}`).size, 0);
    expect(total).toBeLessThan(210_000);
  });
});

describe("the door's share image", () => {
  it("is a 1200 x 630 PNG small enough for every link preview", () => {
    expect(existsSync(OG)).toBe(true);
    const png = readFileSync(OG);
    // A PNG's IHDR chunk holds the width and the height in bytes 16 to 23.
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
    expect(png.length).toBeLessThan(300_000);
  });
});

// The end of the story: a bone layer over still 12, then a still of the app's body view,
// placed where tools/door/view.mjs measured that its body lies on still 12's body.
const DOOR = fileURLToPath(new URL("../../public/door/", import.meta.url));
const VIEW_JSON = fileURLToPath(new URL("../../../../tools/door/view.json", import.meta.url));
const DOOR_CSS = fileURLToPath(new URL("./door.css", import.meta.url));
const LAYERS = ["bone.webp", "atlas.webp"] as const;

describe("the view's layers", () => {
  it("has the bone layer and the view", () => {
    for (const name of LAYERS) expect(existsSync(`${DOOR}${name}`), name).toBe(true);
  });

  it("keeps both small", () => {
    const total = LAYERS.reduce((sum, name) => sum + statSync(`${DOOR}${name}`).size, 0);
    expect(total).toBeLessThan(150_000);
  });

  it("places the view where the tool measured it", () => {
    const placed: unknown = JSON.parse(readFileSync(VIEW_JSON, "utf8"));
    if (typeof placed !== "object" || placed === null) throw new Error("view.json is not an object");
    const rule = readFileSync(DOOR_CSS, "utf8").match(/\.door \.atlas \{([^}]*)\}/)?.[1] ?? "";
    for (const key of ["left", "top", "width"] as const) {
      const value = (placed as Record<string, unknown>)[key];
      expect(typeof value, key).toBe("number");
      expect(rule, key).toContain(`${key}: ${String(value)}%`);
    }
  });
});
