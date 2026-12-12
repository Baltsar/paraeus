// The small words that change what a sentence means. The drift checker and the
// annotator share this one list, so a match in either points at the same span.
export type WordKind = "hedge" | "time" | "side" | "negation";

// `afterWord` is for a mark that stands right after a word ("fraktur?"), where
// the whole-word guard in front would never let it match.
export type WordPattern = { pattern: string; canonical?: string; afterWord?: true };

export type WordLexicon = Record<WordKind, WordPattern[]>;

export type WordMatch = {
  kind: WordKind;
  start: number;
  end: number;
  text: string;
  canonical: string | null;
};

// Journal Swedish and plain Swedish share one lexicon. The source is Swedish
// in the app; the PLABA evaluation runs English against English.
export const svWords: WordLexicon = {
  hedge: [
    { pattern: "misstänk\\p{L}*" },
    { pattern: "kan (?:ej|inte) uteslutas" },
    { pattern: "går inte att säga säkert" },
    { pattern: "sannolik\\p{L}*" },
    { pattern: "troligen" },
    { pattern: "möjlig\\p{L}*" },
    { pattern: "eventuell\\p{L}*" },
    { pattern: "förenlig\\p{L}*" },
    { pattern: "tveksam\\p{L}*" },
    { pattern: "kanske" },
    { pattern: "kan vara" },
    { pattern: "DD" },
    { pattern: "ev\\.?" },
    { pattern: "oklar(?:t|a)?" },
    // "Obs-avdelning" is the name of a ward, not a doubt.
    { pattern: "obs(?!-\\p{L})" },
    { pattern: "frågeställning(?:en|ar|arna)?" },
    { pattern: "kontroll av" },
    // A question mark ends its clause. The one inside an address does not.
    { pattern: "\\?+", afterWord: true },
  ],
  time: [
    { pattern: "oförändrad\\p{L}*" },
    { pattern: "jämfört med" },
    { pattern: "föregående" },
    { pattern: "tidigare" },
    { pattern: "förra" },
    { pattern: "likadan\\p{L}*" },
    { pattern: "samma som" },
    { pattern: "progress\\p{L}*" },
    { pattern: "färsk\\p{L}*" },
    { pattern: "ny(?:a|tt)?" },
  ],
  side: [
    // Inflected forms too: "vänstra handleden", "högra knät".
    { pattern: "vänst(?:er|ra|re)", canonical: "vänster" },
    { pattern: "sin", canonical: "vänster" },
    { pattern: "hög(?:er|ra|re)", canonical: "höger" },
    { pattern: "dx", canonical: "höger" },
    { pattern: "bilateral\\p{L}*", canonical: "båda" },
    { pattern: "båda", canonical: "båda" },
  ],
  negation: [
    { pattern: "inte" },
    { pattern: "ej" },
    { pattern: "ingen" },
    { pattern: "inget" },
    { pattern: "inga" },
    { pattern: "ingenting" },
    { pattern: "utan" },
    { pattern: "aldrig" },
    { pattern: "icke" },
    { pattern: "negativ\\p{L}*" },
    { pattern: "avsaknad" },
  ],
};

export const enWords: WordLexicon = {
  hedge: [
    { pattern: "suspected" },
    { pattern: "can(?:not|'t| not) be ruled out" },
    { pattern: "not possible to say for sure" },
    { pattern: "possibl\\p{L}*" },
    { pattern: "probabl\\p{L}*" },
    { pattern: "likely" },
    // "May 2024" is a month, not a hedge.
    { pattern: "may(?! \\d)" },
    { pattern: "might" },
    { pattern: "could" },
    { pattern: "uncertain" },
  ],
  time: [
    { pattern: "unchanged" },
    { pattern: "compared (?:with|to)" },
    { pattern: "previous\\p{L}*" },
    { pattern: "earlier" },
    { pattern: "(?:looks )?the same as" },
    { pattern: "fresh" },
    { pattern: "new" },
    { pattern: "progress\\p{L}*" },
  ],
  side: [
    { pattern: "left", canonical: "vänster" },
    { pattern: "right", canonical: "höger" },
    { pattern: "both sides", canonical: "båda" },
  ],
  negation: [
    { pattern: "not" },
    { pattern: "no" },
    { pattern: "none" },
    { pattern: "nothing" },
    { pattern: "without" },
    { pattern: "never" },
    { pattern: "\\p{L}+n't" },
  ],
};

// Phrases are consumed in this order so a hedge such as "kan ej uteslutas"
// does not also count as a negation.
export const wordOrder: readonly WordKind[] = ["hedge", "time", "side", "negation"];

export function findWords(input: string, lexicon: WordLexicon): WordMatch[] {
  const matches: WordMatch[] = [];
  let rest = input;
  for (const kind of wordOrder) {
    for (const entry of lexicon[kind]) {
      const before = entry.afterWord === true ? "" : "(?<![\\p{L}\\p{N}])";
      const regex = new RegExp(`${before}(?:${entry.pattern})(?![\\p{L}\\p{N}])`, "giu");
      // Matches are blanked so a phrase consumed as a hedge cannot match again
      // as a negation. Spaces keep the length, so offsets stay offsets in input.
      rest = rest.replace(regex, (match: string, offset: number) => {
        matches.push({
          kind,
          start: offset,
          end: offset + match.length,
          text: match.toLowerCase(),
          canonical: entry.canonical ?? null,
        });
        return " ".repeat(match.length);
      });
    }
  }
  return matches.sort((a, b) => a.start - b.start);
}
