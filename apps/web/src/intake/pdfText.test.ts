import { describe, expect, it } from "vitest";
import { pdfPageText } from "./pdfText";

describe("pdfPageText", () => {
  it("keeps the lines the PDF lays out", () => {
    expect(
      pdfPageText([
        { str: "Datum 2 oktober 2025,", hasEOL: false },
        { str: " Besöksanteckning", hasEOL: true },
        { type: "beginMarkedContent" },
        { str: "Bedömning: Misstänkt artros.", hasEOL: true },
        { type: "endMarkedContent" },
      ]),
    ).toBe("Datum 2 oktober 2025, Besöksanteckning\nBedömning: Misstänkt artros.");
  });

  it("keeps space and empty lines to one", () => {
    expect(
      pdfPageText([
        { str: "  Kontaktorsak:   Värk  i knä ", hasEOL: true },
        { str: "", hasEOL: true },
        { str: "", hasEOL: true },
        { str: "", hasEOL: true },
        { str: "Röntgen beställd.", hasEOL: false },
      ]),
    ).toBe("Kontaktorsak: Värk i knä\n\nRöntgen beställd.");
  });

  it("gives nothing for a page without text", () => {
    expect(pdfPageText([])).toBe("");
    expect(pdfPageText([{ type: "beginMarkedContent" }, { str: " ", hasEOL: true }])).toBe("");
  });
});
