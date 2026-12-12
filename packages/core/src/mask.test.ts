import { describe, expect, it } from "vitest";
import type { SourceDocument } from "./model";
import { maskForCopy } from "./mask";
import type { MaskedNote } from "./mask";

const makeDocument = (text: string, overrides: Partial<SourceDocument> = {}): SourceDocument => ({
  id: "0123456789abcdef",
  domain: "health",
  sourceKind: "1177-note",
  title: "Besöksanteckning",
  author: "Läkare Test",
  issuer: "Vårdcentralen Test",
  date: "2025-03-12",
  receivedAt: null,
  language: "sv",
  text,
  origin: { connector: "victor-json", file: "victor.json", index: 0, externalId: null },
  ...overrides,
});

// Everything after the blank line is the note itself, which is what masking
// acts on; the header is asserted separately.
const bodyOf = (result: MaskedNote): string => result.text.slice(result.text.indexOf("\n\n") + 2);

describe("maskForCopy", () => {
  it("writes the header from the title and the date", () => {
    const result = maskForCopy(makeDocument("Kontroll."));
    expect(result.text).toBe("Anteckning: Besöksanteckning\nDatum: 2025-03-12\n\nKontroll.");
    expect(result.masked).toEqual([]);
  });

  it("falls back when the title or the date is missing", () => {
    const result = maskForCopy(makeDocument("Kontroll.", { title: null, date: null }));
    expect(result.text).toBe("Anteckning: Anteckning\nDatum: okänt\n\nKontroll.");
  });

  it("never carries the author or the issuer", () => {
    const result = maskForCopy(makeDocument("Kontroll."));
    expect(result.text).not.toContain("Läkare Test");
    expect(result.text).not.toContain("Vårdcentralen Test");
  });

  it("masks a personnummer written with or without century and separator", () => {
    for (const original of ["19121212-1212", "121212-1212", "191212121212", "1212121212"]) {
      const result = maskForCopy(makeDocument(`Pat ${original} ringde.`));
      expect(bodyOf(result)).toBe("Pat [personnummer] ringde.");
      expect(result.masked).toEqual([{ kind: "personnummer", original, replacement: "[personnummer]" }]);
    }
  });

  it("masks a personnummer with a space, a dash or a no-break space", () => {
    for (const original of ["121212 1212", "121212–1212", "121212—1212", "121212\u00a01212", "19121212 1212"]) {
      const result = maskForCopy(makeDocument(`Pat ${original} ringde.`));
      expect(bodyOf(result)).toBe("Pat [personnummer] ringde.");
    }
  });

  it("masks a phone number with the country code, the trunk zero in brackets or a dash", () => {
    for (const original of ["+46 (0)70-123 45 67", "0046 70 123 45 67", "+46701234567", "070–123 45 67", "08\u00a0123 456 78"]) {
      const result = maskForCopy(makeDocument(`Ring ${original} i morgon.`));
      expect(bodyOf(result)).toBe("Ring [telefon] i morgon.");
    }
  });

  it("masks a postal code written with a no-break space", () => {
    const result = maskForCopy(makeDocument("Storgatan 1, 123\u00a045 Stockholm."));
    expect(bodyOf(result)).toBe("Storgatan 1, [postnummer] Stockholm.");
  });

  it("leaves a number that fails the checksum alone", () => {
    const result = maskForCopy(makeDocument("Pat 19121212-1213 ringde."));
    expect(bodyOf(result)).toBe("Pat 19121212-1213 ringde.");
    expect(result.masked).toEqual([]);
  });

  it("masks a samordningsnummer and labels it as one", () => {
    for (const original of ["121272-1235", "1212721235"]) {
      const result = maskForCopy(makeDocument(`Pat ${original} ringde.`));
      expect(bodyOf(result)).toBe("Pat [samordningsnummer] ringde.");
      expect(result.masked).toEqual([{ kind: "samordningsnummer", original, replacement: "[samordningsnummer]" }]);
    }
  });

  it("masks Swedish phone numbers with spaces or dashes", () => {
    const result = maskForCopy(
      makeDocument("Ring 070-123 45 67, +46 70 123 45 67 eller 08-123 456 78."),
    );
    expect(bodyOf(result)).toBe("Ring [telefon], [telefon] eller [telefon].");
    expect(result.masked.map(({ kind, original }) => ({ kind, original }))).toEqual([
      { kind: "telefon", original: "070-123 45 67" },
      { kind: "telefon", original: "+46 70 123 45 67" },
      { kind: "telefon", original: "08-123 456 78" },
    ]);
  });

  it("leaves a date and a dose alone", () => {
    const result = maskForCopy(makeDocument("2025-03-12 tog hon 500mg."));
    expect(bodyOf(result)).toBe("2025-03-12 tog hon 500mg.");
    expect(result.masked).toEqual([]);
  });

  it("masks an e-mail address", () => {
    const result = maskForCopy(makeDocument("Mejla a.b@example.se i dag."));
    expect(bodyOf(result)).toBe("Mejla [e-post] i dag.");
    expect(result.masked).toEqual([{ kind: "e-post", original: "a.b@example.se", replacement: "[e-post]" }]);
  });

  it("masks the digits of a postal code next to a town name", () => {
    const withSpace = maskForCopy(makeDocument("Bor i 113 45 Stockholm."));
    expect(bodyOf(withSpace)).toBe("Bor i [postnummer] Stockholm.");
    expect(withSpace.masked).toEqual([{ kind: "postnummer", original: "113 45", replacement: "[postnummer]" }]);

    const withoutSpace = maskForCopy(makeDocument("Bor i 11345 Stockholm."));
    expect(bodyOf(withoutSpace)).toBe("Bor i [postnummer] Stockholm.");
    expect(withoutSpace.masked).toEqual([
      { kind: "postnummer", original: "11345", replacement: "[postnummer]" },
    ]);
  });

  it("leaves digits that only look like a postal code alone", () => {
    const result = maskForCopy(makeDocument("Värdet var 113 45 utan ort."));
    expect(bodyOf(result)).toBe("Värdet var 113 45 utan ort.");
    expect(result.masked).toEqual([]);
  });

  it("lists the replacements in reading order", () => {
    const result = maskForCopy(makeDocument("Ring 070-123 45 67, mejla a.b@example.se."));
    expect(result.masked.map(({ kind }) => kind)).toEqual(["telefon", "e-post"]);
  });

  it("reads a number that passes the checksum as a personnummer, not a phone", () => {
    // 0770010007 is a Luhn-valid ten-digit number, so it is claimed before the
    // phone pass can see it.
    const result = maskForCopy(makeDocument("Numret är 0770010007."));
    expect(bodyOf(result)).toBe("Numret är [personnummer].");
    expect(result.masked.map(({ kind }) => kind)).toEqual(["personnummer"]);
  });
});

describe("maskForCopy starts", () => {
  it("says where each replacement starts in the text, even after a literal token the writer typed", () => {
    const result = maskForCopy(makeDocument("Skrev [personnummer] själv. Pat 19121212-1212 ring 070-123 45 67."));
    expect(result.starts).toHaveLength(result.masked.length);
    result.masked.forEach((span, index) => {
      const start = result.starts[index] ?? -1;
      expect(result.text.slice(start, start + span.replacement.length)).toBe(span.replacement);
    });
    expect(result.starts[0]).toBeGreaterThan(result.text.indexOf("[personnummer]"));
  });
});
