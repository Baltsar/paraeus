import type { Pack } from "./model";
import { careSv } from "./packs/care-sv";
import { healthSv } from "./packs/health-sv";

export { FORMAT_VERSION } from "./version";

export * from "./hash";
export * from "./model";
export {
  findWords,
  wordOrder,
  svWords,
  enWords,
  type WordKind,
  type WordPattern,
  type WordLexicon,
  type WordMatch,
} from "./lang/sv/lexicon";
export { findDrift, extractNumbers, type Drift } from "./lang/sv/drift";
export { svHeadings, svAbbreviations } from "./lang/sv/headings";
export { splitSentences } from "./lang/sv/sentences";
export { normalizeDate } from "./dates";
export { importVictor } from "./importers/victor";
export { importHisham } from "./importers/hisham";
export { importPasted, pageLinesIn } from "./importers/paste";
export { markdownToPlain } from "./importers/markdown";
export { mergeDocuments } from "./importers/merge";
export { buildFolderData, detectConnector, importAll, sourcePaths } from "./pipeline";
export { annotate } from "./annotate";
export { careSv, healthSv };
// The care words ship as AI drafts: each one says "inte granskad" on screen
// until a reviewer checks it against its sources.
export const shippedPacks: readonly Pack[] = [healthSv, careSv];
export { applyLedger, explainProblems, ledgerEntries, ROLES, STATUSES } from "./packs/ledger";
export { shortFormsSv } from "./packs/short-forms-sv";
export { questionsFor } from "./questions";
export { unknownTerms } from "./unknown";
export { renderFolder } from "./folder";
export {
  readFolder,
  type PackReference,
  type ReadFolderFailure,
  type ReadFolderReason,
  type ReadFolderResult,
  type ReadFolderSuccess,
} from "./readFolder";
export { asideOf, earlierYearOf, type Aside } from "./aside";
export { maskForCopy, type MaskKind, type MaskedNote, type MaskedSpan } from "./mask";
export {
  judgingIn,
  mergeExplanations,
  parseModelLines,
  placeAiTerms,
  type AiTerm,
  type DropReason,
  type Placed,
} from "./ai/explanations";
