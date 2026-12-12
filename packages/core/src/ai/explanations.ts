/**
 * What a local model says about a note passes through here before anyone sees
 * it. The model can be wrong, can judge, can quote a number back with a verdict
 * attached; only short, neutral explanations of words that really stand in the
 * note get through. Everything else is dropped with a reason, so a measurement
 * can count what the model tried to say.
 */

import type { GlossaryStatus, SourceRef } from "../model";

export type AiTerm = { word: string; explain: string };

export type DropReason = "not-in-text" | "too-many-words" | "value" | "judging" | "too-long" | "duplicate";

export type Placed = {
  start: number;
  end: number;
  text: string;
  explain: string;
  source: "reviewed" | "glossary" | "ai";
  pack: string | null;
  reviewedBy: string | null;
  shortForm: boolean;
  // Null for an AI span: the model was not checked against a source.
  status: GlossaryStatus | null;
  sources: SourceRef[];
};

const MAX_WORDS = 3;
const MAX_EXPLAIN_CHARS = 160;

// A list marker only counts when whitespace follows, so "**Word**" keeps its bold for the next step.
const LIST_MARKER = /^(?:[-*]|\d+[.)])\s+/u;
const BOLD_EDGES = /^\*\*|\*\*$/gu;

// A digit right after a letter belongs to a code (SpO2, HbA1c, V4-V6). Any other
// digit starts a measured value or a dose, and those must come from the note alone.
const VALUE = /(?<![\p{L}\p{N}])\p{N}/u;

// From the plan's Global Constraints, with the coordinator's rulings of 2026-12-02.
// These match at the start of a word, so inflected forms count too ("normalt",
// "riskfaktor", "varnar", "oroande", "lindriga"). Additions, all in the safe
// direction: "skall du", and "rekommend" so that "rekommendation" counts with
// "rekommenderas". "oroa", "lindrig" and the two kinds of "tecken" reassure, which
// is judging too. "bör" and "borde" are whole words, so "börja", "början" and
// "börda" pass; "lindrig" is not "smärtlindring".
const WORD_START_STEMS: readonly string[] = [
  "normal",
  "onormal",
  "varn",
  "bör(?![\\p{L}\\p{N}])",
  "borde(?![\\p{L}\\p{N}])",
  "ska(?:ll)?\\s+du",
  "du\\s+(?:ska(?:ll)?|bör|måste|behöver)(?![\\p{L}\\p{N}])",
  "måste",
  "rekommend",
  "kontakta",
  "godartad",
  "elakartad",
  "frisk",
  "oroa",
  "lindrig",
  "gott\\s+tecken",
  "bra\\s+tecken",
];

// Adjectives in -isk whose stem ends in "r" hold "risk" without meaning it:
// "elektriska" stands in Gemma's own EKG explanation. A stem listed here, right
// before "risk", lets the word pass; any other letters before it ("hjärtrisk",
// "cancerrisk", "strokerisk") still judge.
const NEUTRAL_RISK_STEMS: readonly string[] = ["elekt", "iat", "met", "gene", "nume", "empi", "gast", "obstet", "cent"];

// These also judge from inside a compound: "livsfarlig", "ofarlig", "hjärtrisk",
// and "söka vård" with any prefix: "Uppsök vård", "besök vårdcentralen".
const INSIDE_WORD_STEMS: readonly string[] = [
  "farlig",
  "allvarlig",
  `(?<!${NEUTRAL_RISK_STEMS.join("|")})risk`,
  "sök\\p{L}*\\s+vård",
];

// \b only knows ASCII letters, so word starts are found with \p{L} instead.
const JUDGING = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${WORD_START_STEMS.join("|")})|${INSIDE_WORD_STEMS.join("|")}`,
  "iu",
);

/**
 * The judging words in a text, as they stand there, or null when it has none.
 * Every explanation a person sees from the model has passed this, and so has
 * every short form in the glossary.
 */
export const judgingIn = (text: string): string | null => JUDGING.exec(text)?.[0] ?? null;

const stripBold = (part: string): string => part.trim().replace(BOLD_EDGES, "").trim();

/** Reads "WORD :: EXPLANATION" lines and ignores everything else the model writes. */
export const parseModelLines = (output: string): AiTerm[] =>
  output.split(/\r?\n/u).flatMap((line): AiTerm[] => {
    const body = line.trim().replace(LIST_MARKER, "");
    const separator = body.indexOf("::");
    if (separator === -1) {
      return [];
    }
    const word = stripBold(body.slice(0, separator));
    const explain = stripBold(body.slice(separator + 2));
    return word === "" || explain === "" ? [] : [{ word, explain }];
  });

// Model output must never make the filter throw, so every character with a
// meaning in a pattern is escaped. "-" and "/" are left alone: the "u" flag
// rejects "\-" outside a class, and neither means anything there.
const escapePattern = (literal: string): string => literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A hyphen between two letters or digits joins one word ("ST-sänkning", "V4-V6"),
// so "ST" or "V6" alone is not a whole word there. A hyphen before a space, as in
// "bröst- och buksmärta", still ends the word.
const wholeWord = (word: string): RegExp =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(?<![\\p{L}\\p{N}]-)${escapePattern(word).replace(/\s+/gu, "\\s+")}(?![\\p{L}\\p{N}])(?!-[\\p{L}\\p{N}])`,
    "iu",
  );

