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

// Pasted text carries more than plain spaces and hyphens: no-break and thin
// spaces, the dashes a web page or a PDF sets, soft hyphens and zero-width
// marks. All of them may sit between the parts of one number.
const BLANK = "[ \\t\\u00a0\\u00ad\\u2000-\\u200b\\u202f\\u2060]";
const DASH = "[-\\u2010-\\u2015\\u2212]";

// Six digits, a separator, four digits, perhaps with the century first. The
// separator may be nothing, blanks, one dash, plus or slash, and one line
// break, since a number is often wrapped right at its hyphen. Fresh pattern per
// call: a shared global regex carries `lastIndex` between calls, and masking
// must give the same answer for the same text every time.
const personnummerPattern = (): RegExp =>
  new RegExp(
    `(?<!\\d)(?:18|19|20)?\\d{6}${BLANK}*(?:\\r?\\n)?${BLANK}*(?:${DASH}|[+/])?${BLANK}*(?:\\r?\\n)?${BLANK}*\\d{4}(?!\\d)`,
    "g",
  );
const WRITTEN_WITH_A_MARK = new RegExp(`${DASH}|[+/]`);

// Pragmatic shape: something@something.tld, with the letters of any language,
// so that "åsa.öberg@" is taken whole. It only has to catch what someone would
// type in a note, not every address the RFC allows.
const EMAIL_PATTERN = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu;

// A phone number is a start (`0` and the area code, perhaps in brackets, or a
// country code) and then groups of digits. What may stand between two groups:
// blanks, one dash, full stop or slash with blanks around it, or a line break.
const GROUP_GAP = `(?:${BLANK}*(?:${DASH}|[./])${BLANK}*|${BLANK}+|\\r?\\n)`;
// Not in the middle of a longer run of figures such as a date or a range.
const NOT_INSIDE_FIGURES = `(?<![\\d+])(?<!\\d(?:${DASH}|[./:,]))`;
const swedishPhonePattern = (): RegExp =>
  new RegExp(
    `${NOT_INSIDE_FIGURES}(?:(?:\\+|00)46${GROUP_GAP}?(?:\\(0\\)${GROUP_GAP}?)?\\d+|\\(0\\d{1,3}\\)|0\\d+)(?:${GROUP_GAP}?\\d+)*`,
    "g",
  );
const foreignPhonePattern = (): RegExp =>
  new RegExp(`${NOT_INSIDE_FIGURES}\\+(?!46)\\d{1,3}(?:${GROUP_GAP}?\\d+)+`, "g");

// Units that follow a number the way a town follows a postal code.
const UNIT_AFTER = /^(?:IE|E|ML|Ml|MG|Mg|G|L|U|KG|Kg)(?![\p{L}])/u;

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
 * The kind of number, or null when it is not one. The first six digits must be
 * a date. A day of 61-91 is a samordningsnummer, whose day is the real day plus
 * 60; anything else is a personnummer.
 *
 * Written with a hyphen, a plus or a slash it has the shape nobody uses for
 * anything else, so it is masked even when the checksum fails: a mistyped
 * number still gives away the birth date. Written as bare digits or with a
 * space, it has to pass the checksum, or every ten-digit figure with a
 * date-like start would go.
 */
const personnummerKind = (original: string): MaskKind | null => {
  const digits = original.replace(/\D/g, "");
  const ten = digits.length === 12 ? digits.slice(2) : digits;
  if (ten.length !== 10) return null;

  const month = Number(ten.slice(2, 4));
  const day = Number(ten.slice(4, 6));
  if (month < 1 || month > 12) return null;
  const kind: MaskKind | null = day >= 61 && day <= 91 ? "samordningsnummer" : day >= 1 && day <= 31 ? "personnummer" : null;
  if (kind === null) return null;
  if (!WRITTEN_WITH_A_MARK.test(original) && !luhnValid(ten)) return null;
  return kind;
};

const clock = (four: string): boolean => Number(four.slice(0, 2)) <= 23 && Number(four.slice(2)) <= 59;

/** A day, a month and a year, or two clock times: figures that only look like a phone number. */
const dateOrHours = (groups: string[]): boolean => {
  const [first, second, third] = groups;
  if (groups.length === 2 && first?.length === 4 && second?.length === 4) return clock(first) && clock(second);
  if (groups.length === 3 && first?.length === 2 && second?.length === 2 && third?.length === 4) {
    return Number(first) >= 1 && Number(first) <= 31 && Number(second) >= 1 && Number(second) <= 12;
  }
  return false;
};

/**
 * Where the phone number in a run of digit groups ends, as a length, or null
 * when the run is not one. A Swedish number has eight to ten digits with its
 * leading zero, so the groups are taken until the next one would not fit: the
 * dose or the count written after the number stays in the text.
 */
const swedishPhoneLength = (run: string): number | null => {
  const abroad = /^(?:\+|00)46/.exec(run);
  const rest = abroad === null ? run : run.slice(abroad[0].length);
  const offset = run.length - rest.length;
  const groups = [...rest.matchAll(/\d+/g)].filter((group) => !(abroad !== null && group[0] === "0" && rest[group.index - 1] === "("));
  // With the country code the trunk zero is dropped, so one digit fewer.
  const least = abroad === null ? 8 : 7;
  const most = abroad === null ? 10 : 9;

  let count = 0;
  let end = 0;
  const taken: string[] = [];
  for (const group of groups) {
    const first = taken.length === 0;
    if (!first && (group[0].length < 2 || count + group[0].length > most)) break;
    if (first && group[0].length > most) return null;
    count += group[0].length;
    end = group.index + group[0].length;
    taken.push(group[0]);
  }
  if (count < least) return null;
  if (abroad === null) {
    const head = taken[0] ?? "";
    if (head.startsWith("00")) return null; // no area code starts with two zeros
    const marked = new RegExp(`${DASH}|[./()]`).test(rest.slice(0, end));
    // Bare pairs of digits are a number only after 08, the one two-digit area code.
    if (!marked && head.length === 2 && head !== "08") return null;
    if (dateOrHours(taken)) return null;
  }
  return offset + end;
};

