import { AnnotationKindSchema } from "./model";
import type { Annotation, AnnotationKind, Pack, Sentence, SourceDocument } from "./model";
import { aboutReader, type AboutOf } from "./lang/sv/about";
import { findWords, svWords, type WordMatch } from "./lang/sv/lexicon";

// Kinds are ordered as in the schema, so annotations that start at the same
// offset come out in a stable, documented order.
const KIND_ORDER: readonly AnnotationKind[] = AnnotationKindSchema.options;

const kindRank = (kind: AnnotationKind): number => KIND_ORDER.indexOf(kind);

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The same whole-word guard the word lexicon uses, so "hand" cannot match
// inside "handled" and "L1" cannot match inside "L10".
const guarded = (source: string, flags: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, flags);

const DATE_SOURCE = "(?<![\\p{N}])\\d{4}-\\d{2}(?:-\\d{2})?(?![\\p{N}])";
// A number with letters in front is a code such as L1 or Th12, not a value. A
// unit right after it, as in 500mg, is still a value.
const NUMBER_SOURCE = "(?<![\\p{L}\\p{N}])\\d+(?:[.,]\\d+)?(?![\\p{N}])";

// The abbreviations are matched only for the region side; they are not added
// to svWords, so they never become side annotations of their own.
const LEFT_ABBREVIATION = guarded("vä", "giu");
const RIGHT_ABBREVIATION = guarded("hö", "giu");

const SIDED_REGIONS = new Set(["arm", "hip", "leg"]);

// Where a clause ends, for a side. A comma or a point inside a number does not
// end one, and neither does a colon: "Rtg vänster höft: måttlig coxartros".
const CLAUSE_END = new RegExp(
  `(?<!\\p{N})[,.]|[,.](?!\\p{N})|[;?!]|${guarded("och|men|dock|samt|medan|resp", "").source}`,
  "giu",
);

// The point in "vä. knä" and "p.g.a." belongs to the word, unless a new sentence
// begins after it: the splitter keeps "Vänster lunga u.a. Knät svullet." as one.
const SHORTENED_WORD = new RegExp(`${guarded("vä|hö|dx|sin|\\p{L}", "").source}\\.`, "giu");
const NEW_SENTENCE = /^\s+[\p{Lu}\p{N}]/u;

type Span = { start: number; end: number };

type Side = Span & { text: string; value: string };

// A place word before it has been given a side: "knä" is a leg.
type Place = Span & { value: string; pack: string };

const overlaps = (span: Span, spans: readonly Span[]): boolean =>
  spans.some((other) => span.start < other.end && other.start < span.end);

const collect = (regex: RegExp, text: string): Span[] => {
  const spans: Span[] = [];
  for (const match of text.matchAll(regex)) {
    if (match.index === undefined) continue;
    spans.push({ start: match.index, end: match.index + match[0].length });
  }
  return spans;
};

const between = (span: Span, one: Span, other: Span): boolean =>
  one.start < other.start
    ? one.end <= span.start && span.end <= other.start
    : other.end <= span.start && span.end <= one.start;

const collectSides = (text: string, words: readonly WordMatch[]): Side[] => [
  ...words.flatMap(({ kind, start, end, text: word, canonical }): Side[] =>
    kind === "side" && canonical !== null ? [{ start, end, text: word, value: canonical }] : [],
  ),
  ...collect(LEFT_ABBREVIATION, text).map((span): Side => ({ ...span, text: "vä", value: "vänster" })),
  ...collect(RIGHT_ABBREVIATION, text).map((span): Side => ({ ...span, text: "hö", value: "höger" })),
];

const collectPlaces = (text: string, packs: readonly Pack[]): Place[] =>
  packs.flatMap((pack) =>
    pack.lexicon.flatMap(({ pattern, value }) =>
      collect(guarded(pattern, "giu"), text).map((span): Place => ({ ...span, value, pack: pack.id })),
    ),
  );

// A place word that is also a first name. It is read as the name only where the
// sentence shows a person: after "med", "hos" or a word for a relative
// ("Pratat med Axel", "sonen Axel"), before a surname ("Axel Berg") or before an
// age ("Axel, 7 år"), and never with a side after it ("problem med Axel hö").
// Everywhere else it is the place, since a name
// read as the shoulder lights one place too many, while a shoulder read as a
// name would hide a finding: "Röntgen Axel hö: fraktur", "Luxation Axel hö".
const NAMES: ReadonlySet<string> = new Set(["Axel"]);
const PERSON_BEFORE =
  /(?<![\p{L}\p{N}])(?:med|hos|sonen|son|sonson|dottern|bror|brodern|lillebror|storebror|maken|make|mannen|sambon|pappa|barnet|pojken|kompisen|vännen|heter)[ \t\u00a0]+$/iu;
