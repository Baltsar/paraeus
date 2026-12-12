import { cloudBuild } from "../build";
import type { Copy } from "../copy";
import type { Segment } from "../model/noteText";

export type SourceLineTerm = Pick<Extract<Segment, { kind: "term" }>, "source" | "status" | "sources" | "reviewedBy">;

// Where an explanation comes from, said under it. The AI's is never called
// reviewed. A source with checkedAt null was only proposed, so it is not
// "stämd mot". needs_recheck keeps the line: the text stays, the label changes.
export const sourceLine = (term: SourceLineTerm, n: Copy["note"], aiName: string): string => {
  if (term.source === "ai") return cloudBuild ? n.aiLabel(aiName) : n.aiSource;
  if (term.status === "clinician_reviewed") {
    return term.reviewedBy === null ? n.termSource : `${n.termSource} · ${n.reviewedBy(term.reviewedBy)}`;
  }
  if (term.status === "source_checked") {
    const checked = term.sources.find((source) => source.checkedAt !== null);
    return checked === undefined ? `${n.termSource} · ${n.unreviewed}` : `${n.termSource} · ${n.checkedAgainst(checked.title, checked.version)}`;
  }
  if (term.status === "needs_recheck") return `${n.termSource} · ${n.recheck}`;
  return `${n.termSource} · ${n.unreviewed}`;
};
