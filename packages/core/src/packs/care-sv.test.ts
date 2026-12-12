import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { judgingIn } from "../ai/explanations";
import { PackSchema } from "../model";
import { careSv } from "./care-sv";
import { careSvDrafts } from "./care-sv.drafts";
import ledgerFile from "./care-sv.ledger.json" with { type: "json" };
import { healthSv } from "./health-sv";
import { ledgerEntries } from "./ledger";
import { explainProblems } from "./short-forms-sv";

const phrasesOf = (term: { term: string; aliases: readonly string[] }): string[] => [term.term, ...term.aliases];

// The same words health-sv.test.ts keeps out: other tests use them as words
// nothing explains.
const FIXTURE_WORDS: readonly string[] = ["extrasystolier", "hereditet", "telemetri", "hypertyreos", "filiforma", "temgesic"];

const ledger = ledgerEntries(ledgerFile);

// Read as a file: the snapshot lives under tools/, outside this package.
const snapshot: { release: string; terms: { id: string }[] } = JSON.parse(
  readFileSync(new URL("../../../../tools/knowledge/termbank/4.3.6.json", import.meta.url), "utf8"),
);

describe("care-sv", () => {
  it("is a pack of its own for the care system's words", () => {
    expect(PackSchema.parse(careSv)).toMatchObject({ id: "care-sv", domain: "care", language: "sv", licence: "CC BY-SA 4.0", lexicon: [] });
    expect(careSv.terms.map((term) => term.term)).toEqual(careSvDrafts.map((draft) => draft.term));
  });

  it("holds every explanation to the glossary's text rules", () => {
    const broken = careSv.terms.flatMap((term) => {
      const problems = explainProblems(term.explain);
      const judging = judgingIn(term.explain);
      if (judging !== null) problems.push(`it judges ("${judging}")`);
      return problems.length > 0 ? [`${term.term}: ${problems.join(", ")}`] : [];
    });
    expect(broken).toEqual([]);
  });

  it("leaves out the fixture words", () => {
    const phrases = new Set(careSv.terms.flatMap(phrasesOf).map((phrase) => phrase.toLowerCase()));
    expect(FIXTURE_WORDS.filter((word) => phrases.has(word))).toEqual([]);
  });

  it("names every phrase once across health-sv and care-sv", () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const pack of [healthSv, careSv]) {
      for (const term of pack.terms) {
        for (const phrase of phrasesOf(term)) {
          const key = phrase.toLowerCase();
          const first = seen.get(key);
          if (first !== undefined) twice.push(`${phrase} (${first} and ${pack.id}:${term.term})`);
          seen.set(key, `${pack.id}:${term.term}`);
        }
      }
    }
    expect(twice).toEqual([]);
  });

  it("every term has at least one proposed source", () => {
    expect(ledger.map((entry) => entry.term)).toEqual(careSvDrafts.map((draft) => draft.term));
    for (const entry of ledger) {
      expect(entry.status, entry.term).toBe("ai_draft");
      expect(entry.checkedBy, entry.term).toBeNull();
      expect(entry.sources.length, entry.term).toBeGreaterThanOrEqual(1);
      for (const source of entry.sources) {
        expect(source.url.startsWith("https://"), `${entry.term}: ${source.url}`).toBe(true);
        expect(source.checkedAt, entry.term).toBeNull();
      }
    }
  });

  it("every termbank source names a term in the snapshot", () => {
    const ids = new Set(snapshot.terms.map((term) => term.id));
    const missing = ledger.flatMap((entry) =>
      entry.sources.filter((source) => source.kind === "termbank" && !ids.has(source.id)).map((source) => `${entry.term}: ${source.id}`),
    );
    expect(missing).toEqual([]);
    for (const entry of ledger) {
      for (const source of entry.sources) {
        if (source.kind === "termbank") expect(source.version, entry.term).toBe(snapshot.release);
      }
    }
  });
});
