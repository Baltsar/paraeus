import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { shippedPacks, shortFormsSv } from "@paraeus/core";
import { it } from "vitest";
import { scoreNotes, statusLines, type LabelledNote } from "./score";

// The sealed set is not in the repo. With neither variable set, the run is
// skipped so `pnpm eval` still passes. One of them, or a hash that does not
// match, fails the run. Nothing from the file is printed: not a note, a word
// or the path.

const SET_ENV = "PARAEUS_SEALED_SET";
const SHA_ENV = "PARAEUS_SEALED_SHA";

const present = (name: string): string | undefined => {
  const value = process.env[name];
  if (value === undefined || value === "") return undefined;
  return value;
};

const sealedPath = present(SET_ENV);
const sealedSha = present(SHA_ENV);

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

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
  if (!Array.isArray(value)) throw new Error("The sealed set must be a list of notes.");
  const notes: LabelledNote[] = [];
  for (const item of value as unknown[]) {
    if (!isLabelledNote(item)) throw new Error("The sealed set holds a note with the wrong shape.");
    notes.push(item);
  }
  return notes;
};

// Hash the bytes before they are read as text. A failure names the check, not the file.
const readSealed = (path: string, sha: string): LabelledNote[] => {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch {
    throw new Error(`${SET_ENV} could not be read.`);
  }
  const actual = createHash("sha256").update(bytes).digest("hex");
  if (actual !== sha.trim().toLowerCase()) throw new Error(`${SHA_ENV} does not match the file.`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Error("The sealed set is not JSON.");
  }
  return parseNotes(parsed);
};

it.skipIf(sealedPath === undefined && sealedSha === undefined)("prints explained words by status for the sealed set", () => {
  if (sealedPath === undefined || sealedSha === undefined) {
    throw new Error(`${SET_ENV} and ${SHA_ENV} must both be set.`);
  }
  const notes = readSealed(sealedPath, sealedSha);
  // The scorer names a label it cannot place, and a label is a word or a quote
  // from the note. Its message must not reach the output.
  let lines: [string, string];
  try {
    lines = statusLines(scoreNotes(notes, shippedPacks), scoreNotes(notes, [...shippedPacks, shortFormsSv]));
  } catch {
    throw new Error("The sealed set could not be scored.");
  }
  for (const line of lines) console.log(line);
});
