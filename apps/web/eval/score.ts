import {
  buildFolderData,
  importPasted,
  unknownTerms,
  type Annotation,
  type GlossaryStatus,
  type Pack,
  type Question,
  type Sentence,
  type SourceDocument,
} from "@paraeus/core";
import { REGION_ORDER } from "../src/body/places";
import { noteParagraphs } from "../src/model/noteText";

// A made-up note the app was not built around, written and labelled by models:
// the hard words it holds, the findings about the patient, the other mentions
// of a place, and the uncertain phrases the same note settles. The scorer reads the note
// through the same web pipeline a reader does, never through a shortcut, so a
// word only counts as explained when it is actually shown with an explanation.
//
// A label that matches nothing would count as a success: a question that is
// never asked, a relative's place that never lights. So every label is placed
// in the note before anything is counted, and one that cannot be placed throws.

export type Finding = { quote: string; place: string | null };
export type OtherMention = { quote: string; place: string; about: "relative" | "negated" | "normal" | "care-unit" };
export type LabelledNote = { id: string; type: string; text: string; hardWords: string[]; findings: Finding[]; others: OtherMention[]; settled: string[] };
export type Score = {
  words: number;
  explained: number;
  byStatus: Record<GlossaryStatus, number>;
  byPack: Record<string, number>;
  listed: number;
  silent: number;
  silentWords: string[];
  listedTotal: number;
  listedHard: number;
  findings: number;
  hidden: string[];
  othersLit: number;
  othersLitQuotes: { id: string; quote: string; about: string }[];
  notesWithPlace: number;
  notesLit: number;
  placesTotal: number;
  placesLit: number;
  unlitPlaces: { id: string; place: string; quote: string }[];
  questions: number;
  questionsMarked: number;
  questionsOnSettled: { id: string; sentence: string; question: string }[];
};

const LABEL_PLACES: ReadonlySet<string> = new Set(REGION_ORDER);

const ABOUTS: ReadonlySet<string> = new Set<OtherMention["about"]>(["relative", "negated", "normal", "care-unit"]);

// Offsets are in the document's own text, so a quote and a place can be compared.
type Span = { documentId: string; start: number; end: number };

type RegionHit = Span & { value: string | null; sentence: Sentence };

type PlacedFinding = Finding & { span: Span };

type PlacedOther = OtherMention & { span: Span };

type PlacedLabels = {
  hard: ReadonlySet<string>;
  findings: PlacedFinding[];
  others: PlacedOther[];
  settledSentenceIds: ReadonlySet<string>;
};

// The first term segment of a lower-case text. A later copy in the same note
// does not replace it: the reader met that status and pack first.
type ShownTerm = { status: GlossaryStatus | null; pack: string | null };

type Reading = PlacedLabels & {
  note: LabelledNote;
  sentenceById: ReadonlyMap<string, Sentence>;
  questions: Question[];
  terms: ReadonlyMap<string, ShownTerm>;
  unknown: ReadonlySet<string>;
  // The places the note lights, and the ones the app dims because they are
  // about a relative or a ward.
  regions: RegionHit[];
  dimmed: RegionHit[];
};

const overlaps = (a: Span, b: Span): boolean =>
  a.documentId === b.documentId && a.start < b.end && b.start < a.end;

// Every place the quote stands in the note, one offset at a time so that
// overlapping occurrences count too. Each document is searched by itself: a
// quote that runs from one document into the next is in neither.
const locate = (documents: readonly SourceDocument[], quote: string): Span[] => {
  const spans: Span[] = [];
  for (const document of documents) {
    let at = document.text.indexOf(quote);
    while (at !== -1) {
      spans.push({ documentId: document.id, start: at, end: at + quote.length });
      at = document.text.indexOf(quote, at + 1);
    }
  }
  return spans;
};

