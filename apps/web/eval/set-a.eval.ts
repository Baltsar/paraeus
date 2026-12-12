import { existsSync, readFileSync } from "node:fs";
import { shippedPacks, shortFormsSv } from "@paraeus/core";
import { it } from "vitest";
import { scoreNotes, statusLines, type LabelledNote } from "./score";

// Set A is made up and labelled by models. It has been read during development,
// so it proves nothing, and the runner only measures it. It must not assert a score: a change in the scorer should
// show up as a different number to discuss, not as a failing expectation.

const SET_A = new URL("../../../packages/core/test/notes/set-a.json", import.meta.url);

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const isLabelledNote = (value: unknown): value is LabelledNote => {
  const record = asRecord(value);
  if (record === null) return false;
  return (
    typeof record.id === "string" &&
    typeof record.type === "string" &&
    typeof record.text === "string" &&
    Array.isArray(record.hardWords) &&
    Array.isArray(record.findings) &&
    Array.isArray(record.others) &&
    Array.isArray(record.settled)
  );
};

const parseNotes = (value: unknown): LabelledNote[] => {
  if (!Array.isArray(value)) throw new Error("set-a.json must be a list of notes.");
  const notes: LabelledNote[] = [];
  for (const item of value as unknown[]) {
    if (!isLabelledNote(item)) throw new Error("set-a.json holds a note with the wrong shape.");
    notes.push(item);
  }
  return notes;
};

// Any result is reported with this sentence, so a number is never read alone.
const STANDING_SENTENCE = "Anteckningarna är påhittade och skrivna av modeller. Riktiga är stökigare.";

const readSet = (): unknown => {
  // A run that measured nothing must not pass, or it looks like a good score.
  if (!existsSync(SET_A)) throw new Error("packages/core/test/notes/set-a.json is missing, so there is nothing to score.");
  return JSON.parse(readFileSync(SET_A, "utf8"));
};

it("prints the score of set A", () => {
  const notes = parseNotes(readSet());
  const score = scoreNotes(notes, shippedPacks);
  const withShort = scoreNotes(notes, [...shippedPacks, shortFormsSv]);
  // The score and the two status lines are one block. The standing sentence
  // follows on its own, so a number is never the last thing printed.
  console.log([`Set A: ${JSON.stringify(score)}`, ...statusLines(score, withShort)].join("\n"));
  console.log(STANDING_SENTENCE);
});
