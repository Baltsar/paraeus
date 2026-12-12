import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The contrast fixes from issue #13, checked against the design tokens. The
// keyboard and screen reader behaviour is covered in e2e/flows.spec.ts.
const css = readFileSync(new URL("./styles/app.css", import.meta.url), "utf8");

const token = (name: string): string => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`))?.[1] ?? "";

const luminance = (hex: string): number => {
  const channel = (at: number): number => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

const contrast = (foreground: string, background: string): number => {
  const [hi, lo] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

describe("contrast (WCAG AA, 4.5:1 for text)", () => {
  it("keeps ochre text readable on its ochre background", () => {
    // .intake-file small is set in ochre-600 on an ochre-100 chip; the old
    // ochre-600 reached only 4.27:1 there.
    expect(token("ochre-600")).not.toBe("");
    expect(contrast(token("ochre-600"), token("ochre-100"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the muted and link inks readable on the plaster ground", () => {
    expect(contrast(token("ink-500"), token("plaster-100"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token("verdigris-700"), token("plaster-50"))).toBeGreaterThanOrEqual(4.5);
  });
});