const foreignPhoneLength = (run: string): number | null => {
  const digits = run.replace(/\D/g, "").length;
  return digits >= 8 && digits <= 15 ? run.length : null;
};

// What may stand before a postal code: the start of a line, a comma, a house
// number or a word that leads to a place. A lab value has its name there.
const BEFORE_POSTAL = /(?:^|\n|,|\d\s?[A-Za-z]?|(?<![\p{L}])(?:i|på|till|från|vid))[ \t\u00a0]*$/u;
const LABELLED_POSTAL = /(?:post(?:nr|nummer|adress)\.?:?[ \t\u00a0]*|(?<![\p{L}])SE-)$/iu;
const postalPattern = (): RegExp => /(?<!\d)(?<!\d-)(?:\d{3}[ \u00a0-]\d{2}|\d{5})(?!\d)(?!-\d)/g;

/** True when the five digits at `start` are a postal code and not a value. */
const isPostalCode = (text: string, start: number, end: number): boolean => {
  const before = text.slice(Math.max(0, start - 24), start);
  if (LABELLED_POSTAL.test(before)) return true;
  if (!BEFORE_POSTAL.test(before)) return false;

  const after = /^[ \t\u00a0,]+(\p{L}[\p{L}-]+)/u.exec(text.slice(end, end + 40));
  if (after === null) return false;
  const town = after[1] ?? "";
  if (UNIT_AFTER.test(town)) return false;
  const afterComma = /,[ \t\u00a0]*$/.test(before);
  // A round figure with no space is a dose far more often than a postal code.
  if (!afterComma && /^\d{2}000$/.test(text.slice(start, end))) return false;
  return afterComma || /^\p{Lu}/u.test(town);
};

type Masked = { text: string; masked: MaskedSpan[]; starts: number[] };

/** Masks one piece of text. `starts` counts from the start of the piece. */
const maskText = (body: string): Masked => {
  const spans: Span[] = [];

  // A later kind must not eat part of a number an earlier kind already claimed:
  // that is what keeps a personnummer from being read as a phone number.
  const overlaps = (start: number, end: number): boolean =>
    spans.some((span) => start < span.end && end > span.start);

  /** `lengthOf` says how much of the match is the number, or null for none of it. */
  const take = (pattern: RegExp, kindFor: (original: string) => MaskKind | null, lengthOf?: (run: string) => number | null): void => {
    for (const match of body.matchAll(pattern)) {
      const start = match.index;
      const length = lengthOf === undefined ? match[0].length : lengthOf(match[0]);
      if (length === null) continue;
      const end = start + length;
      if (overlaps(start, end)) continue;
      const kind = kindFor(body.slice(start, end));
      if (kind === null) continue;
      spans.push({ start, end, kind });
    }
  };

  take(personnummerPattern(), personnummerKind);
  take(EMAIL_PATTERN, () => "e-post");
  take(swedishPhonePattern(), () => "telefon", swedishPhoneLength);
  take(foreignPhonePattern(), () => "telefon", foreignPhoneLength);
  for (const match of body.matchAll(postalPattern())) {
    const start = match.index;
    const end = start + match[0].length;
    if (!overlaps(start, end) && isPostalCode(body, start, end)) spans.push({ start, end, kind: "postnummer" });
  }

  const ordered = spans.slice().sort((a, b) => a.start - b.start);
  const masked: MaskedSpan[] = [];
  const starts: number[] = [];
  let text = "";
  let cursor = 0;
  for (const span of ordered) {
    const original = body.slice(span.start, span.end);
    const replacement = REPLACEMENTS[span.kind];
    text += body.slice(cursor, span.start);
    starts.push(text.length);
    text += replacement;
    cursor = span.end;
    masked.push({ kind: span.kind, original, replacement });
  }
  text += body.slice(cursor);
  return { text, masked, starts };
};

/**
 * Masks the notes the way a person would black out a paper copy: the obvious
 * identifiers go, everything else stays readable. Names in free text remain, so
 * the result is not anonymous and nothing here claims it is.
 *
 * The title and the date are masked like the note: a pasted note takes its
 * title from the first line, and that line can hold a number too.
 */
export const maskForCopy = (document: SourceDocument): MaskedNote => {
  // Author and issuer are left out on purpose: they identify the caregiver and
  // the writer, and the copy is about the note itself.
  const parts: [string, Masked][] = [
    ["Anteckning: ", maskText(document.title ?? "Anteckning")],
    ["\nDatum: ", maskText(document.date ?? "okänt")],
    ["\n\n", maskText(document.text)],
  ];

  let text = "";
  const masked: MaskedSpan[] = [];
  const starts: number[] = [];
  for (const [lead, part] of parts) {
    text += lead;
    for (const start of part.starts) starts.push(text.length + start);
    masked.push(...part.masked);
    text += part.text;
  }
  return { text, masked, starts };
};
