import {
  mergeExplanations,
  shortFormsSv,
  svHeadings,
  type Annotation,
  type GlossaryTerm,
  type Pack,
  type Placed,
  type Sentence,
  type SourceDocument,
} from "@paraeus/core";

// A term can also be a heading ("Status:") or an uncertain word ("misstänkt"):
// it keeps that look and still opens its explanation. It carries where its
// explanation comes from, so the screen can say so under it.
export type Segment =
  | { kind: "plain"; text: string }
  | { kind: "heading"; text: string }
  | {
      kind: "term";
      text: string;
      value: string;
      pack: string | null;
      key: string;
      heading: boolean;
      careful: boolean;
      explain: string;
      source: Placed["source"];
      status: Placed["status"];
      sources: Placed["sources"];
      reviewedBy: string | null;
      shortForm: boolean;
      // The glossary explanation in Arabic and Spanish, when it has them; AI
      // spans carry none. Which of them a volunteer has checked is beside it.
      translations?: GlossaryTerm["translations"];
      translationReviewed?: GlossaryTerm["translationReviewed"];
    }
  | { kind: "careful"; text: string };

export type Paragraph = { key: string; segments: Segment[] };

type Span = { start: number; end: number; rank: number; segment: (text: string) => Segment };

const HEADING_RANK = 0;
const TERM_RANK = 1;
const CAREFUL_RANK = 2;

const headingPattern = new RegExp(`^\\s*(${svHeadings.join("|")})\\s*:`, "iu");
const headingAlonePattern = new RegExp(`^\\s*(${svHeadings.join("|")})\\s*$`, "iu");

const glossaryTerm = (word: string, packs: readonly Pack[]): { value: string; pack: string } | null => {
  const lower = word.toLowerCase();
  for (const pack of packs) {
    const term = pack.terms.find((candidate) => [candidate.term, ...candidate.aliases].some((phrase) => phrase.toLowerCase() === lower));
    if (term !== undefined) return { value: term.term, pack: pack.id };
  }
  return null;
};

// Within one look, the glossary goes before the AI, and a longer span before
// a shorter one, so overlapping spans always leave the same one standing.
const SOURCE_RANK: Record<Placed["source"], number> = { reviewed: 0, glossary: 0, ai: 1 };

/**
 * Splits a note into paragraphs of segments for the reader: headings, glossary
 * terms and hedge words keep their exact place in the original text, which is
 * never changed. A term inside a heading or on a hedge word takes that look on
 * itself; otherwise, where spans overlap, a heading wins over a term and a term
 * over a hedge mark.
 */