const placeLabels = (
  note: LabelledNote,
  documents: readonly SourceDocument[],
  sentences: readonly Sentence[],
): PlacedLabels => {
  const problem = (kind: string, label: string, what: string): Error =>
    new Error(`Note ${note.id}: the ${kind} "${label}" ${what}.`);

  const occurrences = (kind: string, label: string): Span[] => {
    // Checked first, because an empty text is found at every offset.
    if (label.trim() === "") throw problem(kind, label, "is empty");
    const spans = locate(documents, label);
    if (spans.length === 0) throw problem(kind, label, "is not in the note");
    return spans;
  };

  // A hard word may stand in the note many times; a quote points at one place.
  const placeQuote = (kind: string, quote: string): Span => {
    const [span, ...rest] = occurrences(kind, quote);
    if (span === undefined || rest.length > 0) throw problem(kind, quote, "occurs more than once in the note");
    return span;
  };

  const checkPlace = (kind: string, quote: string, place: string): void => {
    if (!LABEL_PLACES.has(place)) throw problem(kind, quote, `has the place "${place}", which is not a place on the body`);
  };

  const hard = new Set<string>();
  for (const word of note.hardWords) {
    occurrences("hard word", word);
    if (word.trim() !== word) throw problem("hard word", word, "has space around it");
    hard.add(word.toLowerCase());
  }

  const findings = note.findings.map((finding): PlacedFinding => {
    const span = placeQuote("finding quote", finding.quote);
    if (finding.place !== null) checkPlace("finding quote", finding.quote, finding.place);
    return { ...finding, span };
  });

  const others = note.others.map((other): PlacedOther => {
    const span = placeQuote("other quote", other.quote);
    checkPlace("other quote", other.quote, other.place);
    if (!ABOUTS.has(other.about)) throw problem("other quote", other.quote, `has the about "${other.about}", which is not one the labels have`);
    return { ...other, span };
  });

  const settledSentenceIds = new Set<string>();
  for (const label of note.settled) {
    const span = placeQuote("settled label", label);
    const sentence = sentences.find(
      (candidate) =>
        candidate.documentId === span.documentId && candidate.start <= span.start && span.end <= candidate.end,
    );
    if (sentence === undefined) throw problem("settled label", label, "is not inside one single sentence");
    settledSentenceIds.add(sentence.id);
  }

  return { hard, findings, others, settledSentenceIds };
};

const groupBySentence = (annotations: readonly Annotation[]): Map<string, Annotation[]> => {
  const grouped = new Map<string, Annotation[]>();
  for (const annotation of annotations) {
    const list = grouped.get(annotation.sentenceId);
    if (list === undefined) {
      grouped.set(annotation.sentenceId, [annotation]);
    } else {
      list.push(annotation);
    }
  }
  return grouped;
};

const readNote = (note: LabelledNote, packs: readonly Pack[]): Reading => {
  // A pasted note may carry more than one 1177 label; the importer already
  // splits those, so every document it returns belongs to this note.
  const documents = importPasted(note.text, "note.txt");
  // buildFolderData takes a mutable list, while the scorer's own contract is
  // readonly; copying keeps the caller's array untouched.
  const data = buildFolderData(documents, [...packs]);
  const labels = placeLabels(note, documents, data.sentences);
  const bySentence = groupBySentence(data.annotations);

  // The reader sees headings as terms only when the glossary explains them.
  // noteParagraphs is the one place that knows how that looks, so the scorer
  // asks it instead of guessing from the pack's term list.
  const terms = new Map<string, ShownTerm>();
  for (const document of documents) {
    for (const paragraph of noteParagraphs(document, data.sentences, bySentence, packs)) {
      for (const segment of paragraph.segments) {
        if (segment.kind !== "term") continue;
        const text = segment.text.toLowerCase();
        if (!terms.has(text)) terms.set(text, { status: segment.status, pack: segment.pack });
      }
    }
  }

  const sentenceById = new Map<string, Sentence>(
    data.sentences.map((sentence): [string, Sentence] => [sentence.id, sentence]),
  );

  // Annotation offsets are relative to their sentence; turning them into
  // document offsets once lets a quote be placed in the note and compared with
  // the places named inside it.
  const regions: RegionHit[] = [];
  const dimmed: RegionHit[] = [];
  for (const annotation of data.annotations) {
    if (annotation.kind !== "region") continue;
    const sentence = sentenceById.get(annotation.sentenceId);
    if (sentence === undefined) continue;
    (annotation.about === undefined ? regions : dimmed).push({
      documentId: sentence.documentId,
      start: sentence.start + annotation.start,
      end: sentence.start + annotation.end,
      value: annotation.value,
      sentence,
    });
  }

  return {
    ...labels,
    note,
    sentenceById,
    questions: data.questions,
    terms,
    // unknownTerms keeps the original casing, which is right for display but
    // would make one word count twice ("DT" and "dt"), so the count uses the
    // same lower-case form as the hard words.
    unknown: new Set(unknownTerms(data.sentences, data.annotations).map((word) => word.toLowerCase())),
    regions,
    dimmed,
  };
};

