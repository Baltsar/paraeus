import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { inflect } from "./inflect";

// A candidate is one word the notes label as hard and the number of notes whose
// text holds it. The glossary is bought from the top of that list, so the curve
// asks what a glossary of a given size would cover in notes it has not read.
//
// `word` is lower-cased and tells candidates apart. `form` is how the notes
// write it, because the spelling is all that tells a code from a word: "NSTEMI"
// must not be bent into "nstemin". `exactCase` is set on the short forms that
// match only as they are written.
export type Candidate = { word: string; form: string; notes: number; exactCase?: true };

export type LabelledWords = { hardWords: string[] };

export type CorpusNote = LabelledWords & { text: string };

export type Spread = { min: number; max: number };

export type SubsampleRow = { notes: number; words: number; share: number };

export type MissedKinds = { phrases: number; short: number; rest: number; inText: number };

// Gives the next number from zero up to, but not including, one.
export type Random = () => number;

// A glossary is bought in blocks, so the size needed is rounded up to one.
const STEP = 50;

// The share of the draws left out at each end of a bootstrap.
const TAIL = 0.05;

const SHORT_WORD_LETTERS = 5;

const NOTES_FOLDER = "notes";

const SHORT_FORMS_FILE = "short-forms.json";

// Units and measures are read the same way in every note and explain nothing a
// reader does not already know, so they never earn a glossary entry. They are
// dropped here, where the list is first built, and not inside the curve: the
// curve must be able to measure any list it is handed.
const UNIT_WORDS: ReadonlySet<string> = new Set([
  "mg",
  "g",
  "kg",
  "µg",
  "ug",
  "mcg",
  "ml",
  "cl",
  "dl",
  "l",
  "mmol",
  "µmol",
  "umol",
  "mol",
  "meq",
  "mmhg",
  "kpa",
  "procent",
  "%",
  "sek",
  "min",
  "tim",
  "timmar",
  "dygn",
  "vecka",
  "veckor",
  "månad",
  "månader",
  "år",
  "bpm",
  "mg/dl",
  "mmol/l",
  "mg/l",
  "l/min",
  "ml/min",
  "g/dygn",
]);

const LETTER = /\p{L}/u;

const LETTERS = /\p{L}/gu;

const UPPER_LETTERS = /\p{Lu}/gu;

const DIGIT = /\p{N}/u;

const WHITESPACE = /\s/u;

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

const TOKENS = /[\p{L}\p{N}]+/gu;

const lower = (word: string): string => word.toLowerCase();

// A word that holds no letter ("12", "158/92", "2026-12-01") or that is a unit
// is not a word a glossary explains.
const isMeasured = (word: string): boolean => !LETTER.test(word) || UNIT_WORDS.has(word);

// A word counts one time per note, however often the note writes it; a note
// that repeats a word must not push it up the list.
const wordsOfNote = (note: LabelledWords): string[] => [...new Set(note.hardWords.map(lower))];

const compareText = (first: string, second: string): number => (first < second ? -1 : first > second ? 1 : 0);

const byNotesThenWord = (first: Candidate, second: Candidate): number =>
  first.notes === second.notes ? compareText(first.word, second.word) : second.notes - first.notes;

// One way a word may stand in a text. The text is searched by the first run of
// letters and digits in it, and `lead` is how far into the form that run is.
type Pattern = { word: string; form: string; lead: number };

type Patterns = ReadonlyMap<string, readonly Pattern[]>;

// Asking every note for every form of every word would be slow enough to make
// the subsamples a wait, so the forms are found by their first token instead.
const patternsOf = (forms: Iterable<readonly [word: string, form: string]>): Patterns => {
  const patterns = new Map<string, Pattern[]>();
  for (const [word, form] of forms) {
    const [first] = form.matchAll(TOKENS);
    // Without a letter or a digit there is nothing that can bound the form.
    if (first === undefined) continue;
    const pattern: Pattern = { word, form, lead: first.index };
    const known = patterns.get(first[0]);
    if (known === undefined) {
      patterns.set(first[0], [pattern]);
    } else {
      known.push(pattern);
    }
  }
  return patterns;
};