const SURNAME_AFTER = /^[ \t\u00a0]+(?!(?:Hö|Vä|Höger|Vänster|Dx|Sin)(?![\p{L}\p{N}]))\p{Lu}\p{Ll}+/u;
const AGE_AFTER = /^,?[ \t\u00a0]+\d{1,3}[ \t\u00a0]+år(?![\p{L}\p{N}])/u;
const SIDE_AFTER = /^[ \t\u00a0]+(?:höger|vänster|hö|vä|dx|sin)(?![\p{L}\p{N}])/iu;

const isName = (text: string, place: Span): boolean => {
  if (!NAMES.has(text.slice(place.start, place.end))) return false;
  const after = text.slice(place.end);
  if (SIDE_AFTER.test(after)) return false;
  return PERSON_BEFORE.test(text.slice(0, place.start)) || SURNAME_AFTER.test(after) || AGE_AFTER.test(after);
};

// The Latin "sin" (left) stands right after its place or after "et": "knä sin",
// "axel dx et sin". Anywhere else it is the pronoun: "sin högra axel", "med sin
// mamma".
const realSides = (text: string, sides: readonly Side[], places: readonly Place[]): Side[] =>
  sides.filter((side) => {
    if (side.text.toLowerCase() !== "sin") return true;
    const before = text.slice(0, side.start).trimEnd();
    return places.some((place) => place.end === before.length) || /(?<!\p{L})et$/iu.test(before);
  });

// "Sin" before a place is "his" or "her", and "högre" is "higher".
const isAnotherWord = (side: Side, place: Span): boolean =>
  side.text === "högre" || (side.text === "sin" && side.start < place.start);

/**
 * Reads the side of a place. A place keeps its plain value, which is both sides,
 * unless one side stands in its own clause with no other sided place between. In
 * a sentence of two sides a side can belong to a place it does not stand beside
 * ("vänster knä svullet, ibland även höger"), so there each side must stand right
 * before a place, and only that place gets it.
 */
const regionReader = (text: string, sides: readonly Side[], places: readonly Place[]): ((place: Place) => string) => {
  const points = collect(SHORTENED_WORD, text).filter(({ end }) => !NEW_SENTENCE.test(text.slice(end)));
  const shortened = new Set(points.map(({ end }) => end));
  const clauseEnds = collect(CLAUSE_END, text).filter(({ end }) => !shortened.has(end));
  const sidedPlaces = places.filter(({ value }) => SIDED_REGIONS.has(value));
  const isRightBefore = (side: Side, place: Place): boolean =>
    side.end <= place.start && text.slice(side.end, place.start).trim() === "" && !isAnotherWord(side, place);

  const isOneSided = new Set(sides.map(({ value }) => value)).size === 1;
  const isPaired = sides.every((side) => places.some((place) => isRightBefore(side, place)));

  return (place) => {
    if (!SIDED_REGIONS.has(place.value)) return place.value;
    const near = sides.filter((side) => !clauseEnds.some((end) => between(end, side, place)));
    const [side, ...rest] = [...new Set(near.map(({ value }) => value))];
    // No side, both sides named, or "båda": never guess.
    if (side === undefined || side === "båda" || rest.length > 0) return place.value;

    const isItsOwn = near.some(
      (word) =>
        !isAnotherWord(word, place) &&
        (isOneSided || (isPaired && isRightBefore(word, place))) &&
        !sidedPlaces.some((other) => other.value !== place.value && between(other, word, place)),
    );
    return isItsOwn ? `${place.value}-${side === "vänster" ? "left" : "right"}` : place.value;
  };
};

// "Inga misstänkta förkalkningar" and "temporalisarterit inte sannolik" say the
// care team does not believe it: no doubt to read carefully or to ask about. A
// denial counts only in the same clause, and "kan ej uteslutas" stays a doubt.
const DENIABLE_DOUBT = /^(?:misstänk\p{L}*|sannolik\p{L}*)$/iu;
const DENIAL = /^(?:ingen|inga|inget|ej|inte|icke|utan)$/iu;
// CLAUSE_END without its global flag, so a test keeps no position.
const CLAUSE_BREAK = new RegExp(CLAUSE_END.source, "iu");

