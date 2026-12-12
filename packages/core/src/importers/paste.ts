import { normalizeDate } from "../dates";
import type { SourceDocument } from "../model";
import { createDocument, createOccurrenceCounter, emptyToNull } from "./common";

const CONNECTOR = "paste-text";

// The label 1177 puts above a note when the page text is copied. It doubles as
// the separator between notes, so the parser never has to guess where one note
// ends. The author stops at a period because the exporter's own text may run on.
const labelPattern = (): RegExp =>
  /Datum\s+([^,\n]+),\s*anteckningstyp\s+([^,\n]+),\s*antecknad av\s+([^,\n.]+)/gi;

// Dates inside a copied line; each match is handed to `normalizeDate` so a
// match that is not a real date is rejected rather than guessed at.
const isoPattern = (): RegExp => /\d{4}-\d{2}-\d{2}/g;
const writtenPattern = (): RegExp => /(\d{1,2})\s+([\p{L}]+)\s+(\d{4})/gu;

const LINES_TO_TRY = 3;

const normalise = (text: string): string =>
  text.replace(/\r\n/g, "\n").replace(/\u00a0/g, " ").trim();

const dateFromLine = (line: string): string | null => {
  const whole = normalizeDate(line);
  if (whole !== null) return whole;

  for (const match of line.matchAll(isoPattern())) {
    const date = normalizeDate(match[0]);
    if (date !== null) return date;
  }

  for (const match of line.matchAll(writtenPattern())) {
    const date = normalizeDate(match[0]);
    if (date !== null) return date;
  }

  return null;
};

const dateFromText = (text: string): string | null => {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .slice(0, LINES_TO_TRY);

  for (const line of lines) {
    const date = dateFromLine(line);
    if (date !== null) return date;
  }

  return null;
};

type NoteFields = {
  date: string | null;
  title: string | null;
  author: string | null;
  text: string;
};

type Label = {
  start: number;
  textStart: number;
  date: string | null;
  title: string | null;
  author: string | null;
};

/**
 * Splits text that carries the 1177 label into one note per label. Text before
 * the first label is dropped, because it belongs to the page, not to a note.
 */
const labelledNotes = (text: string): NoteFields[] | null => {
  const labels: Label[] = [];
  for (const match of text.matchAll(labelPattern())) {
    const start = match.index ?? 0;
    labels.push({
      start,
      textStart: start + match[0].length,
      date: normalizeDate(match[1] ?? ""),
      title: emptyToNull((match[2] ?? "").trim()),
      author: emptyToNull((match[3] ?? "").trim()),
    });
  }

  if (labels.length === 0) return null;

  return labels.map((label, position) => {
    const next = labels[position + 1];
    const end = next === undefined ? text.length : next.start;
    return {
      date: label.date,
      title: label.title,
      author: label.author,
      text: text.slice(label.textStart, end).trim(),
    };
  });
};

/**
 * Reads text a person copied from a 1177 note. Which fields the label holds is
 * uncertain, so anything that is not read stays null and the interface asks the
 * person instead; the parser never guesses and never throws on text.
 */
export const importPasted = (text: string, file: string): SourceDocument[] => {
  if (typeof text !== "string") return [];

  const normalised = normalise(text);
  if (normalised === "") return [];

  const notes: NoteFields[] = labelledNotes(normalised) ?? [
    { date: dateFromText(normalised), title: null, author: null, text: normalised },
  ];

  const occurrenceOf = createOccurrenceCounter();
  return notes.map((note, index) =>
    createDocument({
      title: note.title,
      author: note.author,
      issuer: null,
      date: note.date,
      text: note.text,
      connector: CONNECTOR,
      file,
      index,
      externalId: null,
      occurrence: occurrenceOf(note.date, note.title, note.text),
    }),
  );
};