const isBounded = (text: string, start: number, end: number): boolean =>
  !LETTER_OR_DIGIT.test(text.charAt(start - 1)) && !LETTER_OR_DIGIT.test(text.charAt(end));

// Every place a form stands in the text as a whole token sequence, with the
// spelling the text has there. Only a letter or a digit bounds it, so "CRP" is
// in "CRP-stegring" and not in "CRP2", and a phrase is found only whole.
const occurrencesIn = (text: string, patterns: Patterns): { word: string; spelling: string }[] => {
  const found: { word: string; spelling: string }[] = [];
  for (const token of text.matchAll(TOKENS)) {
    for (const { word, form, lead } of patterns.get(lower(token[0])) ?? []) {
      const start = token.index - lead;
      const end = start + form.length;
      const spelling = text.slice(Math.max(0, start), end);
      if (lower(spelling) === form && isBounded(text, start, end)) found.push({ word, spelling });
    }
  }
  return found;
};

const upperLettersIn = (spelling: string): number => spelling.match(UPPER_LETTERS)?.length ?? 0;

// Two spellings can be equally common. A word also stands first in a sentence,
// while a code is hardly ever written in lower case, so the one with fewer
// upper-case letters is the better sign of what the word is.
const mostCommon = (spellings: ReadonlyMap<string, number>): string => {
  const [best] = [...spellings].sort(
    ([first, firstCount], [second, secondCount]) =>
      secondCount - firstCount || upperLettersIn(first) - upperLettersIn(second) || compareText(first, second),
  );
  if (best === undefined) throw new Error("A word without a spelling cannot be a candidate.");
  return best[0];
};

// The word as the texts write it most often. The labels are where a word comes
// from, so their spelling is known from the start, but the texts decide: they
// are many more, and they are what the ranking counts.
const formsOf = (notes: readonly CorpusNote[]): Map<string, string> => {
  const spellings = new Map<string, Map<string, number>>();
  for (const note of notes) {
    for (const label of note.hardWords) {
      const word = lower(label);
      if (isMeasured(word)) continue;
      const known = spellings.get(word) ?? new Map<string, number>();
      known.set(label, 0);
      spellings.set(word, known);
    }
  }

  const patterns = patternsOf([...spellings.keys()].map((word) => [word, word] as const));
  for (const note of notes) {
    for (const { word, spelling } of occurrencesIn(note.text, patterns)) {
      const known = spellings.get(word);
      known?.set(spelling, (known.get(spelling) ?? 0) + 1);
    }
  }

  return new Map([...spellings].map(([word, known]): [string, string] => [word, mostCommon(known)]));
};

/**
 * Every word the notes label, with the number of notes whose text holds it or a
 * form it bends into. A label only says that some model found the word hard in
 * that note; the texts say how many notes an entry would answer. Most notes
 * first, ties broken by the word, with numbers, dates and units left out.
 */
