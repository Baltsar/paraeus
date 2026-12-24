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

  it("masks a hyphenated number even when the checksum fails, since the birth date is in it", () => {
    const result = maskForCopy(makeDocument("Pat 19121212-1213 ringde."));
    expect(bodyOf(result)).toBe("Pat [personnummer] ringde.");
  });

  it("leaves bare digits that fail the checksum alone", () => {
    for (const original of ["1212121213", "121212 1213", "191212121213"]) {
      const result = maskForCopy(makeDocument(`Nr ${original} noterat.`));
      expect(bodyOf(result)).toBe(`Nr ${original} noterat.`);
    }
  });

  it("leaves a number whose first six digits are not a date alone", () => {
    const result = maskForCopy(makeDocument("Remiss 129912-1212 skickad."));
    expect(bodyOf(result)).toBe("Remiss 129912-1212 skickad.");
  });

  it("masks a personnummer broken over two lines or set with loose spacing", () => {
    for (const original of ["121212-\n1212", "121212\n1212", "121212\t1212", "121212  1212", "121212 - 1212", "121212-\r\n1212"]) {
      const result = maskForCopy(makeDocument(`Pat ${original} ringde.`));
      expect(bodyOf(result)).toBe("Pat [personnummer] ringde.");
    }
  });

  it("masks a personnummer with the dashes and spaces a web page or a PDF sets", () => {
    const separators = ["\u2212", "\u2011", "\u2012", "\u2010", "\u2009", "\u202f", "\u00ad", "\u200b", "/", "+"];
    for (const separator of separators) {
      const result = maskForCopy(makeDocument(`Pat 121212${separator}1212 ringde.`));
      expect(bodyOf(result)).toBe("Pat [personnummer] ringde.");
    }
  });

  it("masks a personnummer from the 1800s", () => {
    const result = maskForCopy(makeDocument("Född 18121212-1212 enligt registret."));
    expect(bodyOf(result)).toBe("Född [personnummer] enligt registret.");
  });

  it("masks the title and the date like the note", () => {
    const result = maskForCopy(makeDocument("Kontroll.", { title: "Besök 121212-1212", date: "2025-03-12, ring 070-123 45 67" }));
    expect(result.text).toBe("Anteckning: Besök [personnummer]\nDatum: 2025-03-12, ring [telefon]\n\nKontroll.");
    expect(result.masked.map(({ kind }) => kind)).toEqual(["personnummer", "telefon"]);
    result.masked.forEach((span, index) => {
      const start = result.starts[index] ?? -1;
      expect(result.text.slice(start, start + span.replacement.length)).toBe(span.replacement);
    });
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

  it("masks phone numbers written with full stops, slashes, brackets or spaced hyphens", () => {
    for (const original of ["070 - 123 45 67", "070/123 45 67", "070.123.45.67", "(070) 123 45 67", "070\u2011123 45 67", "073\u2212123 45 67"]) {
      const result = maskForCopy(makeDocument(`Ring ${original} i morgon.`));
      expect(bodyOf(result)).toBe("Ring [telefon] i morgon.");
    }
  });

  it("masks a phone number from another country", () => {
    for (const original of ["+45 12 34 56 78", "+1 555 123 4567", "+358 40 123 4567"]) {
      const result = maskForCopy(makeDocument(`Ring ${original} i morgon.`));
      expect(bodyOf(result)).toBe("Ring [telefon] i morgon.");
    }
  });

  it("stops a phone number where it ends, so the figure after it stays", () => {
    expect(bodyOf(maskForCopy(makeDocument("Tel 018-12 34 56 12 mm nodulus")))).toBe("Tel [telefon] 12 mm nodulus");
    expect(bodyOf(maskForCopy(makeDocument("Tel 070-123 45 67 2 ggr dagligen")))).toBe("Tel [telefon] 2 ggr dagligen");
    expect(bodyOf(maskForCopy(makeDocument("Tel 08-123 456 3 dagar")))).toBe("Tel [telefon] 3 dagar");
  });

  it("leaves hours, dates, series of values and ids alone", () => {
    const texts = [
      "Öppet kl 0800-1600 vardagar.",
      "Arbetar 0730-1630.",
      "Besök 01-02-2025 planerat.",
      "Född 05 06 1990 i Lund.",
      "Sjukskriven 2025-01-01–2025-01-31.",
      "Prov 2025-03-01 08 30 taget.",
      "Temp 09 10 11 12 37,5 grader.",
      "Journal-ID 0012345678 gäller.",
    ];
    for (const text of texts) {
      const result = maskForCopy(makeDocument(text));
      expect(bodyOf(result)).toBe(text);
      expect(result.masked).toEqual([]);
    }
  });

  it("leaves a date and a dose alone", () => {
    const result = maskForCopy(makeDocument("2025-03-12 tog hon 500mg."));
    expect(bodyOf(result)).toBe("2025-03-12 tog hon 500mg.");
    expect(result.masked).toEqual([]);
  });

  it("masks the whole of an e-mail address with Swedish letters", () => {
    expect(bodyOf(maskForCopy(makeDocument("Mejla åsa.öberg@example.se i dag.")))).toBe("Mejla [e-post] i dag.");
    expect(bodyOf(maskForCopy(makeDocument("Mejla anna@räksmörgås.se i dag.")))).toBe("Mejla [e-post] i dag.");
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

  it("masks a postal code after a label, a comma or a country prefix", () => {
    expect(bodyOf(maskForCopy(makeDocument("Postnr: 123 45")))).toBe("Postnr: [postnummer]");
    expect(bodyOf(maskForCopy(makeDocument("Adress saknar postnummer 12345.")))).toBe("Adress saknar postnummer [postnummer].");
    expect(bodyOf(maskForCopy(makeDocument("Storgatan 1, 123 45 stad")))).toBe("Storgatan 1, [postnummer] stad");
    expect(bodyOf(maskForCopy(makeDocument("Storgatan 1 B 123 45 Stad")))).toBe("Storgatan 1 B [postnummer] Stad");
    expect(bodyOf(maskForCopy(makeDocument("Storgatan 1\n123 45 Stad")))).toBe("Storgatan 1\n[postnummer] Stad");
    expect(bodyOf(maskForCopy(makeDocument("SE-123 45 Stad")))).toBe("SE-[postnummer] Stad");
    expect(bodyOf(maskForCopy(makeDocument("Storgatan 1, 123-45 Stad")))).toBe("Storgatan 1, [postnummer] Stad");
  });

  it("leaves doses and lab values that a capitalised word follows alone", () => {
    const texts = [
      "Dos 18000 IE dagligen.",
      "10000 Fragmin subkutant.",
      "Urinmängd 24000 Ml per dygn.",
      "Puls 120 80 Blodtryck normalt.",
      "Kreatinin 105 78 Natrium 140.",
      "Värde 12345\nBedömning: ua.",
    ];
    for (const text of texts) {
      const result = maskForCopy(makeDocument(text));
      expect(bodyOf(result)).toBe(text);
      expect(result.masked).toEqual([]);
    }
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
    // 0701010001 is a Luhn-valid ten-digit number that starts with a date, so
    // it is claimed before the phone pass can see it.
    const result = maskForCopy(makeDocument("Numret är 0701010001."));
    expect(bodyOf(result)).toBe("Numret är [personnummer].");
    expect(result.masked.map(({ kind }) => kind)).toEqual(["personnummer"]);
  });

  it("reads ten digits that do not start with a date as a phone number", () => {
    const result = maskForCopy(makeDocument("Numret är 0770010007."));
    expect(bodyOf(result)).toBe("Numret är [telefon].");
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
