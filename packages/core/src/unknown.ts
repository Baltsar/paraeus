import type { Annotation, Sentence } from "./model";

const TOKEN = /\p{L}+/gu;
const UPPERCASE_SHORT = /^\p{Lu}{2,5}$/u;

// Endings that usually mark a medical term the glossary does not explain yet.
const OPEN_SUFFIXES = [
  "it",
  "os",
  "artros",
  "algi",
  "ektomi",
  "grafi",
  "skopi",
  "emi",
  "uri",
  "om",
] as const;

const STOP_WORDS = new Set(["symtom", "symptom", "fenomen", "kanske"]);

const isOpenWord = (token: string): boolean => {
  if (UPPERCASE_SHORT.test(token)) return true;
  if (token.length < 6) return false;
  const lower = token.toLowerCase();
  return OPEN_SUFFIXES.some((suffix) => lower.endsWith(suffix));
};

const termSpansBySentence = (annotations: readonly Annotation[]): Map<string, Annotation[]> => {
  const grouped = new Map<string, Annotation[]>();
  for (const annotation of annotations) {
    if (annotation.kind !== "term") continue;
    const list = grouped.get(annotation.sentenceId);
    if (list === undefined) {
      grouped.set(annotation.sentenceId, [annotation]);
    } else {
      list.push(annotation);
    }
  }
  return grouped;
};

const overlapsTerm = (start: number, end: number, terms: readonly Annotation[]): boolean =>
  terms.some((term) => start < term.end && term.start < end);

/**
 * Lists the words the glossary cannot explain, so the gap is visible instead
 * of hidden. Duplicates are dropped by exact string, in first-seen order.
 */
export function unknownTerms(sentences: Sentence[], annotations: Annotation[]): string[] {
  const terms = termSpansBySentence(annotations);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const sentence of sentences) {
    const sentenceTerms = terms.get(sentence.id) ?? [];
    for (const match of sentence.text.matchAll(TOKEN)) {
      if (match.index === undefined) continue;
      const token = match[0];
      if (STOP_WORDS.has(token.toLowerCase())) continue;
      if (!isOpenWord(token)) continue;
      if (overlapsTerm(match.index, match.index + token.length, sentenceTerms)) continue;
      if (seen.has(token)) continue;
      seen.add(token);
      result.push(token);
    }
  }

  return result;
}