export const rankCandidates = (notes: readonly CorpusNote[]): Candidate[] => {
  const forms = formsOf(notes);
  const patterns = patternsOf(
    [...forms].flatMap(([word, form]) => inflect(form).map((bent): [string, string] => [word, bent])),
  );

  const counts = new Map<string, number>();
  for (const note of notes) {
    const held = new Set(occurrencesIn(note.text, patterns).map((occurrence) => occurrence.word));
    for (const word of held) counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  return [...forms]
    .map(([word, form]): Candidate => ({ word, form, notes: counts.get(word) ?? 0 }))
    .sort(byNotesThenWord);
};

/**
 * The short forms before every candidate, because one entry answers many notes.
 * A short form with an upper-case letter means what it means only as written
 * ("AF" is not "af"), so it drops a candidate only when the corpus writes that
 * one the same way; any other short form drops the word in every casing.
 */
export const shortFormsFirst = (shortForms: readonly string[], candidates: readonly Candidate[]): Candidate[] => {
  const taken = new Set(shortForms);
  return [
    ...[...taken].map((form): Candidate => {
      const word = lower(form);
      const entry: Candidate = { word, form, notes: Infinity };
      return form === word ? entry : { ...entry, exactCase: true };
    }),
    // The set holds an upper-case short form only as written, so a word in
    // lower case can only meet a short form that has no case of its own.
    ...candidates.filter(({ word, form }) => !taken.has(form) && !taken.has(word)),
  ];
};

// `forms` are lower-cased and met by a word in any casing; `exact` only by a
// word that is written the same way.
type Glossary = { forms: ReadonlySet<string>; exact: ReadonlySet<string> };

// The first `size` candidates as a glossary would hold them: every form their
// spelling bends into. The lower-cased word is never bent, or a code would be.
const glossaryOf = (candidates: readonly Candidate[], size: number): Glossary => {
  const forms = new Set<string>();
  const exact = new Set<string>();
  for (const { form, exactCase } of candidates.slice(0, Math.max(0, Math.trunc(size)))) {
    if (exactCase) {
      exact.add(form);
    } else {
      for (const bent of inflect(form)) forms.add(bent);
    }
  }
  return { forms, exact };
};

type Coverage = { covered: number; total: number; missed: string[] };

// Each word in lower case with every spelling the notes give it, so that it is
// counted once while a short form can still be held to the spelling.
const spellingsOf = (hardWords: readonly string[]): Map<string, Set<string>> => {
  const kept = new Map<string, Set<string>>();
  for (const word of hardWords) {
    const key = lower(word);
    kept.set(key, (kept.get(key) ?? new Set<string>()).add(word));
  }
  return kept;
};

const coveredBy = ({ forms, exact }: Glossary, hardWords: readonly string[]): Coverage => {
  const distinct = spellingsOf(hardWords);
  // A word written in two ways is covered by the short forms only when both
  // ways are, as the scorer asks of a word that stands in two notes.
  const missed = [...distinct]
    .filter(([key, spellings]) => !forms.has(key) && ![...spellings].every((spelling) => exact.has(spelling)))
    .map(([key]) => key);

  return { covered: distinct.size - missed.length, total: distinct.size, missed };
};

// No words means nothing to cover; zero is the honest report, not a division
// by zero.
const shareOf = ({ covered, total }: Coverage): number => (total === 0 ? 0 : covered / total);

/**
 * How many of the distinct hard words a glossary of the first `size`
 * candidates covers. A word is covered when it is a candidate or a form a
 * candidate bends into. It is never bent itself: an entry in the plural does not
 * answer the singular. Only whole words count: a phrase in a note is covered by
 * a phrase of the glossary, never by its pieces.
 */
export const coverage = (candidates: readonly Candidate[], hardWords: readonly string[], size: number): Coverage =>
  coveredBy(glossaryOf(candidates, size), hardWords);

/**
 * The smallest glossary, in steps of 50, that covers `share` of the hard words,
 * or null when the whole list falls short. The last step is the whole list, so
 * a list that is not a multiple of 50 still has an end.
 */
export const neededFor = (
  candidates: readonly Candidate[],
  hardWords: readonly string[],
  share: number,
): number | null => {
  const total = candidates.length;
  const reaches = (size: number): boolean => {
    const result = coverage(candidates, hardWords, size);
    // A run with no hard words asks nothing of the glossary, so every size
    // reaches any share.
    return result.total === 0 || result.covered / result.total >= share;
  };

  for (let size = Math.min(STEP, total); size < total; size = Math.min(size + STEP, total)) {
    if (reaches(size)) return size;
  }

  return reaches(total) ? total : null;
};

/**
 * A small generator (mulberry32) that gives the same numbers for the same seed.
 * Math.random cannot be seeded, and a report nobody can repeat cannot be
 * checked.
 */
export const seededRandom = (seed: number): Random => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
};

const indexBelow = (length: number, random: Random): number => Math.floor(random() * length);

