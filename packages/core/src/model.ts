import { z } from "zod";
import { sha256Hex } from "./hash";

export type DocumentId = string;
export type SentenceId = string;

const DOCUMENT_ID_PATTERN = /^[0-9a-f]{16}$/;
const SENTENCE_ID_PATTERN = /^[0-9a-f]{16}:\d+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const isRealCalendarDate = (value: string): boolean => {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12) {
    return false;
  }
  const monthLength = month === 2 && isLeapYear(year) ? 29 : MONTH_LENGTHS[month - 1];
  return monthLength !== undefined && day >= 1 && day <= monthLength;
};

const isoDate = z
  .string()
  .regex(ISO_DATE_PATTERN, "Expected an ISO date (YYYY-MM-DD)")
  .refine(isRealCalendarDate, "Expected a real calendar date");

export const AnnotationKindSchema = z.enum([
  "term",
  "region",
  "hedge",
  "negation",
  "time",
  "side",
  "number",
  "date",
  "amount",
  "deadline",
]);

export const SourceDocumentSchema = z.object({
  id: z.string().regex(DOCUMENT_ID_PATTERN, "Expected 16 lower-case hex characters"),
  domain: z.string(),
  sourceKind: z.string(),
  title: z.string().nullable(),
  author: z.string().nullable(),
  issuer: z.string().nullable(),
  date: isoDate.nullable(),
  receivedAt: isoDate.nullable(),
  language: z.literal("sv"),
  text: z.string(),
  origin: z.object({
    connector: z.enum(["victor-json", "hisham-json", "paste-text"]),
    file: z.string(),
    index: z.number().int(),
    externalId: z.string().nullable(),
  }),
});

export const SentenceSchema = z.object({
  id: z.string().regex(SENTENCE_ID_PATTERN, "Expected <documentId>:<index>"),
  documentId: z.string().regex(DOCUMENT_ID_PATTERN, "Expected 16 lower-case hex characters"),
  index: z.number().int(),
  start: z.number().int(),
  end: z.number().int(),
  text: z.string(),
  section: z.string().nullable(),
});

// Whom a place or a term in a note is about when it is not the person: a
// relative, or a ward named after a place.
export const AboutSchema = z.enum(["relative", "care-unit"]);

export const AnnotationSchema = z.object({
  kind: AnnotationKindSchema,
  sentenceId: z.string().regex(SENTENCE_ID_PATTERN, "Expected <documentId>:<index>"),
  start: z.number().int(),
  end: z.number().int(),
  text: z.string(),
  value: z.string().nullable(),
  pack: z.string(),
  // Absent means the mention is about the person.
  about: AboutSchema.optional(),
});

export const SourceRefSchema = z.object({
  kind: z.enum(["termbank", "law", "agency-page"]),
  // The source's own id for the entry, such as the termbank's langSet id or a statute paragraph.
  id: z.string(),
  title: z.string(),
  version: z.string(),
  url: z.string(),
  // The day a person compared the explanation with this source. Null while the
  // source is only proposed, so "stämd mot" is never shown for it.
  checkedAt: z.string().nullable(),
});

export const GlossaryStatusSchema = z.enum(["ai_draft", "source_checked", "clinician_reviewed", "needs_recheck"]);

// Languages the explanations can be shown in besides the Swedish the record is
// written in. The app's own words still exist only in Swedish and English.
export const ExplanationLanguageSchema = z.enum(["ar", "es"]);

export const GlossaryTermSchema = z.object({
  term: z.string(),
  aliases: z.array(z.string()),
  explain: z.string(),
  status: GlossaryStatusSchema,
  sources: z.array(SourceRefSchema),
  // A role from ROLES in packs/ledger.ts, never a person's name.
  checkedBy: z.string().nullable(),
  // Translations of `explain`, keyed by language; a language with no text has
  // nothing better to show than the Swedish. Absent means no translation yet.
  translations: z.object({ ar: z.string().optional(), es: z.string().optional() }).optional(),
  // Languages whose translation a volunteer who speaks the language has
  // checked. Absent, or a language missing here, is still unreviewed. Even
  // when present, the mark stays until `status` is also `clinician_reviewed`.
  translationReviewed: z.array(ExplanationLanguageSchema).optional(),
});

// One line of a pack's *.ledger.json. Only tools write it. "wrong" takes the
// term out of the pack until it is written anew.
export const LedgerEntrySchema = z.object({
  term: z.string(),
  status: z.union([GlossaryStatusSchema, z.literal("wrong")]),
  sources: z.array(SourceRefSchema),
  checkedBy: z.string().nullable(),
  explain: z.string().optional(),
  suggestion: z.string().optional(),
  recheckReason: z.string().optional(),
});

export const LexiconEntrySchema = z.object({
  kind: z.literal("region"),
  pattern: z.string(),
  value: z.string(),
});

