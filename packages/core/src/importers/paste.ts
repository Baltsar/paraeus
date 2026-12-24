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

// Words a 1177 page carries around a note: its menu, the parts of Journalen
// and its foot. "Markera alla" on a phone copies them along with the note.
// None of them is a note by itself, and a note may well use one as a heading,
// so they are only ever cut from the edges and only when several stand in a row.
const PAGE_WORDS: ReadonlySet<string> = new Set([
  "1177",
  "start",
  "inkorg",
  "bokade tider",
  "journalen",
  "intyg",
  "läkemedel",
  "egen provhantering",
  "stöd och behandling",
  "övriga tjänster",
  "inställningar",
  "logga ut",
  "meny",
  "sök",
  "journalöversikt",
  "anteckningar",
  "diagnoser",
  "provsvar",
  "vaccinationer",
  "remisser",
  "filtrera",
  "visa fler",
  "visa mer",
  "skriv ut",
  "dela",
  "tillbaka",
  "tillbaka till toppen",
  "till toppen",
  "kontakta oss",
  "om 1177",
  "behandling av personuppgifter",
  "hantering av kakor",
  "tillgänglighetsredogörelse",
]);

const LEADING_PAGE_LINES = 3;
const TRAILING_PAGE_LINES = 2;
const NAME_LINE_LENGTH = 40;

// A page word, or a trail of them such as "Journalen / Anteckningar".
const isPageLine = (line: string): boolean => {
  const parts = line.toLowerCase().split(/\s+[/>›»]\s+/);
  return parts.every((part) => PAGE_WORDS.has(part.trim()));
};

// The name of the person logged in stands among the menu words. Such a line is
// short and has no figure and no sentence in it.
const couldBeName = (line: string): boolean => line.length <= NAME_LINE_LENGTH && !/[\d:.,;!?]/.test(line);

/**
 * Cuts the page's own lines from the top and the bottom of a pasted text and
 * says how many went. Nothing inside the note is touched, and a text with
 * fewer page lines in a row than a whole menu is left as it is.
 */
export const trimPageLines = (text: string): { text: string; dropped: number } => {
  const lines = normalise(text).split("\n");
  const filled = (index: number): boolean => (lines[index] ?? "").trim() !== "";

  let first = 0;
  let leading = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = (lines[index] ?? "").trim();
    if (line === "") continue;
    if (isPageLine(line)) {
      leading += 1;
      first = index + 1;
      continue;
    }
    let next = index + 1;
    while (next < lines.length && !filled(next)) next += 1;
    const nextLine = (lines[next] ?? "").trim();
    if (leading > 0 && couldBeName(line) && nextLine !== "" && isPageLine(nextLine)) continue;
    break;
  }
  if (leading < LEADING_PAGE_LINES) first = 0;

  let last = lines.length;
  let trailing = 0;
  for (let index = lines.length - 1; index >= first; index -= 1) {
    const line = (lines[index] ?? "").trim();
    if (line === "") continue;
    if (!isPageLine(line)) break;
    trailing += 1;
    last = index;
  }
  if (trailing < TRAILING_PAGE_LINES) last = lines.length;

  const kept = lines.slice(first, last).join("\n").trim();
  // A text of nothing but page words is handed back whole, so the person sees
  // what they pasted instead of an empty note.
  if (kept === "") return { text: normalise(text), dropped: 0 };
  const count = (from: number, to: number): number => lines.slice(from, to).filter((line) => line.trim() !== "").length;
  return { text: kept, dropped: count(0, first) + count(last, lines.length) };
};

/** How many page lines `importPasted` leaves out of this text. None when the text carries the 1177 label. */
export const pageLinesIn = (text: string): number => {
  if (typeof text !== "string") return 0;
  const normalised = normalise(text);
  if (normalised === "" || labelPattern().test(normalised)) return 0;
  return trimPageLines(normalised).dropped;
};

// The kinds of note 1177 names are one of these words or end in one of the others.
const TYPE_WORDS = ["epikris", "remiss", "intyg"];
const TYPE_ENDINGS = ["anteckning", "svar", "berättelse", "utlåtande", "kontakt"];

// A line that holds only the kind of note, beside a date or by itself, such as
// "Besöksanteckning 2025-03-12" or "Röntgensvar". One word, so that a line of
// the note's own text is never taken for a title.
const typeFromLine = (line: string): string | null => {
  const rest = line
    .replace(isoPattern(), " ")
    .replace(/\b\d{1,2}[:.]\d{2}\b/g, " ")
    .replace(/\bkl\.?(?=\s|$)/gi, " ")
    .replace(/[,;|]/g, " ")
    .trim();
  if (!/^[\p{L}-]{4,40}$/u.test(rest)) return null;
  const lower = rest.toLowerCase();
  const named =
    TYPE_WORDS.some((word) => lower.endsWith(word)) ||
    TYPE_ENDINGS.some((ending) => lower.endsWith(ending) && lower.length > ending.length);
  return named ? rest : null;
};

const typeFromText = (text: string): string | null => {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .slice(0, LINES_TO_TRY);
  for (const line of lines) {
    const type = typeFromLine(line);
    if (type !== null) return type;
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
 * person instead; the parser never guesses and never throws on text. Without a
 * label the page's own lines are cut from the edges, and the kind of note is
 * read only from a line that holds nothing else.
 */
export const importPasted = (text: string, file: string): SourceDocument[] => {
  if (typeof text !== "string") return [];

  const normalised = normalise(text);
  if (normalised === "") return [];

  const labelled = labelledNotes(normalised);
  const own = labelled === null ? trimPageLines(normalised).text : normalised;
  const notes: NoteFields[] = labelled ?? [{ date: dateFromText(own), title: typeFromText(own), author: null, text: own }];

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