// Draws without replacement until nothing is left, which is a fair shuffle.
const shuffled = <Item>(items: readonly Item[], random: Random): Item[] => {
  const left = [...items];
  return items.flatMap(() => left.splice(indexBelow(left.length, random), 1));
};

/**
 * The candidates in a random order that the ranking could as well have given:
 * only those with equal notes change places.
 */
export const shuffleTies = (candidates: readonly Candidate[], random: Random): Candidate[] => {
  const groups = new Map<number, Candidate[]>();
  for (const candidate of candidates) {
    const group = groups.get(candidate.notes);
    if (group === undefined) {
      groups.set(candidate.notes, [candidate]);
    } else {
      group.push(candidate);
    }
  }
  return [...groups.values()].flatMap((group) => shuffled(group, random));
};

/**
 * The lowest and the highest share each size covers over random orders of the
 * tied candidates. Most candidates stand in one note, so where a size cuts the
 * list among them is the alphabet's choice and not a finding.
 */
export const tieSpread = (
  candidates: readonly Candidate[],
  hardWords: readonly string[],
  sizes: readonly number[],
  draws: number,
  random: Random,
): Spread[] => {
  const orders = Array.from({ length: draws }, () => shuffleTies(candidates, random));
  return sizes.map((size) => {
    const shares = orders.map((order) => shareOf(coverage(order, hardWords, size)));
    return { min: Math.min(...shares), max: Math.max(...shares) };
  });
};

// The nearest-rank percentile: the smallest value that at least `share` of the
// values do not exceed.
const percentile = (sorted: readonly number[], share: number): number =>
  sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)] ?? 0;

/**
 * The 5th and the 95th percentile of the share the whole list covers, over
 * random draws of as many notes as the set has, with replacement. The set is a
 * few notes by a few hands, so this says how much the share rests on which.
 */
export const bootstrapShare = (
  candidates: readonly Candidate[],
  notes: readonly LabelledWords[],
  draws: number,
  random: Random,
): { low: number; high: number } => {
  const glossary = glossaryOf(candidates, candidates.length);
  const shares = Array.from({ length: draws }, () => {
    const drawn = notes.flatMap(() => notes[indexBelow(notes.length, random)]?.hardWords ?? []);
    return shareOf(coveredBy(glossary, drawn));
  }).sort((first, second) => first - second);

  return { low: percentile(shares, TAIL), high: percentile(shares, 1 - TAIL) };
};

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((total, value) => total + value, 0) / values.length;

/**
 * What a smaller corpus would have given: for each number of notes, the mean
 * number of candidates and the mean share they all cover, over random draws
 * without replacement.
 */
export const subsampleCurve = (
  corpus: readonly CorpusNote[],
  hardWords: readonly string[],
  sizes: readonly number[],
  draws: number,
  random: Random,
): SubsampleRow[] =>
  sizes.map((size) => {
    if (size > corpus.length) throw new Error(`Cannot draw ${size} notes from a corpus of ${corpus.length}.`);
    const lists = Array.from({ length: draws }, () => rankCandidates(shuffled(corpus, random).slice(0, size)));
    return {
      notes: size,
      words: mean(lists.map((list) => list.length)),
      share: mean(lists.map((list) => shareOf(coverage(list, hardWords, list.length)))),
    };
  });

/**
 * The share of the labelled occurrences, each word counted once per note, that
 * are words the notes label at least twice. Good-Turing reads it as the chance
 * that the next labelled word is one the notes already have. It says nothing of
 * how many other words there are, nor of notes written by someone else.
 */
export const shareSeenTwice = (notes: readonly LabelledWords[]): number => {
  const counted = new Map<string, number>();
  for (const note of notes) {
    for (const word of wordsOfNote(note)) counted.set(word, (counted.get(word) ?? 0) + 1);
  }

  let occurrences = 0;
  let once = 0;
  for (const count of counted.values()) {
    occurrences += count;
    if (count === 1) once += 1;
  }

  // No words means nothing to estimate; zero is the honest report, not a
  // division by zero.
  if (occurrences === 0) return 0;
  return 1 - once / occurrences;
};

