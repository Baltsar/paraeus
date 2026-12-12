import { enWords, findWords, svWords, wordOrder, type WordKind, type WordLexicon } from "./lexicon";

// Carried over from the hackathon repo. The checker reads Swedish journal text
// and, for the PLABA evaluation, English.
export type PlainLanguage = "sv" | "en";

// Deterministic checks for the small words that change what a sentence means.
// Standard simplification metrics miss these (number swaps go undetected by
// all 14 metrics in APPLS, EMNLP 2024), so they run before any model judges.

export type DriftKind = "number" | "negation" | "hedge" | "side" | "time";

export type Drift =
  | { kind: DriftKind; change: "lost"; terms: string[] }
  | { kind: DriftKind; change: "added"; terms: string[] }
  | { kind: "side"; change: "changed"; source: string[]; plain: string[] };

const lexicons: Record<PlainLanguage, WordLexicon> = { sv: svWords, en: enWords };

type Found = { kind: WordKind; text: string; canonical: string | null };

function scanWords(input: string, lexicon: WordLexicon): Found[] {
  return findWords(input, lexicon).map(({ kind, text, canonical }) => ({ kind, text, canonical }));
}

// Dates count as their year, since a plain version writes "maj 2024" for
// "2024-05". Decimal commas become points so "2,5" matches "2.5".
export function extractNumbers(input: string): string[] {
  const dated = input.replace(/(\d{4})-\d{2}(?:-\d{2})?/g, "$1");
  const matches = dated.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return [...new Set(matches.map((value) => value.replace(",", ".")))];
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function findDrift(source: string, plain: string, language: PlainLanguage, sourceLanguage: PlainLanguage = "sv"): Drift[] {
  const drift: Drift[] = [];

  const sourceNumbers = extractNumbers(source);
  const plainNumbers = extractNumbers(plain);
  const lostNumbers = sourceNumbers.filter((value) => !plainNumbers.includes(value));
  const addedNumbers = plainNumbers.filter((value) => !sourceNumbers.includes(value));
  if (lostNumbers.length > 0) drift.push({ kind: "number", change: "lost", terms: lostNumbers });
  if (addedNumbers.length > 0) drift.push({ kind: "number", change: "added", terms: addedNumbers });

  const sourceWords = scanWords(source, lexicons[sourceLanguage]);
  const plainWords = scanWords(plain, lexicons[language]);

  for (const kind of wordOrder) {
    const inSource = sourceWords.filter((word) => word.kind === kind);
    const inPlain = plainWords.filter((word) => word.kind === kind);
    if (inSource.length > 0 && inPlain.length === 0) {
      drift.push({ kind, change: "lost", terms: unique(inSource.map((word) => word.text)) });
    } else if (inSource.length === 0 && inPlain.length > 0) {
      drift.push({ kind, change: "added", terms: unique(inPlain.map((word) => word.text)) });
    } else if (kind === "side" && inSource.length > 0) {
      const sourceSides = unique(inSource.map((word) => word.canonical ?? word.text)).sort();
      const plainSides = unique(inPlain.map((word) => word.canonical ?? word.text)).sort();
      if (sourceSides.join() !== plainSides.join()) {
        drift.push({ kind: "side", change: "changed", source: sourceSides, plain: plainSides });
      }
    }
  }

  return drift;
}

// The words the checker found on both sides, paired by kind: the same number,
// the same side, a hedge kept as a hedge. The view lights them together.
export function alignWords(
  source: string,
  plain: string,
  language: PlainLanguage,
  sourceLanguage: PlainLanguage = "sv",
): { source: string; plain: string }[] {
  const pairs: { source: string; plain: string }[] = [];
  const plainNumbers = extractNumbers(plain);
  for (const value of extractNumbers(source)) {
    if (plainNumbers.includes(value)) pairs.push({ source: value, plain: value });
  }
  const sourceWords = scanWords(source, lexicons[sourceLanguage]);
  const plainWords = scanWords(plain, lexicons[language]);
  for (const kind of wordOrder) {
    const inSource = sourceWords.filter((word) => word.kind === kind);
    for (const word of inSource) {
      const partner = plainWords.find(
        (candidate) => candidate.kind === kind && (kind !== "side" || candidate.canonical === word.canonical),
      );
      if (partner !== undefined) pairs.push({ source: word.text, plain: partner.text });
    }
  }
  return pairs;
}
