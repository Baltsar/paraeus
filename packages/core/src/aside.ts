import type { Annotation } from "./model";

/**
 * Why a mention of a place is no finding on the person's own body: the note
 * rules it out or calls it normal, or it is a relative's. The place is then
 * dimmed and labelled, never hidden.
 *
 * Every form below has to fill a whole clause, so one unexpected word keeps the
 * light on: hiding a real finding is worse than one mention too many (the
 * design of 2026-12-01). The list is closed, and a new form needs a blind
 * review first.
 */
export type Aside = "ruled-out" | "relative";

type Span = Pick<Annotation, "start" | "end">;

const GAP = "[ \\t\\u00a0]+";
const OPTIONAL_GAP = "[ \\t\\u00a0]*";
const WORD_START = "(?<![\\p{L}\\p{N}])";
const WORD_END = "(?![\\p{L}\\p{N}])";

// A clause ends at a stop or a turn. "Eller" goes on with the same negation:
// "ingen smärta i bröstet eller buken".
const CLAUSE_END = new RegExp(`[,;:.!?]|${WORD_START}(?:och|men|dock|samt|medan|resp)${WORD_END}`, "giu");

// "Ingen ömhet utom över L1": an exception anywhere in the sentence cancels
// every form, as it does for a relative.
const EXCEPTION = new RegExp(`${WORD_START}(?:utom|förutom|bortsett|undantag)${WORD_END}`, "iu");

const SIDE = "(?:höger|vänster|högra|vänstra|hö|vä|båda|bägge)";

// What may be ruled out: a symptom, an injury or a disease, also as the end of
// a compound ("bröstsmärta", "skallfraktur", "hjärt-kärlsjukdom"). Never puls,
// känsel, reflexer, rörlighet, andningsljud or förbättring: their absence is
// the finding itself.
const RULED_OUT_WORD =
  "(?:\\p{L}+-)*\\p{L}*(?:smärt\\p{L}*|ömhet|svullnad\\p{L}*|rodnad|värk\\p{L}*|besvär|klåda|utslag|blödning\\p{L}*|" +
  "fraktur\\p{L}*|luxation\\p{L}*|andnöd|hosta|feber|infarkt|svikt|fel|sjukdom\\p{L}*|cancer|tumör\\p{L}*|" +
  "inflammation\\p{L}*|emboli\\p{L}*|bråck|artros|pneumoni|infektion\\p{L}*)";

// After "misstanke om" or "misstänkta" any one word: the care team says it does
// not suspect it.
const ANY_WORD = "(?:\\p{L}+-)*\\p{L}+";

const PLACE_WORD = "[\\p{L}\\p{N}]+";
// "i höger knä", "i bakre skallgropen".
const POSITION = `(?:${GAP}(?:${SIDE}|bakre|främre|övre|nedre))?`;
const WHERE = `(?:${GAP}(?:i|över|på|vid|från|av)${POSITION}${GAP}${PLACE_WORD}(?:${GAP}eller(?:${GAP}(?:i|över|på|vid|från))?${POSITION}${GAP}${PLACE_WORD})*)?`;

// Never "ingen tidigare" or "ingen känd": the past can be clear while today is
// not, as in "Ingen tidigare smärta i ländryggen, debuterade akut i går".
const NEGATION = "(?:ingen|inget|inga)";

// "Ingen smärta i bröstet", "Inga tecken till hjärtsvikt", "Ingen misstanke om
// pneumoni i höger lunga". The whole clause, nothing more.
const NEGATED_CLAUSE = new RegExp(
  `^${NEGATION}(?:` +
    `(?:${GAP}tecken${GAP}(?:på|till))?${GAP}${RULED_OUT_WORD}` +
    `|${GAP}(?:misstanke${GAP}om|misstänkta?)${GAP}${ANY_WORD}` +
    `)${WHERE}$`,
  "iu",
);