const isPhrase = (word: string): boolean => WHITESPACE.test(word);

const isShort = (word: string): boolean =>
  DIGIT.test(word) || (word.match(LETTERS)?.length ?? 0) <= SHORT_WORD_LETTERS;

/**
 * What kind of word the list missed. A word has one kind: a phrase, else a word
 * with a digit or at most five letters, else the rest. `inText` counts across
 * them the words that some text holds whole, so that a word the corpus has and
 * nobody labelled is not mistaken for a word it does not have.
 */
export const missedKinds = (missed: readonly string[], texts: readonly string[]): MissedKinds => {
  const patterns = patternsOf(missed.map((word) => [word, lower(word)] as const));
  const inText = new Set(texts.flatMap((text) => occurrencesIn(text, patterns).map((occurrence) => occurrence.word)));
  const phrases = missed.filter(isPhrase);
  const short = missed.filter((word) => !isPhrase(word) && isShort(word));

  return {
    phrases: phrases.length,
    short: short.length,
    rest: missed.length - phrases.length - short.length,
    inText: inText.size,
  };
};

// The two runners read the same corpus, so the reading lives here. A runner
// cannot import the other one without also running it.

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item: unknown) => typeof item === "string");

const hasHardWords = (value: unknown): value is LabelledWords => isStringList(asRecord(value)?.hardWords);

const isCorpusNote = (value: unknown): value is CorpusNote =>
  hasHardWords(value) && typeof asRecord(value)?.text === "string";

const readJson = (path: string, what: string): unknown => {
  if (!existsSync(path)) throw new Error(`${what} is missing: ${path}`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error(`${what} is not valid JSON: ${path}`);
  }
};

const readList = <Item>(
  path: string,
  what: string,
  isItem: (value: unknown) => value is Item,
  item: string,
): Item[] => {
  const value = readJson(path, what);
  if (!Array.isArray(value)) throw new Error(`${what} must be a list.`);
  return (value as unknown[]).map((entry) => {
    if (!isItem(entry)) throw new Error(`${what} holds something that is not ${item}.`);
    return entry;
  });
};

/**
 * Why a run that needs the corpus is skipped, or null when GLOSSARY_CORPUS is
 * set. The corpus is not always at hand, so `pnpm eval` without it skips these
 * runs and says so; a skip is never reported as a result.
 */
export const missingCorpus = (name: string): string | null => {
  const value = process.env[name];
  return value === undefined || value.trim() === "" ? `${name} is not set, so this run is skipped. Set it to the folder with notes/.` : null;
};

/** The value of an environment variable a runner cannot do without. */
export const requiredEnv = (name: string, what: string): string => {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`${name} is not set. It must name ${what}.`);
  }
  return value;
};

/**
 * Every note in the corpus folder. Each file is a list of notes from one part
 * of care. A file that cannot be read stops the run: a curve over a partial
 * corpus would look good for no reason.
 */
export const readCorpus = (folder: string): CorpusNote[] => {
  const notesFolder = join(folder, NOTES_FOLDER);
  if (!existsSync(notesFolder)) throw new Error(`The corpus has no ${NOTES_FOLDER} folder: ${notesFolder}`);

  const files = readdirSync(notesFolder)
    .filter((name) => name.endsWith(".json"))
    .sort();
  if (files.length === 0) throw new Error(`The corpus holds no notes: ${notesFolder}`);

  return files.flatMap((name) =>
    readList(join(notesFolder, name), `The corpus file ${name}`, isCorpusNote, "a note with text and hardWords"),
  );
};

/** The short forms that stand beside the corpus, as they are written there. */
export const readShortForms = (folder: string): string[] =>
  readList(
    join(folder, SHORT_FORMS_FILE),
    `${SHORT_FORMS_FILE} in ${folder}`,
    (value): value is string => typeof value === "string",
    "a string",
  );

/** The notes of a test set. Only their hard words are read. */
export const readSet = (path: string): LabelledWords[] =>
  readList(path, "The set", hasHardWords, "a note with hardWords");
