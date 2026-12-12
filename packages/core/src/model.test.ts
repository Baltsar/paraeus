import { describe, expect, it } from "vitest";
import {
  AnnotationSchema,
  SourceDocumentSchema,
  documentId,
  normalizeForId,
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
