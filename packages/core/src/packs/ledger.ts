// Only type imports from the model: tools/glossary loads this file with plain
// Node, which cannot resolve an extensionless value import.
import type { GlossaryDraft, GlossaryTerm, LedgerEntry, SourceRef } from "../model";

export const STATUSES = ["ai_draft", "source_checked", "clinician_reviewed", "needs_recheck"] as const;

export const ROLES = ["grundare", "sjuksköterska", "läkare", "biomedicinsk analytiker", "annan vårdpersonal"] as const;

export const RECHECK_AFTER_DAYS = 365;

const ROLE_LIST: readonly string[] = ROLES;
const STATUS_LIST: readonly string[] = STATUSES;

const MAX_LENGTH = 160;

// Matched on word starts, so "normalt", "riskfaktor" and "allvarligt" count too.
const JUDGING =
  /(?<![\p{L}\p{N}])(?:o?farlig|o?normal|allvarlig|risk|varning|bör|ska\s+du|måste|rekommender|sök\s+vård|kontakta|godartad|elakartad|frisk)/iu;

// A digit belongs to a code such as B12 or SaO2. One that starts a token is a
// value, and a value is never part of a general explanation.
const NUMBER = /(?<![\p{L}\p{N}])\p{N}/u;

// Every text in the pack is written as sentences, so a reviewer's text is too.
// A line break is a problem of its own, so it does not count here.
const SENTENCE = /^\p{Lu}.*\.$/su;