const shapeProblem = (word: string, explain: string): DropReason | null => {
  if (word.split(/\s+/u).length > MAX_WORDS) {
    return "too-many-words";
  }
  if (VALUE.test(word) || VALUE.test(explain)) {
    return "value";
  }
  if (judgingIn(explain) !== null) {
    return "judging";
  }
  if (Array.from(explain).length > MAX_EXPLAIN_CHARS) {
    return "too-long";
  }
  return null;
};

const isShortForm = (text: string): boolean => {
  const letters = text.match(/\p{L}/gu) ?? [];
  const allCapitals = /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);
  return letters.length <= 4 || allCapitals || /\p{N}/u.test(text);
};

/**
 * Places each term on its first whole-word occurrence in the note, matched
 * without regard to case. `text` keeps the note's own spelling.
 */
export const placeAiTerms = (
  text: string,
  terms: readonly AiTerm[],
): { placed: Placed[]; dropped: { term: AiTerm; reason: DropReason }[] } => {
  const placed: Placed[] = [];
  const dropped: { term: AiTerm; reason: DropReason }[] = [];
  const takenSpans = new Set<string>();

  for (const term of terms) {
    const word = term.word.trim();
    const explain = term.explain.trim();

    const shape = shapeProblem(word, explain);
    if (shape !== null) {
      dropped.push({ term, reason: shape });
      continue;
    }

    // An empty pattern would match between two spaces and place a zero-width span.
    const match = word === "" ? null : wholeWord(word).exec(text);
    if (match === null) {
      dropped.push({ term, reason: "not-in-text" });
      continue;
    }

    // The same word in another case lands on the same first occurrence, so the span is the key.
    const start = match.index;
    const end = start + match[0].length;
    const spanKey = `${start}:${end}`;
    if (takenSpans.has(spanKey)) {
      dropped.push({ term, reason: "duplicate" });
      continue;
    }
    takenSpans.add(spanKey);

    placed.push({
      start,
      end,
      text: match[0],
      explain,
      source: "ai",
      pack: null,
      reviewedBy: null,
      shortForm: isShortForm(match[0]),
      status: null,
      sources: [],
    });
  }

  placed.sort((a, b) => a.start - b.start);
  return { placed, dropped };
};

const overlaps = (a: Placed, b: Placed): boolean => a.start < b.end && b.start < a.end;

const SOURCE_ORDER: Record<Placed["source"], number> = { reviewed: 0, glossary: 1, ai: 2 };

// needs_recheck shares ai_draft's rank: the text stays, and the label is what changes.
const STATUS_RANK: Record<GlossaryStatus, number> = {
  clinician_reviewed: 0,
  source_checked: 1,
  ai_draft: 2,
  needs_recheck: 2,
};

const statusRank = (status: GlossaryStatus | null): number => (status === null ? 3 : STATUS_RANK[status]);

// Among overlapping AI spans the longer one says more about the note
// ("Nitroglycerin sublingualt" over "Nitroglycerin"); at equal length the one
// that starts first wins, then the one the model gave first.
const keepLongestAi = (candidates: readonly Placed[]): Placed[] => {
  const byPreference = candidates
    .map((entry, index) => ({ entry, index }))
    .sort(
      (a, b) =>
        b.entry.end - b.entry.start - (a.entry.end - a.entry.start) ||
        a.entry.start - b.entry.start ||
        a.index - b.index,
    );
  const kept: Placed[] = [];
  for (const { entry } of byPreference) {
    if (!kept.some((taken) => overlaps(taken, entry))) {
      kept.push(entry);
    }
  }
  return kept;
};

/**
 * The reviewed list and the glossary always keep their places; an AI span that
 * touches any of them is dropped, so a word is never explained twice. Only then
 * are AI spans settled against each other, so an AI span that loses to the
 * glossary cannot also push out a shorter one beside it.
 */
export const mergeExplanations = (glossary: readonly Placed[], ai: readonly Placed[]): Placed[] =>
  [
    ...glossary,
    ...keepLongestAi(ai.filter((entry) => !glossary.some((known) => overlaps(known, entry)))),
  ].sort(
    (a, b) =>
      a.start - b.start ||
      SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source] ||
      statusRank(a.status) - statusRank(b.status) ||
      a.end - b.end,
  );
