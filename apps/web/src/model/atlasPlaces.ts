import { asideOf, earlierYearOf, type Annotation, type Aside } from "@paraeus/core";
import { assignColumns, byAnatomy, type Column } from "../body/places";
import type { AppIndex } from "./appIndex";

// `aside` says why a mention is no finding on the person's own body: the note
// rules it out, or it is a relative's. It is dimmed and labelled, never hidden.
// `year` is an earlier year the note gives for it ("Hjärtinfarkt 2009."); such a
// mention stays lit and is labelled as earlier.
export type AtlasMention = {
  sentenceId: string;
  text: string;
  careful: boolean;
  aside: Aside | null;
  year: number | null;
};

export type AtlasNote = {
  documentId: string;
  date: string | null;
  title: string | null;
  careful: boolean;
  mentions: AtlasMention[];
};

export type AtlasPlace = {
  region: string;
  notes: AtlasNote[];
  careful: boolean;
  // Set only when every mention of the place is aside.
  aside: Aside | null;
  column: Column;
};

export type AtlasSummary = { places: number; notes: number; first: string | null; last: string | null };

type Annotations = readonly Annotation[] | undefined;

// A note is careful as soon as any of its sentences hedges, even when that
// sentence names no place; the uncertainty still belongs to the note.
const hasHedge = (annotations: Annotations): boolean =>
  annotations?.some((annotation) => annotation.kind === "hedge") ?? false;

type RegionMention = { region: string; mention: AtlasMention };

const mentionsOf = (
  sentenceId: string,
  text: string,
  careful: boolean,
  annotations: readonly Annotation[],
  noteDate: string | null,
): RegionMention[] => {
  const byRegion = new Map<string, RegionMention>();
  const places = annotations.filter((annotation) => annotation.kind === "region");
  for (const annotation of places) {
    if (annotation.value === null) continue;
    const aside = asideOf(text, annotation, places);
    const year = earlierYearOf(text, annotation, noteDate);
    // Two region hits in one sentence are still one mention of that place, and
    // it is aside, or earlier, only when every hit is.
    const seen = byRegion.get(annotation.value);
    if (seen === undefined) {
      byRegion.set(annotation.value, { region: annotation.value, mention: { sentenceId, text, careful, aside, year } });
    } else {
      if (aside === null) seen.mention.aside = null;
      if (year === null) seen.mention.year = null;
    }
  }
  return [...byRegion.values()];
};

// A place whose every mention is aside. A relative's only when all of them are.
const asideOfPlace = (notes: readonly AtlasNote[]): Aside | null => {
  const asides = notes.flatMap((note) => note.mentions.map((mention) => mention.aside));
  if (asides.some((aside) => aside === null)) return null;
  return asides.every((aside) => aside === "relative") ? "relative" : "ruled-out";
};

/** The notes that name a place as a finding, not only aside. */
export const litNotes = (place: AtlasPlace): number =>
  place.notes.filter((note) => note.mentions.some((mention) => mention.aside === null)).length;

/**
 * Which places the record mentions, each with the notes and sentences that
 * name it. Places follow the body's own order, and the notes inside a place
 * follow the stored (newest first) document order, so the screens never have
 * to sort again.
 */
export const atlasPlaces = (index: AppIndex): AtlasPlace[] => {
  const notesByRegion = new Map<string, AtlasNote[]>();

  for (const document of index.documents) {
    // The index keeps sentences in document order, but a view must not depend
    // on that, so the mentions are read by sentence index.
    const ordered = (index.sentencesByDoc.get(document.id) ?? []).slice().sort((a, b) => a.index - b.index);
    const noteCareful = ordered.some((sentence) => hasHedge(index.annotationsBySentence.get(sentence.id)));
    const mentionsByRegion = new Map<string, AtlasMention[]>();

    for (const sentence of ordered) {
      const annotations = index.annotationsBySentence.get(sentence.id) ?? [];
      const mentionCareful = hasHedge(annotations);
      for (const { region, mention } of mentionsOf(sentence.id, sentence.text, mentionCareful, annotations, document.date)) {
        const existing = mentionsByRegion.get(region);
        if (existing === undefined) {
          mentionsByRegion.set(region, [mention]);
        } else {
          existing.push(mention);
        }
      }
    }

    for (const [region, mentions] of mentionsByRegion) {
      const note: AtlasNote = {
        documentId: document.id,
        date: document.date,
        title: document.title,
        careful: noteCareful,
        mentions,
      };
      const notes = notesByRegion.get(region);
      if (notes === undefined) {
        notesByRegion.set(region, [note]);
      } else {
        notes.push(note);
      }
    }
  }

  const regions = [...notesByRegion.keys()].sort(byAnatomy);
  const columns = assignColumns(regions);

  return regions.map((region, position): AtlasPlace => {
    const notes = notesByRegion.get(region) ?? [];
    return {
      region,
      notes,
      // Only a sentence that both names the place and hedges makes the place
      // itself careful; a hedge elsewhere in the note does not.
      careful: notes.some((note) => note.mentions.some((mention) => mention.careful)),
      aside: asideOfPlace(notes),
      column: columns[position] ?? "left",
    };
  });
};

/**
 * The newest mentions across a place's notes, for the list on the body screen.
 * The notes are already newest first and the mentions are in sentence order.
 */
export const newestMentions = (place: AtlasPlace, limit: number): { note: AtlasNote; mention: AtlasMention }[] => {
  const pairs: { note: AtlasNote; mention: AtlasMention }[] = [];
  for (const note of place.notes) {
    for (const mention of note.mentions) {
      if (pairs.length >= limit) return pairs;
      pairs.push({ note, mention });
    }
  }
  return pairs;
};

// A note that mentions several places is still one note in the summary, so the
// count and the date span use the document id rather than the mention count.
export const atlasSummary = (places: readonly AtlasPlace[]): AtlasSummary => {
  const seen = new Set<string>();
  let notes = 0;
  let first: string | null = null;
  let last: string | null = null;

  for (const place of places) {
    for (const note of place.notes) {
      if (seen.has(note.documentId)) continue;
      seen.add(note.documentId);
      notes += 1;
      if (note.date === null) continue;
      if (first === null || note.date < first) first = note.date;
      if (last === null || note.date > last) last = note.date;
    }
  }

  return { places: places.length, notes, first, last };
};
