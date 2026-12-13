import { cloudBuild } from "../build";
import type { Copy } from "../copy";
import type { Segment } from "../model/noteText";

export type SourceLineTerm = Pick<Extract<Segment, { kind: "term" }>, "source" | "status" | "sources" | "reviewedBy">;

// Where an explanation comes from, said under it. The AI's is never called
// reviewed. A source with checkedAt null was only proposed, so it is not
// "stämd mot". needs_recheck keeps the line: the text stays, the label changes.
// When a translation is shown, the generic unreviewed suffix is left out: the
// caller appends the mark in the reader's own language instead, so an Arabic
// or Spanish reader is not told twice, once in a language they may not read.
export const sourceLine = (
  term: SourceLineTerm,
  n: Copy["note"],
  aiName: string,
  options?: { translated?: boolean },
): string => {
  if (term.source === "ai") return cloudBuild ? n.aiLabel(aiName) : n.aiSource;
  if (term.status === "clinician_reviewed") {
    return term.reviewedBy === null ? n.termSource : `${n.termSource} · ${n.reviewedBy(term.reviewedBy)}`;
  }
  if (term.status === "source_checked") {
    const checked = term.sources.find((source) => source.checkedAt !== null);
    if (checked === undefined) return options?.translated === true ? n.termSource : `${n.termSource} · ${n.unreviewed}`;
    return `${n.termSource} · ${n.checkedAgainst(checked.title, checked.version)}`;
  }
  if (term.status === "needs_recheck") return `${n.termSource} · ${n.recheck}`;
  return options?.translated === true ? n.termSource : `${n.termSource} · ${n.unreviewed}`;
};