const isDoubtDenied = (text: string, word: WordMatch, words: readonly WordMatch[]): boolean =>
  word.kind === "hedge" &&
  DENIABLE_DOUBT.test(word.text) &&
  words.some(
    (denial) =>
      denial.kind === "negation" &&
      DENIAL.test(denial.text) &&
      denial.end <= word.start &&
      !CLAUSE_BREAK.test(text.slice(denial.end, word.start)),
  );

type TermCandidate = { start: number; end: number; length: number; value: string; pack: string };

const collectTerms = (text: string, packs: readonly Pack[]): TermCandidate[] => {
  const candidates: TermCandidate[] = [];
  for (const pack of packs) {
    const flags = pack.caseSensitive === true ? "gu" : "giu";
    for (const term of pack.terms) {
      for (const phrase of [term.term, ...term.aliases]) {
        if (phrase === "") continue;
        const regex = guarded(escapeRegExp(phrase), flags);
        for (const match of text.matchAll(regex)) {
          if (match.index === undefined) continue;
          candidates.push({
            start: match.index,
            end: match.index + match[0].length,
            length: phrase.length,
            value: term.term,
            pack: pack.id,
          });
        }
      }
    }
  }
  // Longer phrases win, and a stable sort keeps pack and term order for ties.
  return candidates.sort((a, b) => b.length - a.length);
};

// The packs' own place words as one pattern. An alternation binds weakest of
// all, so an entry with alternatives of its own needs no group.
const placePatternOf = (packs: readonly Pack[]): string =>
  packs
    .flatMap((pack) => pack.lexicon)
    .map(({ pattern }) => pattern)
    .join("|");

const annotateSentence = (sentence: Sentence, packs: readonly Pack[], aboutOf: AboutOf): Annotation[] => {
  const annotations: Annotation[] = [];

  // Only a place or a term is about anyone. A mention about the person has no
  // `about` key at all, not an undefined one, so the stored folder looks the
  // same for it as before.
  const add = (kind: AnnotationKind, start: number, end: number, value: string | null, pack: string): void => {
    const about = kind === "term" || kind === "region" ? aboutOf(start, end) : null;
    annotations.push({
      kind,
      sentenceId: sentence.id,
      start,
      end,
      text: sentence.text.slice(start, end),
      value,
      pack,
      ...(about === null ? {} : { about }),
    });
  };

  const words = findWords(sentence.text, svWords);
  for (const word of words) {
    if (isDoubtDenied(sentence.text, word, words)) continue;
    add(word.kind, word.start, word.end, word.canonical, "sv");
  }

  const dates = collect(new RegExp(DATE_SOURCE, "gu"), sentence.text);
  for (const span of dates) {
    add("date", span.start, span.end, sentence.text.slice(span.start, span.end), "sv");
  }

  for (const span of collect(new RegExp(NUMBER_SOURCE, "gu"), sentence.text)) {
    if (overlaps(span, dates)) continue;
    const value = sentence.text.slice(span.start, span.end).replace(/,/g, ".");
    add("number", span.start, span.end, value, "sv");
  }

  const acceptedTerms: Span[] = [];
  for (const candidate of collectTerms(sentence.text, packs)) {
    if (overlaps(candidate, acceptedTerms)) continue;
    acceptedTerms.push({ start: candidate.start, end: candidate.end });
    add("term", candidate.start, candidate.end, candidate.value, candidate.pack);
  }

  const places = collectPlaces(sentence.text, packs).filter((place) => !isName(sentence.text, place));
  const sides = realSides(sentence.text, collectSides(sentence.text, words), places);
  const regionOf = regionReader(sentence.text, sides, places);
  for (const place of places) add("region", place.start, place.end, regionOf(place), place.pack);

  return annotations.sort((a, b) => a.start - b.start || kindRank(a.kind) - kindRank(b.kind));
};

/**
 * Annotates sentences deterministically. Offsets point into each sentence's
 * own text, so the view can highlight the original casing without re-reading.
 * `documents` give the text around each sentence; a sentence of a document
 * that is not among them has unknown neighbours, so a relative stays lit.
 */
export function annotate(sentences: Sentence[], packs: Pack[], documents: readonly SourceDocument[] = []): Annotation[] {
  const readAbout = aboutReader(placePatternOf(packs));
  const texts = new Map(documents.map(({ id, text }) => [id, text]));
  return sentences.flatMap((sentence) => {
    const text = texts.get(sentence.documentId);
    const around = text === undefined ? null : { before: text.slice(0, sentence.start), after: text.slice(sentence.end) };
    return annotateSentence(sentence, packs, readAbout(sentence.text, around));
  });
}
