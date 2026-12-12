import type { Annotation, Pack } from "@paraeus/core";
import { atlasPlaces, type AtlasMention, type AtlasNote } from "./atlasPlaces";
import type { AppIndex } from "./appIndex";

/** A piece of the record's sentence: the word that is explained, an uncertain one, or the rest. */
export type CasePart = { kind: "plain" | "term" | "careful"; text: string };

/** What Paraeus does, in one case: the record's words, a place, plain words and a question. */
export type EntryCase = {
  region: string;
  date: string | null;
  title: string | null;
  parts: CasePart[];
  term: string;
  explain: string;
  reviewed: boolean;
  question: string;
};

type Explained = { annotation: Annotation; explain: string; reviewed: boolean };

// The last explained word of a sentence. A report names the method and the place
// first and what was found at the end, and that is the word a person gets stuck on.
const lastExplained = (annotations: readonly Annotation[], packs: readonly Pack[]): Explained | null =>
  annotations.reduce<Explained | null>((latest, annotation) => {
    if (annotation.kind !== "term" || (latest !== null && annotation.start < latest.annotation.start)) return latest;
    const found = packs.find((pack) => pack.id === annotation.pack)?.terms.find((term) => term.term === annotation.value);
    return found === undefined ? latest : { annotation, explain: found.explain, reviewed: found.status === "clinician_reviewed" };
  }, null);

const partsOf = (text: string, term: Annotation, annotations: readonly Annotation[]): CasePart[] => {
  const marked = [
    { start: term.start, end: term.end, kind: "term" as const },
    ...annotations
      .filter(({ kind, start, end }) => kind === "hedge" && (end <= term.start || start >= term.end))
      .map(({ start, end }) => ({ start, end, kind: "careful" as const })),
  ].sort((a, b) => a.start - b.start);
  const parts: CasePart[] = [];
  let cursor = 0;
  for (const { start, end, kind } of marked) {
    if (start > cursor) parts.push({ kind: "plain", text: text.slice(cursor, start) });
    parts.push({ kind, text: text.slice(start, end) });
    cursor = end;
  }
  if (cursor < text.length) parts.push({ kind: "plain", text: text.slice(cursor) });
  return parts;
};

// A question begins by quoting the record. Beside the quoted sentence itself
// only what it asks is left.
const withoutQuote = (question: string): string => question.replace(/^Journalen skriver ".*"\.\s+/su, "");

const caseOf = (index: AppIndex, packs: readonly Pack[], region: string, note: AtlasNote, mention: AtlasMention): EntryCase | null => {
  const annotations = index.annotationsBySentence.get(mention.sentenceId) ?? [];
  const word = lastExplained(annotations, packs);
  const question = index.questions.find(({ sentenceId }) => sentenceId === mention.sentenceId);
  if (word === null || question === undefined) return null;
  return {
    region,
    date: note.date,
    title: note.title,
    parts: partsOf(mention.text, word.annotation, annotations),
    term: word.annotation.text,
    explain: word.explain,
    reviewed: word.reviewed,
    question: withoutQuote(question.text),
  };
};

/**
 * For each region the newest sentence that the engine has both an explanation and
 * a question for. Nothing here is written for the first screen: it shows what the
 * person's own record would get.
 */
export const entryCases = (index: AppIndex, packs: readonly Pack[], regions: readonly string[]): EntryCase[] => {
  const places = atlasPlaces(index);
  return regions.flatMap((region): EntryCase[] => {
    for (const note of places.find((place) => place.region === region)?.notes ?? []) {
      for (const mention of note.mentions) {
        // A place the note rules out, or a relative's, is no case to open on.
        if (mention.aside !== null) continue;
        const found = caseOf(index, packs, region, note, mention);
        if (found !== null) return [found];
      }
    }
    return [];
  });
};
