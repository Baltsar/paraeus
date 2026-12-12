import { maskForCopy, type SourceDocument } from "@paraeus/core";
import { describe, expect, it } from "vitest";
import { maskedSegments } from "./maskedSegments";

const note = (text: string): SourceDocument => ({
  id: "0123456789abcdef",
  domain: "health",
  sourceKind: "1177-note",
  title: "Röntgen",
  author: null,
  issuer: null,
  date: "2025-03-12",
  receivedAt: null,
  language: "sv",
  text,
  origin: { connector: "victor-json", file: "victor.json", index: 0, externalId: null },
});

describe("maskedSegments", () => {
  it("masked spans become segments in order", () => {
    const segments = maskedSegments(maskForCopy(note("Pat 19121212-1212 ring 070-123 45 67")));
    expect(segments.filter((segment) => "masked" in segment)).toEqual([{ masked: "personnummer" }, { masked: "telefon" }]);
  });

  it("joined back, the segments are the sent text", () => {
    const masked = maskForCopy(note("Pat 19121212-1212 ring 070-123 45 67 eller a@b.se."));
    const replacement = { personnummer: "[personnummer]", samordningsnummer: "[samordningsnummer]", telefon: "[telefon]", "e-post": "[e-post]", postnummer: "[postnummer]" };
    const joined = maskedSegments(masked)
      .map((segment) => ("masked" in segment ? replacement[segment.masked] : segment.text))
      .join("");
    expect(joined).toBe(masked.text);
  });

  it("a literal token the writer typed stays text", () => {
    const segments = maskedSegments(maskForCopy(note("Skrev [personnummer] själv. Pat 19121212-1212.")));
    const bars = segments.filter((segment) => "masked" in segment);
    expect(bars).toHaveLength(1);
    expect(segments.some((segment) => "text" in segment && segment.text.includes("Skrev [personnummer] själv."))).toBe(true);
  });
});
