// The offer of AI in Sweden on a note, in the online build. Nothing here sends
// anything: the note leaves only from the consent sheet, after its own "Skicka".

/** The most a note may hold when it goes to AI in Sweden, the same limit the function keeps. */
export const CLOUD_MAX_CHARS = 8000;

/** How many words the offer names: the note's own unexplained words, a count and not a promise. */
export const offerCount = (unknown: readonly string[]): number => unknown.length;

/** Whether the text that would be sent is longer than AI in Sweden takes. */
export const tooLongForCloud = (text: string): boolean => text.length > CLOUD_MAX_CHARS;

/**
 * What the AI box says first: that the note has no hard words, that the
 * glossary explained all of them, or that some are still without explanation.
 */
export type AiBoxLine = "no-words" | "all-known" | "missing";

export const aiBoxLine = (known: number, missing: number): AiBoxLine => {
  if (missing > 0) return "missing";
  return known > 0 ? "all-known" : "no-words";
};

export type FirstOpened = { open: (key: string) => void; is: (key: string) => boolean };

/**
 * Remembers which AI explanation was opened first. Under that one, and only
 * that one, the paragraph on what AI gets wrong is shown.
 */
export const createFirstOpened = (): FirstOpened => {
  let first: string | null = null;
  return {
    open: (key) => {
      if (first === null) first = key;
    },
    is: (key) => first === key,
  };
};

// For as long as the tab is open, and never written anywhere.
export const firstAiExplanation: FirstOpened = createFirstOpened();
