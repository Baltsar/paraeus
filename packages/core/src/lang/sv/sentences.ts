import type { Sentence, SourceDocument } from "../../model";
import { svAbbreviations, svHeadings } from "./headings";

const HEADINGS_LONGEST_FIRST = [...svHeadings].sort((a, b) => b.length - a.length);
const ABBREVIATIONS = new Set(svAbbreviations.map((abbreviation) => abbreviation.toLowerCase()));

const isSpace = (char: string): boolean =>
  char === " " || char === "\t" || char === "\r" || char === "\f" || char === "\v";

const isWordChar = (char: string): boolean => /[\p{L}\p{N}]/u.test(char);

const isUpperCaseOrDigit = (char: string): boolean => /\p{Lu}/u.test(char) || /\d/.test(char);

// The token that ends at a period, so "p.g.a." can be told apart from "fall.".
const tokenEndingAt = (text: string, index: number): string => {
  let start = index;
  while (start > 0 && !isSpace(text[start - 1] ?? "")) start--;
  return text.slice(start, index + 1);
};

// Abbreviations are matched case-insensitively and may be wrapped in punctuation,
// as in "(t.ex.". The character before the abbreviation must not be a word
// character, so "fotbollskl." still ends a sentence.
const isAbbreviation = (token: string): boolean => {
  const lower = token.toLowerCase();
  if (ABBREVIATIONS.has(lower)) return true;
  for (const abbreviation of ABBREVIATIONS) {
    if (!lower.endsWith(abbreviation)) continue;
    const before = lower[lower.length - abbreviation.length - 1];
    if (before !== undefined && !isWordChar(before)) return true;
  }
  return false;
};

const endsSentence = (text: string, index: number): boolean => {
  const char = text[index];
  if (char !== "." && char !== "?" && char !== "!") return false;

  let next = index + 1;
  if (!isSpace(text[next] ?? "")) return false;
  while (next < text.length && isSpace(text[next] ?? "")) next++;
  // A punctuation mark followed only by spaces is closed by the line end.
  if (next >= text.length) return false;
  if (!isUpperCaseOrDigit(text[next] ?? "")) return false;

  return !(char === "." && isAbbreviation(tokenEndingAt(text, index)));
};

type HeadingMatch = { section: string; restStart: number };

// A heading is either followed by a colon, with the rest of the line belonging
// to the new section, or stands alone on its line. Without that rule a sentence
// such as "Behandling med Alvedon fortsätter." would lose its first word.
const matchHeading = (line: string): HeadingMatch | null => {
  const leading = line.match(/^\s*/)?.[0].length ?? 0;
  for (const heading of HEADINGS_LONGEST_FIRST) {
    if (!line.slice(leading).toLowerCase().startsWith(heading.toLowerCase())) continue;
    const after = line[leading + heading.length];
    if (after !== undefined && isWordChar(after)) continue;

    let restStart = leading + heading.length;
    while (restStart < line.length && isSpace(line[restStart] ?? "")) restStart++;
    if (line[restStart] === ":") return { section: heading, restStart: restStart + 1 };
    if (restStart === line.length) return { section: heading, restStart };
  }
  return null;
};

/**
 * Splits a note into sentences. Offsets point into doc.text, so the view can
 * highlight the original text without re-reading the split.
 */
export function splitSentences(doc: SourceDocument): Sentence[] {
  const sentences: Sentence[] = [];
  let section: string | null = null;
  let offset = 0;

  for (const line of doc.text.split("\n")) {
    const lineStart = offset;
    offset += line.length + 1;

    const heading = matchHeading(line);
    const content = heading === null ? line : line.slice(heading.restStart);
    const contentStart = heading === null ? lineStart : lineStart + heading.restStart;
    if (heading !== null) section = heading.section;

    const addSentence = (from: number, to: number): void => {
      const raw = content.slice(from, to);
      const text = raw.trim();
      if (text === "") return;
      const leading = raw.length - raw.trimStart().length;
      const start = contentStart + from + leading;
      const index = sentences.length;
      sentences.push({
        id: `${doc.id}:${index}`,
        documentId: doc.id,
        index,
        start,
        end: start + text.length,
        text,
        section,
      });
    };

    let cursor = 0;
    for (let index = 0; index < content.length; index++) {
      if (endsSentence(content, index)) {
        addSentence(cursor, index + 1);
        cursor = index + 1;
      }
    }
    // The end of a line also ends a sentence.
    addSentence(cursor, content.length);
  }

  return sentences;
}