// The notes that list the word as hard are the ones a person would read it in,
// so they alone decide whether it is explained or listed. What another note
// shows does not help the reader of this one.
const holdersOf = (word: string, readings: readonly Reading[]): Reading[] =>
  readings.filter((reading) => reading.hard.has(word));

const isExplained = (word: string, readings: readonly Reading[]): boolean =>
  holdersOf(word, readings).every((reading) => reading.terms.has(word));

const LETTER_RUNS = /\p{L}+/gu;

const LONG_TOKEN = 4;

const letterTokens = (word: string): string[] => word.match(LETTER_RUNS) ?? [];

// unknownTerms works on letter tokens, so it can never give a phrase whole. A
// phrase counts when all its long tokens are listed, because one token of it
// tells the reader too little; the short ones ("I-II", "av") carry no meaning
// of their own unless the phrase has nothing else.
const listsWord = (word: string, unknown: ReadonlySet<string>): boolean => {
  const tokens = letterTokens(word);
  if (tokens.length < 2) return unknown.has(word);
  const long = tokens.filter((token) => token.length >= LONG_TOKEN);
  return (long.length > 0 ? long : tokens).every((token) => unknown.has(token));
};

const isListed = (word: string, readings: readonly Reading[]): boolean =>
  holdersOf(word, readings).every((reading) => listsWord(word, reading.unknown));

const emptyStatus = (): Record<GlossaryStatus, number> => ({
  ai_draft: 0,
  source_checked: 0,
  clinician_reviewed: 0,
  needs_recheck: 0,
});

// Explained is not checked. A word the reader sees counts once, from the first
// note that lists it. No status or no pack means it was shown, and nothing more.
const countExplained = (
  words: readonly string[],
  readings: readonly Reading[],
  packs: readonly Pack[],
): Pick<Score, "byStatus" | "byPack"> => {
  const byStatus = emptyStatus();
  const byPack: Record<string, number> = {};
  for (const pack of packs) {
    if (byPack[pack.id] === undefined) byPack[pack.id] = 0;
  }
  for (const word of words) {
    if (!isExplained(word, readings)) continue;
    const hit = holdersOf(word, readings)[0]?.terms.get(word);
    if (hit === undefined || hit.status === null || hit.pack === null) continue;
    byStatus[hit.status] = (byStatus[hit.status] ?? 0) + 1;
    byPack[hit.pack] = (byPack[hit.pack] ?? 0) + 1;
  }
  return { byStatus, byPack };
};

const percent = (count: number, words: number): string => ((100 * count) / words).toFixed(2);

/**
 * Shares of the hard words, with two decimals. Checked is source_checked plus
 * clinician_reviewed, and reviewed is clinician_reviewed alone. The short line
 * is the same total once short forms are added. A run with no hard words is refused.
 */
export const statusLines = (shipped: Score, withShort: Score): [string, string] => {
  if (shipped.words === 0) throw new Error("The run measured no hard words.");
  const checked = (shipped.byStatus.source_checked ?? 0) + (shipped.byStatus.clinician_reviewed ?? 0);
  const reviewed = shipped.byStatus.clinician_reviewed ?? 0;
  const total = percent(shipped.explained, shipped.words);
  return [
    `STATUS_SCORE total=${total} checked=${percent(checked, shipped.words)} reviewed=${percent(reviewed, shipped.words)} words=${shipped.words}`,
    `STATUS_SCORE_SHORT total=${percent(withShort.explained, withShort.words)}`,
  ];
};

// A label without a side ("leg") is met by either side, since the note may say
// which one. A label with a side is only met by that side.
const meetsPlace = (value: string | null, place: string): boolean =>
  value === place || value === `${place}-left` || value === `${place}-right`;

// The place has to be named in the finding's own quote. Anywhere in the
// sentence is not enough: in "Obehag centralt, far hade hjärtinfarkt." the
// father's heart would otherwise count as the patient's own chest.
const findingIsLit = (finding: PlacedFinding, place: string, regions: readonly RegionHit[]): boolean =>
  regions.some((region) => meetsPlace(region.value, place) && overlaps(region, finding.span));

type PlacePair = { id: string; place: string; quote: string; lit: boolean };