export function noteParagraphs(
  document: SourceDocument,
  sentences: readonly Sentence[],
  annotationsBySentence: ReadonlyMap<string, readonly Annotation[]>,
  packs: readonly Pack[] = [],
  extra: readonly Placed[] = [],
): Paragraph[] {
  const text = document.text;
  const spans: Span[] = [];

  type Range = { start: number; end: number };
  type Found = Range & { value: string; pack: string };
  const found: Found[] = [];
  const headings: Range[] = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    const match = headingPattern.exec(line) ?? headingAlonePattern.exec(line);
    if (match !== null) {
      headings.push({ start: lineStart, end: lineStart + match[0].length });
      // Headings are not part of any sentence, so the annotator never sees
      // them; a heading the glossary explains is matched here instead.
      const word = match[1] ?? "";
      const at = lineStart + line.indexOf(word);
      const term = glossaryTerm(word, packs);
      if (term !== null && word !== "") found.push({ start: at, end: at + word.length, ...term });
    }
    lineStart += line.length + 1;
  }

  const hedges: Range[] = [];
  for (const sentence of sentences) {
    if (sentence.documentId !== document.id) continue;
    for (const annotation of annotationsBySentence.get(sentence.id) ?? []) {
      const start = sentence.start + annotation.start;
      const end = sentence.start + annotation.end;
      if (annotation.kind === "term" && annotation.value !== null) found.push({ start, end, value: annotation.value, pack: annotation.pack });
      else if (annotation.kind === "hedge") hedges.push({ start, end });
    }
  }

  // The glossary's words become explanations of the same shape as the AI's, so
  // the two are merged by one rule: the glossary keeps its places.
  const values = new Map<string, string>();
  const translationsBySpan = new Map<string, { translations: GlossaryTerm["translations"]; translationReviewed: GlossaryTerm["translationReviewed"] }>();
  const glossary: Placed[] = found.map((term) => {
    const entry = packs.find((pack) => pack.id === term.pack)?.terms.find((candidate) => candidate.term === term.value);
    const clinician = entry !== undefined && entry.status === "clinician_reviewed" ? entry : null;
    values.set(`${term.start}:${term.end}`, term.value);
    translationsBySpan.set(`${term.start}:${term.end}`, { translations: entry?.translations, translationReviewed: entry?.translationReviewed });
    return {
      start: term.start,
      end: term.end,
      text: text.slice(term.start, term.end),
      explain: entry?.explain ?? "",
      source: clinician !== null ? "reviewed" : "glossary",
      pack: term.pack,
      reviewedBy: clinician?.checkedBy ?? null,
      shortForm: term.pack === shortFormsSv.id,
      status: entry?.status ?? null,
      sources: entry?.sources ?? [],
    };
  });

  const overlaps = (a: Range, b: Range): boolean => a.start < b.end && b.start < a.end;
  const inside = (inner: Range, outer: Range): boolean => inner.start >= outer.start && inner.end <= outer.end;

  // One button per place, never two: of spans that overlap, one is kept before
  // the looks are worked out, so a hedge or a heading is only given up to the
  // term that is shown.
  const terms: Placed[] = [];
  const candidates = mergeExplanations(glossary, extra).map((term) => ({ term, heading: headings.some((range) => inside(term, range)) }));
  candidates.sort(
    (a, b) =>
      Number(b.heading) - Number(a.heading) ||
      SOURCE_RANK[a.term.source] - SOURCE_RANK[b.term.source] ||
      b.term.end - b.term.start - (a.term.end - a.term.start) ||
      a.term.start - b.term.start,
  );
  for (const { term } of candidates) {
    // A phrase the AI matched across a line break would become two buttons.
    if (term.source === "ai" && text.slice(term.start, term.end).includes("\n")) continue;
    if (!terms.some((other) => overlaps(term, other))) terms.push(term);
  }

  for (const term of terms) {
    const heading = headings.some((range) => inside(term, range));
    const careful = hedges.some((range) => overlaps(term, range));
    const value = term.source === "ai" ? term.text : (values.get(`${term.start}:${term.end}`) ?? term.text);
    const carried = translationsBySpan.get(`${term.start}:${term.end}`);
    spans.push({
      start: term.start,
      end: term.end,
      // A term inside a heading is placed first, so the heading only keeps the
      // text around it ("Status" becomes a term, ":" stays heading).
      rank: heading ? HEADING_RANK - 1 : TERM_RANK,
      segment: (part) => ({
        kind: "term",
        text: part,
        value,
        pack: term.pack,
        key: `${document.id}-${term.start}`,
        heading,
        careful,
        explain: term.explain,
        source: term.source,
        status: term.status,
        sources: term.sources,
        reviewedBy: term.reviewedBy,
        shortForm: term.shortForm,
        ...(carried?.translations === undefined ? {} : { translations: carried.translations }),
        ...(carried?.translationReviewed === undefined ? {} : { translationReviewed: carried.translationReviewed }),
      }),
    });
  }
  for (const range of hedges) {
    if (terms.some((term) => overlaps(term, range))) continue;
    spans.push({ ...range, rank: CAREFUL_RANK, segment: (part) => ({ kind: "careful", text: part }) });
  }
  for (const range of headings) {
    // The heading text not taken by a term inside it.
    const taken = terms.filter((term) => inside(term, range)).sort((a, b) => a.start - b.start);
    let cursor = range.start;
    for (const term of taken) {
      if (term.start > cursor) spans.push({ start: cursor, end: term.start, rank: HEADING_RANK, segment: (part) => ({ kind: "heading", text: part }) });
      cursor = Math.max(cursor, term.end);
    }
    if (cursor < range.end) spans.push({ start: cursor, end: range.end, rank: HEADING_RANK, segment: (part) => ({ kind: "heading", text: part }) });
  }

  const chosen: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.rank - b.rank || a.start - b.start)) {
    if (chosen.some((other) => span.start < other.end && other.start < span.end)) continue;
    chosen.push(span);
  }
  chosen.sort((a, b) => a.start - b.start);

  const paragraphs: Paragraph[] = [];
  let offset = 0;
  text.split("\n").forEach((line, lineIndex) => {
    const lineEnd = offset + line.length;
    const segments: Segment[] = [];
    let cursor = offset;
    for (const span of chosen) {
      if (span.end <= offset || span.start >= lineEnd) continue;
      const start = Math.max(span.start, offset);
      const end = Math.min(span.end, lineEnd);
      if (start > cursor) segments.push({ kind: "plain", text: text.slice(cursor, start) });
      segments.push(span.segment(text.slice(start, end)));
      cursor = end;
    }
    if (cursor < lineEnd) segments.push({ kind: "plain", text: text.slice(cursor, lineEnd) });
    if (segments.some((segment) => segment.text.trim() !== "")) {
      paragraphs.push({ key: `${document.id}-p${lineIndex}`, segments });
    }
    offset = lineEnd + 1;
  });
  return paragraphs;
}

/**
 * What the counts line says after the AI has read a note: the words it
 * explained that are on the screen, and every other answer it gave. The two add
 * up to all its answers, so nothing it said goes uncounted.
 */
export const aiCounts = (paragraphs: readonly Paragraph[], answers: number): { explained: number; hidden: number } => {
  const shown = new Set<string>();
  for (const paragraph of paragraphs) {
    for (const segment of paragraph.segments) {
      if (segment.kind === "term" && segment.source === "ai") shown.add(segment.key);
    }
  }
  return { explained: shown.size, hidden: Math.max(0, answers - shown.size) };
};

/**
 * The words the glossary cannot explain, less those an AI span on the note
 * explains: a word inside an AI phrase counts as explained by it. Words are
 * compared whole and without regard to case.
 */
export const unexplainedAfterAi = (unknown: readonly string[], paragraphs: readonly Paragraph[]): string[] => {
  const explained = new Set<string>();
  for (const paragraph of paragraphs) {
    for (const segment of paragraph.segments) {
      if (segment.kind !== "term" || segment.source !== "ai") continue;
      for (const word of segment.text.match(/\p{L}+/gu) ?? []) explained.add(word.toLowerCase());
    }
  }
  return unknown.filter((word) => !explained.has(word.toLowerCase()));
};

/**
 * How many different words on the note the glossary already explains: a word
 * that appears twice is one word, and a word the AI explained or one with no
 * explanation is not counted.
 */
export const knownTermCount = (paragraphs: readonly Paragraph[]): number => {
  const known = new Set<string>();
  for (const paragraph of paragraphs) {
    for (const segment of paragraph.segments) {
      if (segment.kind !== "term" || segment.source === "ai" || segment.explain.trim() === "") continue;
      known.add(`${segment.pack ?? ""}:${segment.value.toLowerCase()}`);
    }
  }
  return known.size;
};
