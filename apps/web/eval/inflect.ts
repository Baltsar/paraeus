// How a word in a note is bent: a glossary that holds "hypertoni" should answer
// "hypertonin" too, or the curve would ask for one entry per form a writer
// happened to use. The endings are the ones Swedish nouns and adjectives take
// most often. They are blind to part of speech on purpose: the curve measures
// the glossary, not the grammar, and a form that no note holds costs nothing.
//
// A word is bent only when it is one lower-case word of some length. An
// abbreviation ("MR", "BT"), a code ("HbA1c"), a number ("12") and a phrase
// ("vänster arm") are written the same way everywhere, so a suffix on them
// would only invent words.

const NOUN_ENDINGS: readonly string[] = [
  "n",
  "en",
  "et",
  "er",
  "erna",
  "ar",
  "arna",
  "or",
  "orna",
  "na",
  "s",
  "ens",
  "ets",
];

const ADJECTIVE_ENDINGS: readonly string[] = ["t", "a"];

const MIN_LENGTH = 4;

// The final a is dropped before these, so "flicka" gives "flickan", "flickor"
// and "flickorna" rather than "flickaan" and "flickaor".
const A_STEM_ENDINGS: readonly string[] = ["an", "or", "orna"];

const DIGIT = /\d/u;

const WHITESPACE = /\s/u;

const canInflect = (word: string): boolean =>
  word.length >= MIN_LENGTH &&
  !WHITESPACE.test(word) &&
  !DIGIT.test(word) &&
  // Any upper-case letter means a name, a code or an abbreviation; comparing
  // against the lower-case form catches every Swedish and Latin letter at once.
  word === word.toLowerCase();

/**
 * The word and the forms it commonly takes, lower-cased and without repeats.
 * A word that cannot be bent (a phrase, a code, a number, an abbreviation or
 * one under four letters) comes back as itself, lower-cased.
 */
export const inflect = (word: string): string[] => {
  const base = word.toLowerCase();
  if (!canInflect(word)) return [base];

  const forms = new Set<string>([base]);

  for (const ending of NOUN_ENDINGS) forms.add(`${base}${ending}`);
  for (const ending of ADJECTIVE_ENDINGS) forms.add(`${base}${ending}`);

  if (base.endsWith("a")) {
    const stem = base.slice(0, -1);
    for (const ending of A_STEM_ENDINGS) forms.add(`${stem}${ending}`);
  }

  // A word ending in e keeps its definite n from the noun list and adds a
  // plural r. The rules that also name et and en (om, um), n and er (i) and t
  // and a (isk) ask for endings the two lists already hold, so the set drops
  // the repeat.
  if (base.endsWith("e")) forms.add(`${base}r`);

  return [...forms];
};
