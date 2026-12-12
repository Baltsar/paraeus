import type { About } from "../../model";

// Says when a mention in a note is not about the person: a relative's disease,
// or a ward named after a place. Hiding a real finding is worse than showing
// one mention too many, so this is a closed list of forms, and a relative's
// form counts only when it fills the whole sentence, clause by clause. A clause
// with one unexpected word in it matches nothing. Adding a form, a kin word or
// a disease ending needs a new blind review (the design of 2026-12-01).

// Not \s, which holds line breaks: two lines are not one clause. Two gaps never
// stand side by side in a pattern, so a long run of spaces is read once.
const GAP = "[ \\t\\u00a0]+";
const OPTIONAL_GAP = "[ \\t\\u00a0]*";

// Never mor, mamma, son or dotter: in a maternity note the mother is the
// patient, and in a child's the child.
const KIN = "(?:far|pappa|bror|syster|syskon|farfar|farmor|morfar|mormor)";
const AGE = `\\d{1,3}${GAP}(?:år|års${GAP}ålder)`;

// What may follow a disease in brackets: relatives and an age, nothing else.
const KIN_IN_BRACKETS =
  `\\(${KIN}(?:(?:,${OPTIONAL_GAP}|${GAP}och${GAP})${KIN})*(?:,?${GAP}(?:vid${GAP})?${AGE})?\\)`;

// One word, known as a disease by its ending. Any one word would hide the
// patient's own symptom in "Hereditet med hjärtklappning".
const DISEASE =
  "(?:[a-zåäö]+-)*[a-zåäö]*(?:infarkt|svikt|fel|sjukdom|cancer|tumör|inflammation|emboli|bråck|artros)";

const whole = (source: string): RegExp => new RegExp(`^(?:${source})$`, "iu");

const HEREDITY =
  `(?:Hereditet|Ärftlighet|Släktanamnes)${GAP}(?:för|avseende|med)${GAP}${DISEASE}` +
  `(?:${GAP}hos${GAP}${KIN})?(?:${OPTIONAL_GAP}${KIN_IN_BRACKETS})?`;

const KIN_FIRST = `${KIN}${GAP}(?:hade|har${GAP}haft|fick|dog${GAP}av|opererade?)${GAP}${DISEASE}`;

const RELATIVE = whole(`(?:${HEREDITY}|${KIN_FIRST})\\.?`);

// A line under its own heading is about the family as a whole, whatever words
// follow. There the mother is always a relative: of the pregnant woman in a
// maternity note and of the child at the child health centre (the clinical
// review of 2026-12-06). The heading opens the line, so it is no wrapped tail.
const HEREDITY_LINE = /^(?:Hereditet|Ärftlighet|Släktanamnes)[ \t\u00a0]*:/iu;

// The unit has to follow the place at once. "Knäsvullenhet" ends in "enhet" by
// its spelling only, and "hjärtsviktsmottagning" also names the heart failure
// the patient has. So the lexicon's wildcard is taken away.
const LEXICON_WILDCARD = "\\p{L}*";
const UNIT = "(?:avdelning|mottagning|klinik|konsult|enhet)(?:en|ar|arna|er|erna)?s?";

const EXCEPTIONS: ReadonlySet<string> = new Set(["utom", "förutom", "bortsett", "undantag"]);

const CONTRASTS: ReadonlySet<string> = new Set([
  "men",
  "dock",
  "trots",
  "fortsatt",
  "fortfarande",
  "nu",
  "egen",
  "eget",
  "själv",
  "patienten",
  "patientens",
  "patient",
  "pat",
]);

const isHorizontal = (char: string | undefined): boolean =>
  char === " " || char === "\t" || char === "\r" || char === "\f" || char === "\v" || char === "\u00a0";

const TERMINATORS = new Set([".", "!", "?", ":"]);
const BULLETS = new Set(["•", "·", "▪", "‣", "*"]);
const DASHES = new Set(["-", "–", "—"]);

/** The text of the note on each side of a sentence. */
export type Around = { before: string; after: string };

