import { describe, expect, it } from "vitest";
import { judgingIn } from "../ai/explanations";
import { healthSv } from "./health-sv";
import { explainProblems } from "./short-forms-sv";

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

  it("leaves out the words other tests use as unexplained", () => {
    const phrases = new Set(healthSv.terms.flatMap(phrasesOf).map((phrase) => phrase.toLowerCase()));
    expect(FIXTURE_WORDS.filter((word) => phrases.has(word))).toEqual([]);
  });
});
