import { createContext, useContext, useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import type { GlossaryStatus, Placed } from "@paraeus/core";

/**
 * A reviewer's verdict on one explanation. It names the word and the
 * explanation only: never the note it came from, its text or a person.
 */
export type Mark = {
  word: string;
  explain: string;
  source: Placed["source"];
  // Absent on a mark saved before statuses existed.
  status?: GlossaryStatus | null;
  // The service that wrote an AI explanation, by its short name, so each
  // service's verdicts are counted apart. Absent on a glossary explanation.
  service?: string | null;
  shortForm: boolean;
  verdict: "right" | "wrong" | "changed";
  changedTo: string | null;
  at: string;
};

export type TotalKind = "ai" | GlossaryStatus;

export type Total = { kind: TotalKind; service?: string; shortForm: boolean; right: number; wrong: number; changed: number };

export type MarkStore = {
  get(): readonly Mark[];
  mark(m: Mark): void;
  unmark(word: string, explain: string): void;
  clear(): void;
  subscribe(listener: () => void): () => void;
};

type ReviewValue = { marks: readonly Mark[]; mark(m: Mark): void; unmark(word: string, explain: string): void; clear(): void };

const sameExplanation = (a: Pick<Mark, "word" | "explain">, word: string, explain: string): boolean => a.word === word && a.explain === explain;

/** One mark per word and explanation: a new verdict replaces the old one in its place. */
export const withMark = (marks: readonly Mark[], m: Mark): Mark[] =>
  marks.some((other) => sameExplanation(other, m.word, m.explain))
    ? marks.map((other) => (sameExplanation(other, m.word, m.explain) ? m : other))
    : [...marks, m];

export const withoutMark = (marks: readonly Mark[], word: string, explain: string): Mark[] => marks.filter((other) => !sameExplanation(other, word, explain));

const KIND_ORDER: readonly TotalKind[] = ["clinician_reviewed", "source_checked", "ai_draft", "needs_recheck", "ai"];

// A mark from before statuses: "reviewed" was a clinician, anything else in the glossary was a draft.
const kindOf = (mark: Mark): TotalKind => {
  if (mark.source === "ai") return "ai";
  if (mark.status !== undefined && mark.status !== null) return mark.status;
  return mark.source === "reviewed" ? "clinician_reviewed" : "ai_draft";
};

/** The verdicts counted by where the explanation came from and whether its word is a short form. */
export const totals = (marks: readonly Mark[]): Total[] => {
  const groups = new Map<string, Total>();
  for (const m of marks) {
    const kind = kindOf(m);
    const service = kind === "ai" ? (m.service ?? null) : null;
    const key = `${kind}:${service ?? ""}:${m.shortForm}`;
    const total = groups.get(key) ?? { kind, ...(service === null ? {} : { service }), shortForm: m.shortForm, right: 0, wrong: 0, changed: 0 };
    total[m.verdict] += 1;
    groups.set(key, total);
  }
  return [...groups.values()].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || Number(a.shortForm) - Number(b.shortForm));
};

const CSV_HEADER = ["datum", "ord", "förklaring", "källa", "förkortning", "svar", "ändrad text"];
const CSV_SOURCE: Record<TotalKind, string> = {
  ai: "AI",
  ai_draft: "ordlista",
  source_checked: "ordlista, stämd mot källa",
  clinician_reviewed: "granskad ordlista",
  needs_recheck: "ordlista, källan har ändrats",
};
const CSV_VERDICT: Record<Mark["verdict"], string> = { right: "rätt", wrong: "fel", changed: "ändrad" };

// An AI explanation names the service that wrote it: "AI, Berget".
const csvSource = (m: Mark): string => {
  const kind = kindOf(m);
  return kind === "ai" && m.service !== undefined && m.service !== null ? `${CSV_SOURCE.ai}, ${m.service}` : CSV_SOURCE[kind];
};

// A cell that starts with =, +, - or @ is read by a spreadsheet as a formula.
// A leading apostrophe makes it text, and the sheet does not show it.
const neutralised = (value: string): string => (/^[=+\-@]/u.test(value) ? `'${value}` : value);

// A field with the separator, a quotation mark or a line break is quoted, with
// its quotation marks doubled, so a spreadsheet reads it as one cell.
const csvField = (raw: string): string => {
  const value = neutralised(raw);
  return /[;"\r\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value;
};

/**
 * The marks as a sheet for Excel or Numbers: UTF-8 with a byte order mark,
 * ";" between fields as a Swedish Excel expects, CRLF between rows. Each
 * column is picked by name, so nothing else a mark might carry is written.
 */
export const marksToCsv = (marks: readonly Mark[]): string => {
  const rows = marks.map((m) =>
    [m.at, m.word, m.explain, csvSource(m), m.shortForm ? "ja" : "nej", CSV_VERDICT[m.verdict], m.changedTo ?? ""].map(csvField).join(";"),
  );
  return `﻿${[CSV_HEADER.join(";"), ...rows].join("\r\n")}`;
};

/** The marks and who is listening, kept outside React so "Radera allt" can empty them. */
export const createMarkStore = (): MarkStore => {
  let marks: readonly Mark[] = [];
  const listeners = new Set<() => void>();
  const set = (next: readonly Mark[]): void => {
    marks = next;
    for (const listener of listeners) listener();
  };
  return {
    get: () => marks,
    mark: (m) => set(withMark(marks, m)),
    unmark: (word, explain) => set(withoutMark(marks, word, explain)),
    clear: () => set([]),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

const ReviewContext = createContext<MarkStore | null>(null);

// The marks live in memory only, above every screen, so they are still there
// when the reviewer leaves a note and comes back, until the tab is closed or
// the person deletes everything.
export function ReviewProvider({ children }: { children: ReactNode }): ReactElement {
  const [store] = useState(createMarkStore);
  return <ReviewContext.Provider value={store}>{children}</ReviewContext.Provider>;
}

export function useReview(): ReviewValue {
  const store = useContext(ReviewContext);
  if (store === null) throw new Error("useReview must be used inside ReviewProvider.");
  const marks = useSyncExternalStore(store.subscribe, store.get);
  return { marks, mark: store.mark, unmark: store.unmark, clear: store.clear };
}