// A line cut in two by hard wrapping is one sentence to the reader and two to
// the splitter. The line before has to be finished, or empty, or the sentence
// may be the tail of something that is about the patient.
const previousLineIsFinished = (before: string): boolean => {
  let index = before.length;
  while (index > 0 && isHorizontal(before[index - 1])) index -= 1;
  if (index === 0) return true;
  if (before[index - 1] !== "\n") return TERMINATORS.has(before[index - 1] ?? "");
  index -= 1;
  while (index > 0 && isHorizontal(before[index - 1])) index -= 1;
  if (index === 0 || before[index - 1] === "\n") return true;
  return TERMINATORS.has(before[index - 1] ?? "");
};

// The next line has to begin a new sentence, or be empty. A lower-case word, a
// comma or a hyphen joined to a word goes on with this one.
const nextLineBeginsAnew = (after: string): boolean => {
  let index = 0;
  while (isHorizontal(after[index])) index += 1;
  if (index >= after.length) return true;
  if (after[index] === "\n") {
    index += 1;
    while (isHorizontal(after[index])) index += 1;
    if (index >= after.length || after[index] === "\n") return true;
  }
  const first = String.fromCodePoint(after.codePointAt(index) ?? 0);
  if (/\p{Lu}|\p{N}/u.test(first) || BULLETS.has(first)) return true;
  return DASHES.has(first) && isHorizontal(after[index + first.length]);
};

type Clause = { start: number; end: number; text: string; words: string[] };

// A clause ends at a comma, a semicolon or a period with space after it, but
// not inside brackets. An empty clause is kept: it is no form, so a line that
// ends in a comma has not ended.
const clausesOf = (sentence: string): Clause[] => {
  const clauses: Clause[] = [];
  let from = 0;
  let depth = 0;
  const add = (to: number): void => {
    const text = sentence.slice(from, to).trim();
    clauses.push({ start: from, end: to, text, words: text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [] });
  };
  for (let index = 0; index < sentence.length; index += 1) {
    const char = sentence[index];
    if (char === "(") depth += 1;
    if (char === ")" && depth > 0) depth -= 1;
    if (depth > 0) continue;
    if (char === "," || char === ";") {
      add(index);
      from = index + 1;
    } else if (char === "." && /\s/u.test(sentence[index + 1] ?? "")) {
      add(index + 1);
      from = index + 1;
    }
  }
  add(sentence.length);
  return clauses;
};

const opensInContrast = (clause: Clause | undefined): boolean => CONTRASTS.has(clause?.words[0] ?? "");

/** Whom the mention at `start` to `end` is about, or null for the person. */
export type AboutOf = (start: number, end: number) => About | null;

/**
 * Reads each sentence once and then answers for any mention in it.
 * `placePattern` is the packs' own place words as one regular expression source.
 * `around` is the note's text before and after the sentence. A relative is
 * dimmed only when the lines next to it do not go on with it; null means the
 * text is not known, which keeps the relative lit.
 */
export const aboutReader = (placePattern: string): ((sentence: string, around: Around | null) => AboutOf) => {
  // A pattern of no places matches the empty text, which would make "enhet" a
  // unit of it.
  const place = placePattern === "" ? "(?!)" : placePattern.replaceAll(LEXICON_WILDCARD, "");
  const unit = whole(`(?:${place})${UNIT}`);

  return (sentence, around) => {
    const clauses = clausesOf(sentence);
    const hasException = clauses.some(({ words }) => words.some((word) => EXCEPTIONS.has(word)));
    const hasContrast = ({ words }: Clause): boolean => words.some((word) => CONTRASTS.has(word));

    // What another clause says may be about the same place without naming it,
    // so every clause has to be a form.
    const underHeading = HEREDITY_LINE.test(sentence.trimStart());
    const isRelative =
      (underHeading || clauses.every(({ text }) => RELATIVE.test(text))) &&
      !hasException &&
      !clauses.some(hasContrast) &&
      around !== null &&
      (underHeading || previousLineIsFinished(around.before)) &&
      nextLineBeginsAnew(around.after);

    // A ward is never the place of anything else, so its neighbours may say
    // what they like as long as they do not open by taking it back.
    const unitClauses = clauses.filter(
      (clause, index) =>
        !hasException &&
        !hasContrast(clause) &&
        ![clauses[0], clauses[index - 1], clauses[index + 1]].some(opensInContrast),
    );

    return (start, end) => {
      if (!unit.test(sentence.slice(start, end))) return isRelative ? "relative" : null;
      return unitClauses.some((clause) => clause.start <= start && end <= clause.end) ? "care-unit" : null;
    };
  };
};
