import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The accessibility fixes from issue #13 (screen reader, keyboard, contrast),
// stated as invariants over the source the way the door tests state theirs.
// Behaviour that needs a browser (tab order, focus after a press) is covered
// in e2e/flows.spec.ts; these guard the parts a unit test can reach.
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const css = read("./styles/app.css");
const languageMenu = read("./LanguageMenu.tsx");
const welcome = read("./screens/Welcome.tsx");
const keyScreen = read("./screens/KeyScreen.tsx");
const questions = read("./screens/Questions.tsx");
const intake = read("./intake/Intake.tsx");
const usefulBox = read("./screens/UsefulBox.tsx");
const figure2d = read("./body/Figure2D.tsx");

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

describe("the language menu", () => {
  it("shows coming languages as text, not as buttons that do nothing", () => {
    expect(languageMenu).not.toContain('<button key={upcoming.code}');
    expect(languageMenu).toContain('<span key={upcoming.code} className="language-soon" aria-disabled="true">');
  });
});

describe("meaning that colour carried alone", () => {
  it("says a provider's EU region in words inside its button, not only as a dot", () => {
    expect(keyScreen).toContain('className="visually-hidden"> ({k.inEu})');
    expect(keyScreen).toContain('className="visually-hidden"> ({k.outside})');
  });

  it("does not give the hidden flat figure the role of an image", () => {
    expect(figure2d).not.toContain('role="img"');
    expect(figure2d).toContain('aria-hidden="true"');
  });
});

describe("the first screen's figure", () => {
  it("turns from a keyboard with the same buttons the body screen uses", () => {
    expect(welcome).toContain('aria-label={copy.atlas.facing}');
    expect(welcome).toContain('turn.turnTo("hip-left")');
    expect(welcome).toContain('turn.turnTo("spine-lumbar")');
    expect(welcome).toContain("aria-pressed={turn.region");
  });
});

describe("focus after the pressed button leaves the page", () => {
  it("moves focus to the next row when a question is taken or added", () => {
    for (const list of ["chosen", "own", "suggestions"]) {
      expect(questions).toContain(`focusNext.current = { list: "${list}", at }`);
    }
    expect(questions).toContain("ownInput.current)?.focus()");
  });

  it("moves focus to the text field when an intake chip is removed", () => {
    expect(intake).toContain("field.current?.focus()");
  });

  it("moves focus to the outcome line when the useful answers leave", () => {
    expect(usefulBox).toContain("outcome.current?.focus()");
  });

  it("moves focus to the key field when the stored key is removed", () => {
    expect(keyScreen).toContain("removing.current = true");
    expect(keyScreen).toContain("field.current?.focus()");
  });
});
