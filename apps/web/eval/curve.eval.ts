import { it } from "vitest";
import {
  bootstrapShare,
  coverage,
  missedKinds,
  missingCorpus,
  neededFor,
  rankCandidates,
  readCorpus,
  readSet,
  readShortForms,
  requiredEnv,
  seededRandom,
  shareSeenTwice,
  shortFormsFirst,
  subsampleCurve,
  tieSpread,
  type Candidate,
  type CorpusNote,
  type LabelledWords,
} from "./curve";

// The coverage curve: how much of the hard vocabulary of notes the corpus has
// never seen a glossary of a given size explains. It reads the corpus in
// tools/glossary and a labelled test set and prints numbers. It asserts
// nothing: a curve that moves is a finding to read, not a failing expectation.
//
// GLOSSARY_CORPUS names a folder with notes/*.json and short-forms.json.
// SET names a JSON list of notes that carry hardWords.
//
// The short forms are measured a second time because they are the cheapest
// entries the glossary can hold: one abbreviation answers many notes, so the
// run tells apart a curve that needs words from one that only needs the
// abbreviations first.
//
// Nothing here reaches past the notes that were read. How the curve goes on
// beyond them is not known, so no line is drawn there.

const CORPUS_ENV = "GLOSSARY_CORPUS";

const SET_ENV = "SET";

// The sizes the report always shows, plus the whole list.
const SIZES: readonly number[] = [200, 500, 1000, 1500];

const GOAL = 0.7;

// Every part of the report starts from this seed, so a run repeats, and a part
// that is changed does not move the numbers of the next.
const SEED = 20261201;

const TIE_DRAWS = 20;

const BOOTSTRAP_DRAWS = 1000;

const SUBSAMPLE_SIZES: readonly number[] = [30, 60, 120, 180, 240];

const SUBSAMPLE_DRAWS = 20;

// The subsamples rank the corpus a hundred times over.
const TIMEOUT_MS = 120_000;

// Any result is reported with this sentence, so a number is never read alone.
const STANDING_SENTENCE = "Anteckningarna är påhittade och skrivna av modeller. Riktiga är stökigare.";

const percent = (share: number): string => (share * 100).toFixed(1);

const row = (cells: readonly (string | number)[]): string =>
  `  ${cells.map((cell, index) => String(cell).padStart(index === 0 ? 10 : 8)).join("  ")}`;

const printTable = (title: string, candidates: readonly Candidate[], hardWords: readonly string[]): void => {
  const sizes = [...SIZES.filter((size) => size < candidates.length), candidates.length];
  const spreads = tieSpread(candidates, hardWords, sizes, TIE_DRAWS, seededRandom(SEED));

  console.log(`${title}. Min and max: ${TIE_DRAWS} random orders of candidates with equal notes.`);
  console.log(row(["size", "covered", "total", "percent", "min", "max"]));
  sizes.forEach((size, index) => {
    const { covered, total } = coverage(candidates, hardWords, size);
    const { min, max } = spreads[index] ?? { min: 0, max: 0 };
    const label = size === candidates.length ? `all ${size}` : size;
    console.log(row([label, covered, total, percent(total === 0 ? 0 : covered / total), percent(min), percent(max)]));
  });
};

const printNeeded = (title: string, candidates: readonly Candidate[], hardWords: readonly string[]): void => {
  const needed = neededFor(candidates, hardWords, GOAL);
  const answer = needed === null ? `not reached with all ${candidates.length}` : `${needed} candidates`;
  console.log(`  ${percent(GOAL)} %, ${title}: ${answer}`);
};

const printWholeList = (candidates: readonly Candidate[], testNotes: readonly LabelledWords[]): void => {
  const { covered, total } = coverage(
    candidates,
    testNotes.flatMap((note) => note.hardWords),
    candidates.length,
  );
  const { low, high } = bootstrapShare(candidates, testNotes, BOOTSTRAP_DRAWS, seededRandom(SEED));
  console.log(
    `Share of set words found when the whole corpus is the list: ${percent(total === 0 ? 0 : covered / total)} % (${covered} of ${total}).`,
  );
  console.log(
    `  Bootstrap over the ${testNotes.length} notes, ${BOOTSTRAP_DRAWS} draws: 5th percentile ${percent(low)} %, 95th percentile ${percent(high)} %.`,
  );
};

const printSubsamples = (corpus: readonly CorpusNote[], hardWords: readonly string[]): void => {
  const rows = subsampleCurve(corpus, hardWords, SUBSAMPLE_SIZES, SUBSAMPLE_DRAWS, seededRandom(SEED));
  console.log(`Random subsamples of the notes, mean of ${SUBSAMPLE_DRAWS} draws`);
  console.log(row(["notes", "words", "percent"]));
  for (const { notes, words, share } of rows) console.log(row([notes, words.toFixed(1), percent(share)]));
};

const printMissed = (
  candidates: readonly Candidate[],
  hardWords: readonly string[],
  corpus: readonly CorpusNote[],
): void => {
  const { missed } = coverage(candidates, hardWords, candidates.length);
  const { phrases, short, rest, inText } = missedKinds(
    missed,
    corpus.map((note) => note.text),
  );
  console.log(`Missed when the whole corpus is the list: ${missed.length} words`);
  console.log(`  phrases: ${phrases}`);
  console.log(`  other words with a digit or at most 5 letters: ${short}`);
  console.log(`  the rest: ${rest}`);
  console.log(`  of all the missed, in the corpus text as whole words, unlabelled: ${inText}`);
};

it(
  "prints the coverage curve",
  (context) => {
    const skipped = missingCorpus(CORPUS_ENV);
    if (skipped !== null) {
      console.log(skipped);
      return context.skip(skipped);
    }
    const corpusFolder = requiredEnv(CORPUS_ENV, "the folder with notes/ and short-forms.json");
    const setFile = requiredEnv(SET_ENV, "a JSON file of notes with hardWords");

    const corpus = readCorpus(corpusFolder);
    const testNotes = readSet(setFile);
    const hardWords = testNotes.flatMap((note) => note.hardWords);

    const candidates = rankCandidates(corpus);
    const withShortForms = shortFormsFirst(readShortForms(corpusFolder), candidates);
    const distinctHardWords = new Set(hardWords.map((word) => word.toLowerCase())).size;

    console.log(`${CORPUS_ENV}: ${corpusFolder}`);
    console.log(`${SET_ENV}: ${setFile}`);
    console.log(
      `Corpus: ${corpus.length} notes, ${candidates.length} candidates. ${SET_ENV}: ${testNotes.length} notes, ${distinctHardWords} distinct hard words.`,
    );

    printTable("Candidates from the corpus alone", candidates, hardWords);
    printTable("Candidates with the short forms first", withShortForms, hardWords);

    console.log("Size needed");
    printNeeded("the corpus alone", candidates, hardWords);
    printNeeded("the short forms first", withShortForms, hardWords);

    printWholeList(candidates, testNotes);
    printSubsamples(corpus, hardWords);
    console.log(
      `Good-Turing, share of occurrences that are words seen at least twice (labels, once per note): ${percent(shareSeenTwice(corpus))} %`,
    );
    printMissed(candidates, hardWords, corpus);
    console.log(STANDING_SENTENCE);
  },
  TIMEOUT_MS,
);
