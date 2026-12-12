import type { EntryCase } from "../model/entryCases";

// What the first screen shows: the made-up record's sentence about the lower back,
// the word in it the glossary explains, and the question the engine asks about it.
// It is what Paraeus gives that record, written down so the first screen does not
// have to read the whole record to show one sentence. entryCases.test.ts holds it
// to what the engine answers, so it cannot promise more than the product does.
export const HERO_CASE: EntryCase = {
  region: "spine-lumbar",
  date: "2025-05-06",
  title: "Röntgensvar",
  parts: [
    { kind: "plain", text: "DT ländrygg: Lätt sänkt höjd av L1 kotkropp, " },
    { kind: "careful", text: "misstänkt" },
    { kind: "plain", text: " osteoporotisk " },
    { kind: "term", text: "kompressionsfraktur" },
    { kind: "plain", text: "." },
  ],
  term: "kompressionsfraktur",
  explain: "Ett benbrott där en ryggkota har tryckts ihop och blivit lägre.",
  reviewed: false,
  question: "Är det bekräftat, uteslutet eller fortfarande osäkert?",
};