// One entry per place a note's findings name. The body shows a place once per
// note, so any of its findings can light it.
const placePairsOf = (reading: Reading): PlacePair[] => {
  const pairs = new Map<string, PlacePair>();
  for (const finding of reading.findings) {
    const { place, quote } = finding;
    if (place === null) continue;
    const lit = findingIsLit(finding, place, reading.regions);
    const pair = pairs.get(place);
    pairs.set(
      place,
      pair === undefined ? { id: reading.note.id, place, quote, lit } : { ...pair, lit: pair.lit || lit },
    );
  }
  return [...pairs.values()];
};

// Whatever place lights up, it is the wrong body, so the value is not compared.
const litOthersOf = (reading: Reading): Score["othersLitQuotes"] =>
  reading.others
    .filter((other) => reading.regions.some((region) => overlaps(region, other.span)))
    .map((other) => ({ id: reading.note.id, quote: other.quote, about: other.about }));

// The place word may stand outside the quote, so the whole sentence is asked: is
// the finding's place dimmed there, with nothing left that lights it? A quote
// that runs through several sentences is hidden when one of them hides it.
const isHidden = ({ place, span }: PlacedFinding, { regions, dimmed }: Reading): boolean =>
  place !== null &&
  dimmed.some(
    ({ value, sentence }) =>
      meetsPlace(value, place) &&
      overlaps(sentence, span) &&
      !regions.some((lit) => lit.sentence.id === sentence.id && meetsPlace(lit.value, place)),
  );

const hiddenOf = (reading: Reading): string[] =>
  reading.findings.filter((finding) => isHidden(finding, reading)).map((finding) => finding.quote);

// A question marked as maybe answered says so itself, so it is not a wrong one.
const settledQuestionsOf = (reading: Reading): Score["questionsOnSettled"] =>
  reading.questions.flatMap((question) => {
    const sentence = reading.sentenceById.get(question.sentenceId);
    if (question.answeredBy !== null || sentence === undefined || !reading.settledSentenceIds.has(sentence.id)) return [];
    return [{ id: reading.note.id, sentence: sentence.text, question: question.text }];
  });

/**
 * Scores a set of labelled notes: how much of their hard vocabulary the reader
 * explains, what it lists as unknown, and whether it wrongly ties findings and
 * other mentions to a place. Throws on a label that is not in its note. Pure in
 * its inputs; the pack list is whatever the app ships.
 */
export const scoreNotes = (notes: readonly LabelledNote[], packs: readonly Pack[]): Score => {
  const readings = notes.map((note) => readNote(note, packs));
  const words = [...new Set(readings.flatMap((reading) => [...reading.hard]))];
  const counted = countExplained(words, readings, packs);

  const unexplained = words.filter((word) => !isExplained(word, readings));
  const silentWords = unexplained.filter((word) => !isListed(word, readings));

  // Every word unknownTerms gave, across notes, is one entry. The hard words
  // among them show how much of the gap sits in the labelled vocabulary.
  const allListed = new Set(readings.flatMap((reading) => [...reading.unknown]));
  const hardSet = new Set(words);

  const pairsByNote = readings.map(placePairsOf).filter((pairs) => pairs.length > 0);
  const pairs = pairsByNote.flat();
  const othersLitQuotes = readings.flatMap(litOthersOf);

  return {
    words: words.length,
    explained: words.length - unexplained.length,
    byStatus: counted.byStatus,
    byPack: counted.byPack,
    listed: unexplained.length - silentWords.length,
    silent: silentWords.length,
    silentWords,
    listedTotal: allListed.size,
    listedHard: [...allListed].filter((word) => hardSet.has(word)).length,
    findings: notes.reduce((total, note) => total + note.findings.length, 0),
    // The gate that outranks every other number: it has to be empty.
    hidden: readings.flatMap(hiddenOf),
    othersLit: othersLitQuotes.length,
    othersLitQuotes,
    notesWithPlace: pairsByNote.length,
    notesLit: pairsByNote.filter((own) => own.every((pair) => pair.lit)).length,
    placesTotal: pairs.length,
    placesLit: pairs.filter((pair) => pair.lit).length,
    unlitPlaces: pairs
      .filter((pair) => !pair.lit)
      .map(({ id, place, quote }) => ({ id, place, quote })),
    // Printed so that a change that removes every question cannot look like
    // one that removed only the settled ones.
    questions: readings.reduce((total, reading) => total + reading.questions.length, 0),
    questionsMarked: readings.flatMap(({ questions }) => questions.filter(({ answeredBy }) => answeredBy !== null)).length,
    questionsOnSettled: readings.flatMap(settledQuestionsOf),
  };
};
