import { describe, expect, it } from "vitest";
import {
  AnnotationSchema,
  GlossaryTermSchema,
  SourceDocumentSchema,
  documentId,
  explanationIn,
  isTranslationReviewed,
  normalizeForId,
  translationUnreviewedMark,
  type GlossaryTerm,
  type SourceDocument,
} from "./model";

const validDocument: SourceDocument = {
  id: "0123456789abcdef",
  domain: "health",
  sourceKind: "1177-note",
  title: "Besöksanteckning",
  author: "Test Testsson",
  issuer: "Testvårdcentralen",
  date: "2025-03-12",
  receivedAt: null,
  language: "sv",
  text: "Anamnes: Smärta sedan en vecka.",
  origin: {
    connector: "victor-json",
    file: "made-up-export.json",
    index: 0,
    externalId: null,
  },
};

describe("documentId", () => {
  it("ignores Markdown emphasis", () => {
    expect(documentId("2025-03-12", "**Anamnes:** Smärta.")).toBe(
      documentId("2025-03-12", "Anamnes:  Smärta."),
    );
  });

  it("ignores Markdown line markers", () => {
    expect(documentId("2025-03-12", "- Punkt\n> citat")).toBe(
      documentId("2025-03-12", "Punkt citat"),
    );
  });

  it("depends on the date", () => {
    expect(documentId("2025-03-12", "x")).not.toBe(documentId("2025-03-13", "x"));
  });

  it("falls back to an empty date when the date is unknown", () => {
    const id = documentId(null, "x");
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(id).toBe(documentId("", "x"));
  });
});

describe("normalizeForId", () => {
  it("collapses whitespace and trims", () => {
    expect(normalizeForId("  a \n\n b\tc  ")).toBe("a b c");
  });
});

describe("SourceDocumentSchema", () => {
  it("accepts a complete document", () => {
    expect(SourceDocumentSchema.safeParse(validDocument).success).toBe(true);
  });

  it("rejects a date that is not ISO", () => {
    expect(
      SourceDocumentSchema.safeParse({ ...validDocument, date: "12 mars 2025" }).success,
    ).toBe(false);
  });

  it("rejects a date that does not exist", () => {
    expect(
      SourceDocumentSchema.safeParse({ ...validDocument, date: "2025-02-30" }).success,
    ).toBe(false);
  });

  it("rejects a too short document id", () => {
    expect(
      SourceDocumentSchema.safeParse({ ...validDocument, id: "0123456789abcde" }).success,
    ).toBe(false);
  });
});

describe("explanationIn and isTranslationReviewed", () => {
  const term: GlossaryTerm = {
    term: "Rtg",
    aliases: [],
    explain: "Röntgen.",
    status: "ai_draft",
    sources: [],
    checkedBy: null,
    translations: { ar: "الأشعة السينية.", es: "Radiografía." },
    translationReviewed: ["es"],
  };

  it("gives the translation in that language", () => {
    expect(explanationIn(term, "ar")).toBe("الأشعة السينية.");
    expect(explanationIn(term, "es")).toBe("Radiografía.");
  });

  it("falls back to the Swedish when the language has no translation", () => {
    expect(explanationIn({ explain: "Röntgen." }, "ar")).toBe("Röntgen.");
    expect(explanationIn({ ...term, translations: { es: "Radiografía." } }, "ar")).toBe("Röntgen.");
  });

  it("needs both steps before a translation counts as reviewed", () => {
    // A volunteer's check alone does not remove the mark while the Swedish is
    // still an AI draft: the clinician must have reviewed the Swedish too.
    expect(isTranslationReviewed(term, "es")).toBe(false);
    expect(isTranslationReviewed({ ...term, status: "source_checked" }, "es")).toBe(false);
    expect(isTranslationReviewed({ ...term, status: "needs_recheck" }, "es")).toBe(false);
    expect(isTranslationReviewed({ ...term, status: "clinician_reviewed" }, "es")).toBe(true);
    expect(isTranslationReviewed({ ...term, status: "clinician_reviewed" }, "ar")).toBe(false);
    expect(isTranslationReviewed(term, "ar")).toBe(false);
    expect(isTranslationReviewed({}, "ar")).toBe(false);
    expect(isTranslationReviewed({ status: "clinician_reviewed" }, "es")).toBe(false);
  });

  it("writes the unreviewed mark in the reader's language", () => {
    expect(translationUnreviewedMark("ar")).toBe("ترجمة غير مراجعة");
    expect(translationUnreviewedMark("es")).toBe("Traducción no revisada");
    expect(translationUnreviewedMark("ar")).not.toContain("inte granskad");
    expect(translationUnreviewedMark("es")).not.toContain("inte granskad");
  });

  it("parses a term with translations, and one without", () => {
    expect(GlossaryTermSchema.safeParse(term).success).toBe(true);
    const bare = { term: "Rtg", aliases: [], explain: "Röntgen.", status: "ai_draft", sources: [], checkedBy: null };
    expect(GlossaryTermSchema.safeParse(bare).success).toBe(true);
  });

  it("rejects a translation in a language Paraeus does not offer", () => {
    expect(GlossaryTermSchema.safeParse({ ...term, translationReviewed: ["so"] }).success).toBe(false);
  });
});

describe("AnnotationSchema", () => {
  const validAnnotation = {
    kind: "term",
    sentenceId: "0123456789abcdef:0",
    start: 0,
    end: 3,
    text: "Rtg",
    value: null,
    pack: "health-sv",
  };

  it("accepts a known kind", () => {
    expect(AnnotationSchema.safeParse(validAnnotation).success).toBe(true);
  });

  it("rejects an unknown kind", () => {
    expect(AnnotationSchema.safeParse({ ...validAnnotation, kind: "risk" }).success).toBe(false);
  });

  it("leaves about out when the mention is about the person", () => {
    expect(Object.hasOwn(AnnotationSchema.parse(validAnnotation), "about")).toBe(false);
  });

  it.each(["relative", "care-unit"])("accepts about %s", (about) => {
    expect(AnnotationSchema.parse({ ...validAnnotation, about }).about).toBe(about);
  });

  it.each(["negated", "normal", "self", "", null])("rejects about %s", (about) => {
    expect(AnnotationSchema.safeParse({ ...validAnnotation, about }).success).toBe(false);
  });
});
