import { svHeadings } from "./lang/sv/headings";
import { QuestionSchema } from "./model";
import type { Annotation, Question, Sentence, SourceDocument } from "./model";
import { unknownTerms } from "./unknown";

// Only words that actually compare with an earlier examination open a question.
// "ny" and "tidigare" alone say nothing about what changed.
const COMPARISON = /^(?:oförändrad\p{L}*|jämfört med|föregående|progress\p{L}*|likadan\p{L}*|samma som)$/u;

// Words that say a finding is the same as before. The question then is whether
// it needs following up, since "what changed?" is already answered.
const UNCHANGED = /^(?:oförändrad\p{L}*|likadan\p{L}*|samma som)$/u;

// Hedges that usually belong to planning ("eventuell remiss", "kan vara bra att
// ...") rather than to a finding, so they would make odd questions.
const PLANNING_HEDGE = /^(?:eventuell\p{L}*|ev\.?|kan vara)$/u;

// Hedges that announce a check as often as they doubt a finding ("kontroll av
// blodtryck", "har du frågor?"). The sentence still counts as uncertain, but they
// open no question.
const ANNOUNCING_HEDGE = /^(?:obs|frågeställning\p{L}*|kontroll av|\?+)$/u;

const opensQuestion = ({ kind, text }: Annotation): boolean =>
  kind === "hedge" && !PLANNING_HEDGE.test(text.toLowerCase()) && !ANNOUNCING_HEDGE.test(text.toLowerCase());

// A hedge that can be about anything ("oklart fokus"). It opens a question where
// there would be none, and never takes the place of a plainer one.
const WIDER_HEDGE = /^oklar\p{L}*$/u;

const isWider = ({ text }: Annotation): boolean => WIDER_HEDGE.test(text.toLowerCase());

const MAX_QUESTIONS = 3;

type Span = { start: number; end: number };

// What a question quotes, the word in it that opened the question, and the
// finding it asks about.
type Quote = { opener: Annotation; span: Span; finding: string | null };

type Read = { sentence: Sentence; annotations: readonly Annotation[] };

const slice = (text: string, { start, end }: Span): string => text.slice(start, end);

const overlaps = (a: Span, b: Span): boolean => a.start < b.end && b.start < a.end;

const inside = (inner: Span, outer: Span): boolean => outer.start <= inner.start && inner.end <= outer.end;

const trimmed = (text: string, span: Span): Span => {
  const raw = slice(text, span);
  const start = span.start + (raw.length - raw.trimStart().length);
  return { start, end: start + raw.trim().length };
};

const phraseOf = (text: string, span: Span): Span => {
  const { start, end } = trimmed(text, span);
  return text[end - 1] === "." && end > start ? { start, end: end - 1 } : { start, end };
};

const isDigit = (char: string | undefined): boolean =>
  char !== undefined && char >= "0" && char <= "9";

// A comma, semicolon or colon ends a clause, but a decimal comma ("13,2") and a
// clock colon ("10:30") belong to the value they sit in, so cutting there would
// misquote the record. A colon also needs whitespace (or the end) after it, so
// "DT ländrygg: Lätt" ends a clause while "10:30" does not.
const endsClause = (text: string, index: number): boolean => {
  const char = text[index];
  if (char !== "," && char !== ";" && char !== ":") return false;
  if (isDigit(text[index - 1]) && isDigit(text[index + 1])) return false;
  if (char !== ":") return true;
  const next = text[index + 1];
  return next === undefined || /\s/u.test(next);
};

const clauseAt = (text: string, index: number): Span => {
  let start = index;
  while (start > 0 && !endsClause(text, start - 1)) start -= 1;
  let end = index;
  while (end < text.length && !endsClause(text, end)) end += 1;
  return { start, end };
};

// A label without digits and with whitespace after the colon ("Rtg vänster
// höft: ..."). The digit guard keeps "kl 10:30" from looking like a label, and
// the length cap keeps a sentence from losing its whole first half.
const HEADING = /^[^\d:]{1,40}:\s+/u;