// One item of a status line that says nothing is wrong. "Inga andningsljud" is
// a finding, so a denied item has its own short list.
// The longer items come first, so "normala andningsljud" is never read as
// "normala" alone.
const NORMAL_ITEM =
  `(?:(?:vesikulärt|vesikulära|normala)${GAP}andningsljud|` +
  "ua|u\\.a\\.?|u a|utan anm(?:ärkning|\\.)?|normalt|normala|normal|mjuk|oömt|oöma|oöm|rr|regelbunden(?: rytm)?|" +
  `(?:ingen|inga|inget)(?:${GAP}tecken${GAP}(?:på|till))?${GAP}(?:${RULED_OUT_WORD}|blåsljud|biljud|resistens(?:er)?|rassel|ronki|ödem))` +
  `(?:${GAP}(?:bilat\\.?|bilateralt|bilaterellt|sidlika|hö${OPTIONAL_GAP}=${OPTIONAL_GAP}vä|höger${OPTIONAL_GAP}=${OPTIONAL_GAP}vänster))?(?![\\p{L}\\p{N}])`;

// "Buk: mjuk, oöm", "Hjärta: RR, inga blåsljud", "Lungor u.a.". The items fill
// the rest of the sentence, or stop where the next place begins: "Hals ua,
// hjärta RR". "Buk: mjuk, oöm, öm i höger fossa" stays lit.
const NORMAL_LIST = `${OPTIONAL_GAP}:?${OPTIONAL_GAP}${NORMAL_ITEM}(?:(?:${OPTIONAL_GAP},${OPTIONAL_GAP}|${GAP}och${GAP})${NORMAL_ITEM})*`;
const NORMAL_STATUS = new RegExp(`^${NORMAL_LIST}`, "iu");
const SENTENCE_END = new RegExp(`^${OPTIONAL_GAP}[.!;]?${OPTIONAL_GAP}$`, "u");
// "Lungor u.a. Knät svullet.": the splitter keeps a short form's point inside
// the sentence, so a new one may begin after it.
const NEW_SENTENCE = new RegExp(`^(?:\\.)?${GAP}\\p{Lu}`, "u");
const NEXT_PLACE = new RegExp(`^${OPTIONAL_GAP}[,;]${OPTIONAL_GAP}$`, "u");
const PLACE_JOIN = new RegExp(`^${OPTIONAL_GAP}(?:,|/|och)${OPTIONAL_GAP}$`, "iu");

// The bounds of the clause around a mention.
const clauseOf = (sentence: string, mention: Span): { start: number; end: number } => {
  let start = 0;
  let end = sentence.length;
  for (const match of sentence.matchAll(CLAUSE_END)) {
    if (match.index === undefined) continue;
    const matchEnd = match.index + match[0].length;
    if (matchEnd <= mention.start) start = matchEnd;
    else if (match.index >= mention.end) {
      end = match.index;
      break;
    }
  }
  return { start, end };
};

const clauseAround = (sentence: string, mention: Span): string => {
  const { start, end } = clauseOf(sentence, mention);
  return sentence.slice(start, end).trim();
};

// A status line opens with its place, perhaps after a side: "Höger knä: ingen
// svullnad". "Svullnad i knät, mjuk och oöm" is a finding, so a place after
// other words in its clause never starts one.
const OPENS_WITH_PLACE = new RegExp(`^(?:${SIDE})?$`, "iu");

const opensClause = (sentence: string, mention: Span, places: readonly Span[]): boolean => {
  let first = mention;
  for (;;) {
    const joined = places.find((place) => place.end <= first.start && PLACE_JOIN.test(sentence.slice(place.end, first.start)));
    if (joined === undefined) break;
    first = joined;
  }
  const { start } = clauseOf(sentence, first);
  return OPENS_WITH_PLACE.test(sentence.slice(start, first.start).trim());
};

// Where a status list for this place begins: after the place itself and any
// places joined to it ("Hjärta och lungor: ua").
const statusStart = (sentence: string, mention: Span, places: readonly Span[]): number => {
  let at = mention.end;
  const after = places.filter((place) => place.start >= mention.end).sort((a, b) => a.start - b.start);
  for (const place of after) {
    if (!PLACE_JOIN.test(sentence.slice(at, place.start))) break;
    at = place.end;
  }
  return at;
};

