import type { SourceDocument } from "./model";

export type MaskKind = "personnummer" | "samordningsnummer" | "telefon" | "e-post" | "postnummer";

export type MaskedSpan = { kind: MaskKind; original: string; replacement: string };

/**
 * The copy handed to another AI. `text` is the whole block, header included,
 * and `masked` lists every replacement in reading order so the interface can
 * show what was taken out without reading it out of the text again. `starts`
 * says where each replacement begins in `text`, in the same order, so a token
 * the writer typed themselves is never taken for one.
 */
export type MaskedNote = { text: string; masked: MaskedSpan[]; starts: number[] };

const REPLACEMENTS: Record<MaskKind, string> = {
  personnummer: "[personnummer]",
  samordningsnummer: "[samordningsnummer]",
  telefon: "[telefon]",
  "e-post": "[e-post]",
  postnummer: "[postnummer]",
};

type Span = { start: number; end: number; kind: MaskKind };

// Fresh patterns per call: a shared global regex carries `lastIndex` between
// calls, and masking must give the same answer for the same text every time.
// The separator may be a plus, a hyphen, a dash, a space or a no-break space,
// as a pasted or typed note may hold any of them.
const personnummerPattern = (): RegExp => /(?<!\d)(?:(?:19|20))?\d{6}[+\-–— \u00a0]?\d{4}(?!\d)/g;

// Pragmatic shape: something@something.tld. It only has to catch what someone
// would type in a note, not every address the RFC allows.
const EMAIL_PATTERN = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;

// A Swedish number: `+46` or `0046`, perhaps with the trunk zero in brackets
// ("+46 (0)70"), or `0` plus a mobile prefix or area code. Separators are
// optional between digits, and 7 to 10 digits must follow the prefix.
const phonePattern = (): RegExp =>
  /(?<!\d)(?:(?:\+|00)46[\s\-–]?(?:\(0\)[\s\-–]?)?|0)\d(?:[\s\-–]?\d){6,9}(?!\d)/g;

// A postal code only counts when a town name follows it, so lab values such as
// "123 45" in the middle of a sentence are left alone. The digits are replaced,
// the town is not.
const POSTAL_PATTERN = /(?<!\d)(?:\d{3}[ \u00a0]\d{2}|\d{5})(?!\d)(?=\s+\p{Lu})/gu;

// The check every Swedish identity number has to pass. The weight starts at 2
// on the first of the ten digits, so the result does not depend on the century.
const luhnValid = (digits: string): boolean => {
  let sum = 0;
  for (let position = 0; position < digits.length; position += 1) {
    const value = Number(digits[position] ?? "0");
    const weighted = position % 2 === 0 ? value * 2 : value;
    sum += weighted > 9 ? weighted - 9 : weighted;
  }
  return sum % 10 === 0;
};

/**
 * The kind of number, or null when it is not one. A day of 61-91 is a
 * samordningsnummer, whose day is the real day plus 60; anything else is a
 * personnummer. Numbers that fail the checksum are left in the text: masking a
 * made-up number as an identity number would only mislead the reader.
 */
const personnummerKind = (original: string): MaskKind | null => {
  const digits = original.replace(/\D/g, "");
  const ten = digits.length === 12 ? digits.slice(2) : digits;
  if (ten.length !== 10 || !luhnValid(ten)) return null;

  const day = Number(ten.slice(4, 6));
  if (day >= 61 && day <= 91) return "samordningsnummer";
  if (day >= 1 && day <= 31) return "personnummer";
  return null;
};

/**
 * Masks the notes the way a person would black out a paper copy: the obvious
 * identifiers go, everything else stays readable. Names in free text remain, so
 * the result is not anonymous and nothing here claims it is.
 */
export const maskForCopy = (document: SourceDocument): MaskedNote => {
  const body = document.text;
  const spans: Span[] = [];

  // A later kind must not eat part of a number an earlier kind already claimed:
  // that is what keeps a personnummer from being read as a phone number.
  const overlaps = (start: number, end: number): boolean =>
    spans.some((span) => start < span.end && end > span.start);

  const take = (pattern: RegExp, kindFor: (original: string) => MaskKind | null): void => {
    for (const match of body.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      if (overlaps(start, end)) continue;
      const kind = kindFor(match[0]);
      if (kind === null) continue;
      spans.push({ start, end, kind });
    }
  };

  take(personnummerPattern(), personnummerKind);
  take(EMAIL_PATTERN, () => "e-post");
  take(phonePattern(), () => "telefon");
  take(POSTAL_PATTERN, () => "postnummer");

  const ordered = spans.slice().sort((a, b) => a.start - b.start);
  // Author and issuer are left out on purpose: they identify the caregiver and
  // the writer, and the copy is about the note itself.
  const title = document.title ?? "Anteckning";
  const date = document.date ?? "okänt";
  const header = `Anteckning: ${title}\nDatum: ${date}\n\n`;

  const masked: MaskedSpan[] = [];
  const starts: number[] = [];
  let maskedText = "";
  let cursor = 0;
  for (const span of ordered) {
    const original = body.slice(span.start, span.end);
    const replacement = REPLACEMENTS[span.kind];
    maskedText += body.slice(cursor, span.start);
    starts.push(header.length + maskedText.length);
    maskedText += replacement;
    cursor = span.end;
    masked.push({ kind: span.kind, original, replacement });
  }
  maskedText += body.slice(cursor);

  return { text: `${header}${maskedText}`, masked, starts };
};