// The clause a hedge belongs to: a clause boundary ends it before and after. A
// clause that is only the hedge ("Pneumoni, sannolikt") would drop the finding,
// so it falls back to the whole sentence. A short quote is one a person can read
// aloud in the room.
const clauseAround = (text: string, hedge: Annotation): Span => {
  const span = phraseOf(text, clauseAt(text, hedge.start));
  const clause = slice(text, span);
  // Empty, the hedge alone, or barely more than the hedge: quote the sentence.
  if (clause === "" || clause.toLowerCase() === hedge.text.toLowerCase() || clause.length < hedge.text.length + 3) {
    return phraseOf(text, { start: 0, end: text.length });
  }
  return span;
};

// A comparison sentence without its heading ("Rtg vänster höft: ..."); the
// question links to the note, so the heading is not lost. A colon that closes
// the sentence ("... undersökning:") is not part of the quote either.
const withoutHeading = (text: string): Span => {
  const heading = HEADING.exec(text);
  const phrase = phraseOf(text, { start: heading === null ? 0 : heading[0].length, end: text.length });
  return text[phrase.end - 1] === ":" && phrase.end > phrase.start
    ? trimmed(text, { start: phrase.start, end: phrase.end - 1 })
    : phrase;
};

// The question alone, without the quote. A note shows it under its own text,
// and the list shows the quote apart, so each says it once.
const ASKS = {
  hedge: "Är det bekräftat, uteslutet eller fortfarande osäkert?",
  unchanged: "Behöver det följas upp igen, och i så fall när?",
  changed: "Vad har ändrats sedan förra undersökningen, och vad betyder det?",
} as const;

// The whole question as printed: the quote first, then what to ask about it.
const fullText = (phrase: string, ask: string): string => `Journalen skriver "${phrase}". ${ask}`;