const isNormalStatus = (sentence: string, mention: Span, places: readonly Span[]): boolean => {
  if (!opensClause(sentence, mention, places)) return false;
  const from = statusStart(sentence, mention, places);
  const rest = sentence.slice(from);
  const match = NORMAL_STATUS.exec(rest);
  if (match === null) return false;
  const tail = rest.slice(match[0].length);
  if (SENTENCE_END.test(tail) || NEW_SENTENCE.test(tail)) return true;
  // The list stops at a comma only when the next place begins right after it.
  const next = from + match[0].length;
  return places.some((place) => place.start > next && NEXT_PLACE.test(sentence.slice(next, place.start)));
};

// A ruled-out clause speaks for its place only when nothing else in the
// sentence may be about that place without naming it: "Ingen rodnad i armen,
// svullen och varm" is a finding. Each other clause has to name a place of its
// own, rule something out itself, or be a heading before a colon.
const othersLeaveItAlone = (sentence: string, mention: Span, places: readonly Span[]): boolean => {
  let start = 0;
  const clauses: { start: number; end: number; heading: boolean }[] = [];
  for (const match of sentence.matchAll(CLAUSE_END)) {
    if (match.index === undefined) continue;
    clauses.push({ start, end: match.index, heading: match[0] === ":" });
    start = match.index + match[0].length;
  }
  clauses.push({ start, end: sentence.length, heading: false });
  return clauses.every((clause) => {
    if (clause.start <= mention.start && mention.end <= clause.end) return true;
    const text = sentence.slice(clause.start, clause.end).trim();
    if (text === "" || (clause.heading && clause.end <= mention.start)) return true;
    if (places.some((place) => clause.start <= place.start && place.end <= clause.end)) return true;
    return NEGATED_CLAUSE.test(text);
  });
};

/**
 * Whether the mention at `start` to `end` of `sentence` is aside, and why.
 * `places` are the sentence's place mentions, so a status line naming several
 * places reads right; without them each place is read alone.
 */
export const asideOf = (
  sentence: string,
  mention: Pick<Annotation, "start" | "end" | "about">,
  places: readonly Span[] = [],
): Aside | null => {
  if (mention.about === "relative") return "relative";
  if (EXCEPTION.test(sentence)) return null;
  if (NEGATED_CLAUSE.test(clauseAround(sentence, mention)) && othersLeaveItAlone(sentence, mention, places)) {
    return "ruled-out";
  }
  return isNormalStatus(sentence, mention, places) ? "ruled-out" : null;
};

// A year on its own, not part of a date such as 2009-05-01 or a range, and not
// an amount: "Blödning 2000 ml i buken" is today's finding.
const YEAR =
  /(?<![\p{L}\p{N}\-/.])(?:19|20)\d{2}(?![\p{N}\-/])(?![ \t\u00a0]*(?:ml|dl|l|µl|g|kg|mg|µg|mm|cm|m|mmol|µmol|nmol|pmol|E|IE|U|%|st|ggr|gånger|kcal|min|tim|timmar|dagar|veckor)(?![\p{L}\p{N}]))/gu;
// "Ont i knät sedan 2019" and "Domningar 2021, oförändrat" are still going on,
// and "nu" brings the clause to today: "Operation i buken 2012 med nu
// uppkommet bråck i buken".
const ONGOING = new RegExp(`${WORD_START}(?:sedan|sen|från|fr\\.o\\.m|t\\.o\\.m|efter|nu|numera|åter|kvarstår|kvarstående|oförändrat|oförändrad|fortsatt|fortfarande)${WORD_END}`, "iu");

/**
 * The year the note gives for a mention, when it is earlier than the note
 * itself: "Hjärtinfarkt 2009." in a note from 2026. The mention stays lit, since
 * an old infarction is still part of the person's situation; it is only shown
 * as earlier, so it is not read as today's finding.
 */
export const earlierYearOf = (sentence: string, mention: Span, noteDate: string | null): number | null => {
  const noteYear = noteDate === null ? Number.NaN : Number(noteDate.slice(0, 4));
  if (Number.isNaN(noteYear)) return null;
  const { start, end } = clauseOf(sentence, mention);
  const clause = sentence.slice(start, end);
  if (ONGOING.test(clause)) return null;
  for (const match of clause.matchAll(YEAR)) {
    const year = Number(match[0]);
    if (year < noteYear) return year;
  }
  return null;
};