export const PackSchema = z.object({
  id: z.string(),
  domain: z.string(),
  language: z.literal("sv"),
  version: z.string(),
  licence: z.string(),
  // A short form such as "ANA" is also an ordinary word ("ana"), so its pack
  // matches each phrase only as it is written. Absent means any case.
  caseSensitive: z.boolean().optional(),
  terms: z.array(GlossaryTermSchema),
  lexicon: z.array(LexiconEntrySchema),
});

export const QuestionSchema = z.object({
  documentId: z.string().regex(DOCUMENT_ID_PATTERN, "Expected 16 lower-case hex characters"),
  sentenceId: z.string().regex(SENTENCE_ID_PATTERN, "Expected <documentId>:<index>"),
  template: z.enum(["hedge", "time"]),
  text: z.string(),
  // The question alone, and the words it quotes. A question that quotes
  // nothing has no phrase, and is shown without an "Om" line.
  ask: z.string(),
  phrase: z.string().nullable(),
  basedOn: AnnotationSchema,
  // The words in the quote that no pack explains. A rare word is often the
  // serious one, so the question is kept and the reader is told to ask for it.
  unexplained: z.array(z.string()),
  // The sentence further down that may answer it, under a heading that concludes
  // and with the same finding. It only marks the question.
  answeredBy: z.string().nullable(),
});

export type SourceDocument = z.infer<typeof SourceDocumentSchema>;
export type Sentence = z.infer<typeof SentenceSchema>;
export type About = z.infer<typeof AboutSchema>;
export type Annotation = z.infer<typeof AnnotationSchema>;
export type AnnotationKind = z.infer<typeof AnnotationKindSchema>;
export type SourceRef = z.infer<typeof SourceRefSchema>;
export type GlossaryStatus = z.infer<typeof GlossaryStatusSchema>;
export type ExplanationLanguage = z.infer<typeof ExplanationLanguageSchema>;
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;
// What a pack's drafts file holds: the text, before the ledger says how it was checked.
export type GlossaryDraft = Pick<GlossaryTerm, "term" | "aliases" | "explain" | "translations" | "translationReviewed">;

/** The explanation in one language, or the Swedish when that language has no translation yet. */
export const explanationIn = (
  term: Pick<GlossaryTerm, "explain" | "translations">,
  language: ExplanationLanguage,
): string => term.translations?.[language] ?? term.explain;

// The "not reviewed" mark for a translation, in the language of the reader who
// needs it: someone who reads Arabic cannot be told so only in Swedish.
export const TRANSLATION_UNREVIEWED_MARKS: Record<ExplanationLanguage, string> = {
  ar: "ترجمة غير مراجعة",
  es: "Traducción no revisada",
};

/** The unreviewed mark for a translation, written in that translation's language. */
export const translationUnreviewedMark = (language: ExplanationLanguage): string => TRANSLATION_UNREVIEWED_MARKS[language];

/**
 * Whether a translation may be shown without the unreviewed mark. Both steps
 * are needed: a clinician has reviewed the Swedish (`clinician_reviewed`) and
 * a reader of the language has checked the translation (`translationReviewed`).
 * A volunteer's check alone does not remove the mark while the Swedish is
 * still an AI draft, and a missing status counts as not clinician-reviewed.
 */
export const isTranslationReviewed = (
  term: Pick<GlossaryTerm, "translationReviewed"> & { status?: GlossaryStatus | null },
  language: ExplanationLanguage,
): boolean => term.status === "clinician_reviewed" && (term.translationReviewed?.includes(language) ?? false);
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;
export type LexiconEntry = z.infer<typeof LexiconEntrySchema>;
export type Pack = z.infer<typeof PackSchema>;
export type Question = z.infer<typeof QuestionSchema>;

/**
 * Strips the Markdown that two exporters may add differently, so the same note
 * always produces the same id.
 */
const stripLineMarkers = (line: string): string => {
  let current = line;
  let previous = "";
  while (current !== previous) {
    previous = current;
    current = current.replace(/^\s*(?:#+|>|[-*+] )/, "");
  }
  return current;
};

export const normalizeForId = (text: string): string =>
  text
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .split("\n")
    .map(stripLineMarkers)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The note type is part of the id because both exporters read it from the same
 * 1177 label, while the author is parsed differently by each and is left out.
 * `occurrence` separates notes that are otherwise identical within one export,
 * such as two empty phone contacts on the same day; both exporters list notes
 * in page order, so the nth copy still matches across exporters.
 */
export const documentId = (
  date: string | null,
  text: string,
  title: string | null = null,
  occurrence = 0,
): DocumentId => {
  const base = `${date ?? ""}\n${(title ?? "").trim()}\n${normalizeForId(text)}`;
  return sha256Hex(occurrence === 0 ? base : `${base}\n#${occurrence}`).slice(0, 16);
};
