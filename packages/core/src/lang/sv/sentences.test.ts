import { describe, expect, it } from "vitest";
import { importVictor } from "../../importers/victor";
import type { Sentence, SourceDocument } from "../../model";
import { splitSentences } from "./sentences";

const DOCUMENT_ID = "0123456789abcdef";

const makeDoc = (text: string): SourceDocument => ({
  id: DOCUMENT_ID,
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

const expectOffsets = (doc: SourceDocument, sentences: Sentence[]): void => {
  for (const sentence of sentences) {
    expect(doc.text.slice(sentence.start, sentence.end)).toBe(sentence.text);
  }
};

const summarize = (sentences: Sentence[]): { text: string; section: string | null }[] =>
  sentences.map(({ text, section }) => ({ text, section }));

describe("splitSentences", () => {
  it("splits a note with abbreviations and keeps the section", () => {
    const text = "Anamnes: Smärta sedan ca. 2 v. p.g.a. fall. Ingen feber.";
    const doc = makeDoc(text);
    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([
      { text: "Smärta sedan ca. 2 v. p.g.a. fall.", section: "Anamnes" },
      { text: "Ingen feber.", section: "Anamnes" },
    ]);
    expect(sentences.map(({ start, end }) => [start, end])).toEqual([
      [9, 43],
      [44, 56],
    ]);
    expectOffsets(doc, sentences);
  });

  it("does not split inside a decimal number", () => {
    const doc = makeDoc("Hb 132, CRP 2.5 mg/L. Ua.");
    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([
      { text: "Hb 132, CRP 2.5 mg/L.", section: null },
      { text: "Ua.", section: null },
    ]);
    expectOffsets(doc, sentences);
  });

  it("does not split after an abbreviation followed by an upper-case word", () => {
    const doc = makeDoc("Provet u.a. Nästa vecka.");
    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([{ text: "Provet u.a. Nästa vecka.", section: null }]);
    expectOffsets(doc, sentences);
  });

  it("returns nothing for an empty text", () => {
    expect(splitSentences(makeDoc(""))).toEqual([]);
  });

  it("returns nothing for a body with only a heading", () => {
    expect(splitSentences(makeDoc("Bedömning:\n"))).toEqual([]);
  });

  it("treats Markdown markers as ordinary text, because importers strip them earlier", () => {
    const doc = makeDoc("## Aktuellt");
    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([{ text: "## Aktuellt", section: null }]);
    expectOffsets(doc, sentences);
  });

  it("carries the section over to later lines", () => {
    const doc = makeDoc("Anamnes:\nKänd artros.\nBedömning: Oförändrat.");
    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([
      { text: "Känd artros.", section: "Anamnes" },
      { text: "Oförändrat.", section: "Bedömning" },
    ]);
    expectOffsets(doc, sentences);
  });

  it("matches a heading case-insensitively and reports its canonical casing", () => {
    const doc = makeDoc("anamnes: text");
    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([{ text: "text", section: "Anamnes" }]);
    expectOffsets(doc, sentences);
  });

  it("reads Slutsats as a heading", () => {
    const sentences = splitSentences(makeDoc("Slutsats: Akut appendicit utan perforation."));

    expect(sentences.map(({ section, text }) => [section, text])).toEqual([
      ["Slutsats", "Akut appendicit utan perforation."],
    ]);
  });

  it("requires the heading to be a whole word", () => {
    const doc = makeDoc("Statusförändring noterad.");
    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([{ text: "Statusförändring noterad.", section: null }]);
    expectOffsets(doc, sentences);
  });

  it("numbers sentences across the whole document", () => {
    const doc = makeDoc("Ett. Två.");
    const sentences = splitSentences(doc);

    expect(sentences.map(({ id, index }) => ({ id, index }))).toEqual([
      { id: `${DOCUMENT_ID}:0`, index: 0 },
      { id: `${DOCUMENT_ID}:1`, index: 1 },
    ]);
    expectOffsets(doc, sentences);
  });

  it("keeps a heading word that starts an ordinary sentence", () => {
    const doc = makeDoc("Behandling med Alvedon fortsätter.");
    const sentences = splitSentences(doc);
    expect(summarize(sentences)).toEqual([{ text: "Behandling med Alvedon fortsätter.", section: null }]);
    expectOffsets(doc, sentences);
  });

  it("reads a heading that stands alone on its line", () => {
    const doc = makeDoc("Bedömning\nOförändrat.");
    const sentences = splitSentences(doc);
    expect(summarize(sentences)).toEqual([{ text: "Oförändrat.", section: "Bedömning" }]);
    expectOffsets(doc, sentences);
  });

  it("works on a document built by the Victor importer", () => {
    const [doc] = importVictor(
      [
        {
          title: "",
          date: "2025-03-12",
          author: "Test",
          body: "Anamnes: Känd artros.\nPlanering: Återbesök om tre månader.",
        },
      ],
      "made-up.json",
    );
    expect(doc).toBeDefined();
    if (doc === undefined) return;

    const sentences = splitSentences(doc);

    expect(summarize(sentences)).toEqual([
      { text: "Känd artros.", section: "Anamnes" },
      { text: "Återbesök om tre månader.", section: "Planering" },
    ]);
    expectOffsets(doc, sentences);
  });
});
