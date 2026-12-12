import { PackSchema, type GlossaryStatus, type Pack } from "@paraeus/core";
import { describe, expect, it } from "vitest";
import { scoreNotes, statusLines, type LabelledNote, type Score } from "./score";

// Made-up words, so no shipped pack explains them and the counts come from
// this test's own packs alone.
const termOf = (term: string, status: GlossaryStatus) => ({
  term,
  aliases: [],
  explain: `Ett påhittat ord för testet, ${term}.`,
  status,
  sources: [],
  checkedBy: null,
});

const packOf = (id: string, terms: ReturnType<typeof termOf>[]): Pack =>
  PackSchema.parse({ id, domain: "test", language: "sv", version: "0.0.1", licence: "CC BY-SA 4.0", lexicon: [], terms });

const noteOf = (id: string, text: string, hardWords: string[]): LabelledNote => ({
  id,
  type: "besok",
  text: `Datum 2026-01-01, anteckningstyp Besök, antecknad av Anna Alm.\n${text}`,
  hardWords,
  findings: [],
  others: [],
  settled: [],
});

const NOTES: LabelledNote[] = [
  noteOf("a", "Patienten har flimmerbock sedan i våras.", ["flimmerbock"]),
  noteOf("b", "Trassling noteras, ingen flimmerbock i dag. Kvarnsjuka oklar.", ["Trassling", "flimmerbock", "Kvarnsjuka"]),
];

const ONE = packOf("test-one", [termOf("flimmerbock", "source_checked"), termOf("trassling", "ai_draft")]);
const TWO = packOf("test-two", [termOf("kvarnsjuka", "clinician_reviewed")]);

describe("scoreNotes by status", () => {
  it("scoreNotes counts explained words by status", () => {
    const score = scoreNotes(NOTES, [ONE]);
    expect(score.words).toBe(3);
    expect(score.explained).toBe(2);
    expect(score.byStatus).toEqual({ ai_draft: 1, source_checked: 1, clinician_reviewed: 0, needs_recheck: 0 });
  });

  it("counts explained words by the pack the reader sees them from", () => {
    const score = scoreNotes(NOTES, [ONE, TWO]);
    expect(score.explained).toBe(3);
    expect(score.byPack).toEqual({ "test-one": 2, "test-two": 1 });
    expect(score.byStatus).toEqual({ ai_draft: 1, source_checked: 1, clinician_reviewed: 1, needs_recheck: 0 });
  });

  it("lists every pack and every status, also at zero", () => {
    const score = scoreNotes([noteOf("c", "Inget svårt ord här utom kvarnsjuka.", ["kvarnsjuka"])], [ONE, TWO]);
    expect(score.byPack).toEqual({ "test-one": 0, "test-two": 1 });
    expect(score.byStatus).toEqual({ ai_draft: 0, source_checked: 0, clinician_reviewed: 1, needs_recheck: 0 });
  });
});

describe("statusLines", () => {
  const scoreWith = (values: Partial<Score>): Score => ({ ...scoreNotes(NOTES, [ONE]), ...values });

  it("prints shares of all hard words, with two decimals, and no word", () => {
    const shipped = scoreWith({
      words: 8,
      explained: 5,
      byStatus: { ai_draft: 2, source_checked: 2, clinician_reviewed: 1, needs_recheck: 0 },
    });
    const withShort = scoreWith({ words: 8, explained: 6 });
    expect(statusLines(shipped, withShort)).toEqual([
      "STATUS_SCORE total=62.50 checked=37.50 reviewed=12.50 words=8",
      "STATUS_SCORE_SHORT total=75.00",
    ]);
  });

  it("refuses a run that measured no words", () => {
    const empty = scoreWith({ words: 0, explained: 0 });
    expect(() => statusLines(empty, empty)).toThrow("no hard words");
  });
});