const bySentenceId = (annotations: readonly Annotation[]): Map<string, Annotation[]> => {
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

const isTime = (pattern: RegExp) => (annotation: Annotation): boolean =>
  annotation.kind === "time" && pattern.test(annotation.text.toLowerCase());

const unexplainedIn = (quote: string, { sentence, annotations }: Read): string[] => {
  const unknown = new Set(unknownTerms([sentence], [...annotations]));
  const words: readonly string[] = quote.match(/\p{L}+/gu) ?? [];
  return [...new Set(words)].filter((word) => unknown.has(word));
};

const HEADINGS: ReadonlySet<string> = new Set(svHeadings.map((heading) => heading.toLowerCase()));

// The pack's own abbreviated sides. The annotator reads them only as the side of
// a place, so they carry no side annotation.
const SIDE_TERM = /^(?:hö|vä)$/iu;

// A term in a place ("handled") is where, and two findings can share it. But a
// disease can be named after its place ("lungemboli"), and the end of the word
// tells them apart.
const DISEASE_ENDING = /(?:infarkt|svikt|fel|sjukdom|cancer|tumör|inflammation|emboli|bråck|artros|artrit|fraktur|cysta)$/iu;

const isUncertainOrWhere = (term: Annotation, other: Annotation): boolean =>
  other.kind === "hedge" ||
  other.kind === "side" ||
  (other.kind === "region" && !DISEASE_ENDING.test(term.value ?? ""));

/** The last term in the span that is not an uncertain word, a heading, a side or a place. */
const findingIn = (span: Span, { annotations }: Read): string | null => {
  const finding = annotations
    .filter(
      (term) =>
        term.kind === "term" &&
        inside(term, span) &&
        !HEADINGS.has((term.value ?? "").toLowerCase()) &&
        !SIDE_TERM.test(term.text) &&
        !annotations.some((other) => overlaps(other, term) && isUncertainOrWhere(term, other)),
    )
    .at(-1);
  return finding?.value ?? null;
};

const CONCLUSIONS: ReadonlySet<string> = new Set(["Bedömning", "Slutsats", "Diagnos", "Sammanfattning", "Svar", "Utlåtande"]);

// The sender's question to the receiver, answered further down the same note:
// never an open question for the person.
const REFERRAL: ReadonlySet<string> = new Set(["Frågeställning", "Remissorsak"]);
const OPENS_WITH_REFERRAL = /^(?:Frågeställning|Remissorsak)[ \t\u00a0]*:/iu;

const isReferral = ({ section, text }: Sentence): boolean =>
  (section !== null && REFERRAL.has(section)) || OPENS_WITH_REFERRAL.test(text.trimStart());

// The first later sentence under a heading that concludes and that names the
// finding. Whether it settles the finding is for the reader to see, so this only
// marks the question and must never decide if it is asked, or in which place.
const answeredBy = (finding: string | null, read: Read, note: readonly Read[]): string | null => {
  if (finding === null) return null;
  const answer = note.find(
    ({ sentence, annotations }) =>
      sentence.index > read.sentence.index &&
      sentence.section !== null &&
      CONCLUSIONS.has(sentence.section) &&
      annotations.some(({ kind, value }) => kind === "term" && value === finding),
  );
  return answer?.sentence.id ?? null;
};

const questionFor = (read: Read, note: readonly Read[]): Question | null => {
  const { sentence, annotations } = read;
  if (isReferral(sentence)) return null;
  const asking = (
    { opener, span, finding }: Quote,
    template: Question["template"],
    ask: string,
  ): Question => {
    const phrase = slice(sentence.text, span);
    return {
      documentId: sentence.documentId,
      sentenceId: sentence.id,
      template,
      text: fullText(phrase, ask),
      ask,
      phrase,
      basedOn: opener,
      unexplained: unexplainedIn(phrase, read),
      answeredBy: answeredBy(finding, read, note),
    };
  };

  const doubting = (hedge: Annotation): Question => {
    const span = clauseAround(sentence.text, hedge);
    return asking({ opener: hedge, span, finding: findingIn(span, read) }, "hedge", ASKS.hedge);
  };
  const comparing = (): Question | null => {
    const comparison = annotations.find(isTime(COMPARISON));
    if (comparison === undefined) return null;
    const span = withoutHeading(sentence.text);
    // Nothing readable would be left to quote, so ask no question at all.
    if (slice(sentence.text, span) === "") return null;
    const finding = findingIn({ start: 0, end: sentence.text.length }, read);
    return asking({ opener: comparison, span, finding }, "time", annotations.some(isTime(UNCHANGED)) ? ASKS.unchanged : ASKS.changed);
  };

  const hedges = annotations.filter(opensQuestion);
  const plain = hedges.find((hedge) => !isWider(hedge));
  if (plain !== undefined) return doubting(plain);
  const [wider] = hedges;
  return comparing() ?? (wider === undefined ? null : doubting(wider));
};

/**
 * Turns hedge and comparison sentences into at most three questions, in
 * sentence order. No match means no question; nothing is generated to fill the
 * space. What the same note may answer further down is marked, never left out.
 */
export function questionsFor(
  doc: SourceDocument,
  sentences: readonly Sentence[],
  annotations: readonly Annotation[],
): Question[] {
  const grouped = bySentenceId(annotations);
  const note = sentences
    .filter((sentence) => sentence.documentId === doc.id)
    .sort((a, b) => a.index - b.index)
    .map((sentence): Read => ({ sentence, annotations: grouped.get(sentence.id) ?? [] }));

  const questions = note
    .map((read) => questionFor(read, note))
    .filter((question) => question !== null);
  const byPlainness = [
    ...questions.filter(({ basedOn }) => !isWider(basedOn)),
    ...questions.filter(({ basedOn }) => isWider(basedOn)),
  ];
  const kept = new Set(byPlainness.slice(0, MAX_QUESTIONS));
  return questions.filter((question) => kept.has(question)).map((question) => QuestionSchema.parse(question));
}
