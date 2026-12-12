import { describe, expect, it } from "vitest";
import { copies, reviewSourceName } from "./copy";

describe("the body screen's summary line", () => {
  it("counts places and notes and says the span in Swedish", () => {
    const { summary } = copies.sv.atlas;
    expect(summary(5, 5, "2025-01-14", "2025-09-18")).toBe("5 platser i 5 anteckningar, januari 2025 till september 2025");
    expect(summary(1, 1, "2025-05-06", "2025-05-30")).toBe("1 plats i 1 anteckning, maj 2025");
    expect(summary(2, 3, null, null)).toBe("2 platser i 3 anteckningar");
  });

  it("counts places and notes and says the span in English", () => {
    const { summary } = copies.en.atlas;
    expect(summary(5, 5, "2025-01-14", "2025-09-18")).toBe("5 places in 5 notes, January 2025 to September 2025");
    expect(summary(1, 1, "2025-05-06", "2025-05-30")).toBe("1 place in 1 note, May 2025");
    expect(summary(2, 3, null, null)).toBe("2 places in 3 notes");
  });

  it("keeps the two years apart when the span starts and ends in the same month name", () => {
    expect(copies.sv.atlas.summary(2, 3, "2024-05-06", "2025-05-06")).toBe("2 platser i 3 anteckningar, maj 2024 till maj 2025");
  });
});

describe("the body screen's note count", () => {
  it("uses the singular for one note", () => {
    expect(copies.sv.atlas.count(1)).toBe("1 anteckning");
    expect(copies.sv.atlas.count(12)).toBe("12 anteckningar");
    expect(copies.en.atlas.count(1)).toBe("1 note");
    expect(copies.en.atlas.count(12)).toBe("12 notes");
  });
});

describe("the note screen's words for the AI on this computer", () => {
  it("counts the words it explained and the answers not shown, in Swedish", () => {
    expect(copies.sv.note.aiCounts(18, 3)).toBe("AI förklarade 18 ord. 3 svar visades inte.");
    expect(copies.sv.note.aiCounts(1, 1)).toBe("AI förklarade 1 ord. 1 svar visades inte.");
    expect(copies.sv.note.aiCounts(0, 0)).toBe("AI förklarade 0 ord.");
  });

  it("counts the words it explained and the answers not shown, in English", () => {
    expect(copies.en.note.aiCounts(18, 3)).toBe("The AI explained 18 words. 3 answers were not shown.");
    expect(copies.en.note.aiCounts(1, 1)).toBe("The AI explained 1 word. 1 answer was not shown.");
    expect(copies.en.note.aiCounts(0, 0)).toBe("The AI explained 0 words.");
  });

  it("never calls an AI explanation reviewed, and names the reviewer of the glossary's", () => {
    for (const copy of [copies.sv, copies.en]) {
      expect(copy.note.aiSource).not.toMatch(/granskad|reviewed/i);
      expect(copy.note.aiLabel("Berget")).not.toMatch(/granskad|reviewed/i);
    }
    expect(copies.sv.note.aiSource).toBe("AI på din dator · test · kan vara fel");
    expect(copies.sv.note.aiLabel("Berget")).toBe("AI · Berget · kan vara fel");
    expect(copies.sv.note.reviewedBy("sjuksköterska")).toBe("granskad av sjuksköterska");
    expect(copies.en.note.reviewedBy("nurse")).toBe("reviewed by nurse");
  });
});

describe("the notice under the first AI explanation", () => {
  // "One to two in ten" was measured on Berget's model. Another service gets no
  // number it has not earned.
  it("gives a service that was never measured no measurement", () => {
    expect(copies.sv.note.aiNotice("OpenAI", null, false)).toBe(
      "Den här förklaringen är gjord av AI och är ett test. Vi har inte mätt hur ofta OpenAI har fel. Det vården skrev står kvar orört. Är något viktigt för dig, fråga vården.",
    );
    expect(copies.en.note.aiNotice("OpenAI", null, false)).toBe(
      "This explanation was made by AI and is a test. We have not measured how often OpenAI is wrong. What the care team wrote stays untouched. If something matters to you, ask the care team.",
    );
  });

  it("keeps the earlier measurement for Berget's model and a service's own when it has one", () => {
    expect(copies.sv.note.aiNotice("Berget AI", null, true)).toContain("en till två av tio");
    expect(copies.sv.note.aiNotice("Mistral AI", 4, false)).toContain("4 av 100");
  });
});

describe("the review table's name for the AI", () => {
  it("names the service in the online build and says AI on your computer in the local build, in Swedish", () => {
    const { review } = copies.sv;
    expect(reviewSourceName(review, "ai", true, "Berget")).toBe("AI · Berget");
    expect(reviewSourceName(review, "ai", true, null)).toBe("AI-tjänst");
    expect(reviewSourceName(review, "ai", false)).toBe("AI på din dator");
  });

  it("names the service in the online build and says AI on your computer in the local build, in English", () => {
    const { review } = copies.en;
    expect(reviewSourceName(review, "ai", true, "Claude")).toBe("AI · Claude");
    expect(reviewSourceName(review, "ai", true, null)).toBe("AI service");
    expect(reviewSourceName(review, "ai", false)).toBe("AI on your computer");
  });

  it("never claims Sweden for a service in the online review table", () => {
    for (const copy of [copies.sv, copies.en]) {
      expect(reviewSourceName(copy.review, "ai", true, "OpenAI")).not.toMatch(/Sverige|Sweden/u);
    }
  });

  it("keeps the glossary names in both builds", () => {
    expect(reviewSourceName(copies.sv.review, "ai_draft", true)).toBe("Ordlista, inte granskad");
    expect(reviewSourceName(copies.sv.review, "clinician_reviewed", true)).toBe("Ordlista, granskad av vårdpersonal");
    expect(reviewSourceName(copies.sv.review, "ai_draft", false)).toBe("Ordlista, inte granskad");
    expect(reviewSourceName(copies.sv.review, "source_checked", false)).toBe("Ordlista, stämd mot källa");
    expect(reviewSourceName(copies.sv.review, "needs_recheck", false)).toBe("Ordlista, källan har ändrats");
    expect(reviewSourceName(copies.en.review, "source_checked", false)).toBe("Glossary, checked against a source");
  });
});
