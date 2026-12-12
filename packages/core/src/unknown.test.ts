import { describe, expect, it } from "vitest";
import type { Annotation, Sentence, SourceDocument } from "./model";
import { splitSentences } from "./lang/sv/sentences";
import { annotate } from "./annotate";
import { healthSv } from "./packs/health-sv";
import { unknownTerms } from "./unknown";

const makeDoc = (text: string): SourceDocument => ({
  id: "0123456789abcdef",
  domain: "health",
  sourceKind: "1177-note",
  title: null,
  author: null,
  issuer: null,
  date: null,
  receivedAt: null,
  language: "sv",
  text,
  origin: { connector: "victor-json", file: "made-up.json", index: 0, externalId: null },
});

const prepare = (text: string): { sentences: Sentence[]; annotations: Annotation[] } => {
  const sentences = splitSentences(makeDoc(text));
  return { sentences, annotations: annotate(sentences, [healthSv]) };
};

describe("unknownTerms", () => {
  it("lists abbreviations and terms the glossary cannot explain", () => {
    const { sentences } = prepare("MR visar spondylos.");

    expect(unknownTerms(sentences, [])).toEqual(["MR", "spondylos"]);
  });

  it("skips an abbreviation the glossary does explain", () => {
    const { sentences, annotations } = prepare("DT visar bursit.");

    expect(unknownTerms(sentences, annotations)).toEqual(["bursit"]);
  });

  it("skips stop words", () => {
    const { sentences, annotations } = prepare("Inga symtom, mår bra.");

    expect(unknownTerms(sentences, annotations)).toEqual([]);
  });

  it("dedupes by exact string in first-seen order", () => {
    const { sentences, annotations } = prepare("EKG igen. EKG.");

    expect(unknownTerms(sentences, annotations)).toEqual(["EKG"]);
  });
});
