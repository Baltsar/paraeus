import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { judgingIn } from "../ai/explanations";
import { healthSv } from "./health-sv";
import { explainProblems } from "./short-forms-sv";

// Read as a file: the snapshot lives under tools/, outside this package.
const snapshot: { release: string; terms: { id: string; term: string; synonyms: string[] }[] } = JSON.parse(
  readFileSync(new URL("../../../../tools/knowledge/termbank/4.3.6.json", import.meta.url), "utf8"),
);

const termbankByName = new Map<string, string>();
for (const term of snapshot.terms) {
  for (const name of [term.term, ...term.synonyms]) {
    if (!termbankByName.has(name.toLowerCase())) termbankByName.set(name.toLowerCase(), term.id);
  }
}

const phrasesOf = (term: { term: string; aliases: readonly string[] }): string[] => [term.term, ...term.aliases];

// Other tests use these words as ones nothing explains: the local-model flow
// (extrasystolier, hereditet, telemetri), the score tests (hypertyreos,
// filiforma) and the note-text test (temgesic). To explain one of them here,
// change that test's word first.
const FIXTURE_WORDS: readonly string[] = ["extrasystolier", "hereditet", "telemetri", "hypertyreos", "filiforma", "temgesic"];

describe("health-sv", () => {
  it("holds every explanation to the glossary's text rules", () => {
    const broken = healthSv.terms.flatMap((term) => {
      const problems = explainProblems(term.explain);
      const judging = judgingIn(term.explain);
      if (judging !== null) problems.push(`it judges ("${judging}")`);
      return problems.length > 0 ? [`${term.term}: ${problems.join(", ")}`] : [];
    });
    expect(broken).toEqual([]);
  });

  it("names every phrase once, so one word never has two explanations", () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const term of healthSv.terms) {
      for (const phrase of phrasesOf(term)) {
        const key = phrase.toLowerCase();
        const first = seen.get(key);
        if (first !== undefined) twice.push(`${phrase} (${first} and ${term.term})`);
        seen.set(key, term.term);
      }
    }
    expect(twice).toEqual([]);
  });

  it("proposes a checked-at-null termbank source for every word the termbank knows", () => {
    const ids = new Set(snapshot.terms.map((term) => term.id));
    const missing: string[] = [];
    for (const term of healthSv.terms) {
      const known = termbankByName.get(term.term.toLowerCase());
      if (known !== undefined && !term.sources.some((source) => source.kind === "termbank" && source.id === known)) {
        missing.push(term.term);
      }
      for (const source of term.sources) {
        if (source.kind !== "termbank") continue;
        expect(ids.has(source.id), `${term.term}: ${source.id}`).toBe(true);
        expect(source.version, term.term).toBe(snapshot.release);
        expect(source.url.startsWith("https://"), `${term.term}: ${source.url}`).toBe(true);
        expect(source.checkedAt, term.term).toBeNull();
        expect(term.status, term.term).toBe("ai_draft");
      }
    }
    expect(missing).toEqual([]);
  });

  it("leaves out the words other tests use as unexplained", () => {
    const phrases = new Set(healthSv.terms.flatMap(phrasesOf).map((phrase) => phrase.toLowerCase()));
    expect(FIXTURE_WORDS.filter((word) => phrases.has(word))).toEqual([]);
  });
});