/** What is wrong with an explanation under the glossary's rules; empty when nothing is. */
export const explainProblems = (text: string): string[] => {
  const problems: string[] = [];
  if (text.trim() === "") problems.push("it is empty");
  else if (!SENTENCE.test(text)) problems.push("it does not start with a capital letter and end with a period");
  if (text.length > MAX_LENGTH) problems.push(`it is over ${MAX_LENGTH} characters`);
  if (/[\r\n]/.test(text)) problems.push("it is more than one line");
  const judging = JUDGING.exec(text);
  if (judging !== null) problems.push(`it judges ("${judging[0]}")`);
  if (NUMBER.test(text)) problems.push("it holds a number");
  return problems;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isLedgerStatus = (value: string): value is LedgerEntry["status"] => value === "wrong" || STATUS_LIST.includes(value);

const isSourceKind = (value: unknown): value is SourceRef["kind"] =>
  value === "termbank" || value === "law" || value === "agency-page";

const fail = (index: number, term: string, problem: string): never => {
  throw new Error(`Entry ${index + 1} (${term}) ${problem}`);
};

const readString = (value: unknown, index: number, term: string, label: string): string => {
  if (typeof value === "string") return value;
  return fail(index, term, `has a ${label} that is not text`);
};

const readStringOrNull = (value: unknown, index: number, term: string, label: string): string | null => {
  if (typeof value === "string" || value === null) return value;
  return fail(index, term, `has a ${label} that is not text or null`);
};

const readSource = (value: unknown, index: number, term: string): SourceRef => {
  if (!isRecord(value)) return fail(index, term, "has a source that is not an entry");
  const kind = value.kind;
  if (!isSourceKind(kind)) return fail(index, term, `has a source of kind ${JSON.stringify(kind)}`);
  const id = readString(value.id, index, term, "source id, title, version or url");
  const title = readString(value.title, index, term, "source id, title, version or url");
  const version = readString(value.version, index, term, "source id, title, version or url");
  const url = readString(value.url, index, term, "source id, title, version or url");
  const checkedAt = readStringOrNull(value.checkedAt, index, term, "source checkedAt");
  return { kind, id, title, version, url, checkedAt };
};

const optionalText = (
  item: Record<string, unknown>,
  key: "explain" | "suggestion" | "recheckReason",
  index: number,
  term: string,
): string | undefined => {
  if (!Object.hasOwn(item, key)) return undefined;
  const found = item[key];
  if (found === undefined) return undefined;
  return readString(found, index, term, key);
};

const readEntry = (item: unknown, index: number): LedgerEntry => {
  if (!isRecord(item)) return fail(index, "no term", "is not an entry");
  if (typeof item.term !== "string") return fail(index, "no term", "has no term");
  const term = item.term;
  const rawStatus = item.status;
  if (typeof rawStatus !== "string" || !isLedgerStatus(rawStatus)) {
    return fail(index, term, `has status ${JSON.stringify(rawStatus)}`);
  }
  if (!Array.isArray(item.sources)) return fail(index, term, "has no sources list");
  const sources = item.sources.map((source: unknown): SourceRef => readSource(source, index, term));
  const checkedBy = readStringOrNull(item.checkedBy, index, term, "checkedBy");
  const explain = optionalText(item, "explain", index, term);
  const suggestion = optionalText(item, "suggestion", index, term);
  const recheckReason = optionalText(item, "recheckReason", index, term);
  return {
    term,
    status: rawStatus,
    sources,
    checkedBy,
    ...(explain === undefined ? {} : { explain }),
    ...(suggestion === undefined ? {} : { suggestion }),
    ...(recheckReason === undefined ? {} : { recheckReason }),
  };
};

/** The ledger file's entries, checked for shape. JSON is read here rather than trusted as typed. */
export const ledgerEntries = (value: unknown): LedgerEntry[] => {
  if (!Array.isArray(value)) throw new Error("The ledger is not a list");
  return value.map((item: unknown, index): LedgerEntry => readEntry(item, index));
};

/**
 * Lays the ledger over the drafts. A term the ledger does not name stays an
 * unchecked draft. "wrong" drops the term. Anything else would hide a typo,
 * so a ledger that names a term the drafts lack, or names one twice, throws.
 */
export const applyLedger = (drafts: readonly GlossaryDraft[], ledger: readonly LedgerEntry[]): GlossaryTerm[] => {
  const known = new Set(drafts.map((draft) => draft.term));
  const byTerm = new Map<string, LedgerEntry>();
  for (const entry of ledger) {
    if (!known.has(entry.term)) {
      throw new Error(`The ledger names "${entry.term}", which the drafts do not have`);
    }
    if (byTerm.has(entry.term)) throw new Error(`The ledger names "${entry.term}" twice`);
    if (entry.checkedBy !== null && !ROLE_LIST.includes(entry.checkedBy)) {
      throw new Error(`The ledger's checkedBy "${entry.checkedBy}" is not a role`);
    }
    if (entry.status === "clinician_reviewed" && entry.checkedBy === null) {
      throw new Error(`The ledger marks "${entry.term}" clinician_reviewed with no role`);
    }
    if (entry.explain !== undefined) {
      const problems = explainProblems(entry.explain);
      if (problems.length > 0) {
        throw new Error(`The ledger's text for "${entry.term}" breaks the rules: ${problems.join(", ")}`);
      }
    }
    if (entry.status === "source_checked" && !entry.sources.some((source) => source.checkedAt !== null)) {
      throw new Error(`The ledger marks "${entry.term}" source_checked without a checked source`);
    }
    byTerm.set(entry.term, entry);
  }
  return drafts.flatMap((draft): GlossaryTerm[] => {
    const entry = byTerm.get(draft.term);
    if (entry === undefined) return [{ ...draft, status: "ai_draft", sources: [], checkedBy: null }];
    if (entry.status === "wrong") return [];
    const term: GlossaryTerm = {
      ...draft,
      explain: entry.explain ?? draft.explain,
      status: entry.status,
      sources: entry.sources,
      checkedBy: entry.checkedBy,
    };
    // A reviewer's new Swedish text no longer matches the old translations, so
    // they go with it rather than explain words the note no longer shows.
    if (entry.explain !== undefined && entry.explain !== draft.explain) {
      delete term.translations;
      delete term.translationReviewed;
    }
    return [term];
  });
};
