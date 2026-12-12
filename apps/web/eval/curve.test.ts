import { describe, expect, it } from "vitest";
import {
  bootstrapShare,
  coverage,
  missedKinds,
  neededFor,
  rankCandidates,
  seededRandom,
  shareSeenTwice,
  shortFormsFirst,
  shuffleTies,
  subsampleCurve,
  tieSpread,
  type Candidate,
  type CorpusNote,
} from "./curve";

const candidateOf = (form: string, notes = 1): Candidate => ({ word: form.toLowerCase(), form, notes });

const labelsOf = (...hardWords: string[]): { hardWords: string[] } => ({ hardWords });

const noteOf = (text: string, ...hardWords: string[]): CorpusNote => ({ text, hardWords });

// A note whose text is just its labels, for the tests that do not look at text.
const labelledNote = (...hardWords: string[]): CorpusNote => noteOf(hardWords.join(", "), ...hardWords);

// A list of candidates that explain nothing, so a test can place the word it
// cares about at an exact position.
const fillerOf = (count: number): Candidate[] =>
  Array.from({ length: count }, (_, index) => candidateOf(`ord${index}`));

describe("coverage", () => {
  it("counts one hard word however it is cased and however often it is listed", () => {
    const result = coverage([candidateOf("hypertoni")], ["Hypertonin", "hypertonin"], 1);

    expect(result).toEqual({ covered: 1, total: 1, missed: [] });
  });

  it("covers a hard word through the inflection of a candidate", () => {
    const result = coverage([candidateOf("hypertoni")], ["hypertonier"], 1);

    expect(result.covered).toBe(1);
  });

  it("covers a hard word written like the candidate, however either is cased", () => {
    expect(coverage([candidateOf("CRP")], ["crp"], 1).covered).toBe(1);
    expect(coverage([candidateOf("crp")], ["CRP"], 1).covered).toBe(1);
  });

  it("does not cover the singular with a plural unless the singular is listed", () => {
    expect(coverage([candidateOf("flickor")], ["flicka"], 1).covered).toBe(0);
    expect(coverage([candidateOf("flickor"), candidateOf("flicka")], ["flicka"], 2).covered).toBe(1);
  });

  it("does not cover a hard word that only bends into the candidate", () => {
    expect(coverage([candidateOf("hypertonin")], ["hypertoni"], 1).covered).toBe(0);
  });

  it("never bends a candidate written as a code", () => {
    expect(coverage([candidateOf("NSTEMI")], ["nstemin"], 1).covered).toBe(0);
    expect(coverage([candidateOf("NSTEMI")], ["NSTEMIn"], 1).covered).toBe(0);
    expect(coverage([candidateOf("NSTEMI")], ["nstemi"], 1).covered).toBe(1);
  });

  it("never bends a candidate that holds a digit", () => {
    expect(coverage([candidateOf("hba1c")], ["hba1cn"], 1).covered).toBe(0);
  });

  it("bends the spelling of the candidate, not its lower-cased word", () => {
    const code: Candidate = { word: "nstemi", form: "NSTEMI", notes: 1 };
    const word: Candidate = { word: "nstemi", form: "nstemi", notes: 1 };

    expect(coverage([code], ["nstemin"], 1).covered).toBe(0);
    expect(coverage([word], ["nstemin"], 1).covered).toBe(1);
  });

  it("leaves a candidate past the size uncounted", () => {
    const candidates = [candidateOf("obehandlad"), candidateOf("hypertoni")];

    const result = coverage(candidates, ["hypertonin"], 1);

    expect(result).toEqual({ covered: 0, total: 1, missed: ["hypertonin"] });
  });

  it("counts nothing from a phrase that the glossary only holds in pieces", () => {
    const result = coverage([candidateOf("hjärta")], ["hjärta och lungor"], 1);

    expect(result.covered).toBe(0);
  });

  it("reports every word it could not cover", () => {
    const result = coverage([candidateOf("hypertoni")], ["hypertonin", "någotlångtord"], 5);

    expect(result).toEqual({ covered: 1, total: 2, missed: ["någotlångtord"] });
  });
});

describe("shortFormsFirst", () => {
  const covers = (shortForm: string, ...hardWords: string[]): boolean =>
    coverage(shortFormsFirst([shortForm], []), hardWords, 1).covered === 1;

  it("matches a short form with an upper-case letter only as it is written", () => {
    expect(covers("AF", "AF")).toBe(true);
    expect(covers("AF", "af")).toBe(false);
    expect(covers("AF", "Af")).toBe(false);
    expect(covers("eGFR", "EGFR")).toBe(false);
  });

  it("matches a short form without an upper-case letter however the note cases it", () => {
    expect(covers("pga", "pga")).toBe(true);
    expect(covers("pga", "Pga")).toBe(true);
    expect(covers("pga", "PGA")).toBe(true);
  });

  it("does not cover a word the set also writes in a casing the short form is not", () => {
    expect(covers("AF", "AF", "af")).toBe(false);
  });

  it("puts the short forms first, as written and in their order", () => {
    const merged = shortFormsFirst(["pga", "AF"], [candidateOf("hypertoni", 3)]);

    expect(merged.map((candidate) => candidate.form)).toEqual(["pga", "AF", "hypertoni"]);
    expect(merged.map((candidate) => candidate.word)).toEqual(["pga", "af", "hypertoni"]);
    expect(merged.map((candidate) => candidate.notes)).toEqual([Infinity, Infinity, 3]);
  });

  it("keeps two short forms that differ only in case, since they match different words", () => {
    expect(shortFormsFirst(["ca", "Ca", "ca"], []).map((candidate) => candidate.form)).toEqual(["ca", "Ca"]);
  });

  it("keeps a word once when the corpus writes it like the short form", () => {
    expect(shortFormsFirst(["CRP"], [candidateOf("CRP", 3)])).toHaveLength(1);
    expect(shortFormsFirst(["pga"], [candidateOf("Pga", 3)])).toHaveLength(1);
  });

  it("keeps the corpus word that the short form does not match", () => {
    // Dropping "laktat" for "Laktat" would lose a word the corpus holds.
    const merged = shortFormsFirst(["Laktat"], [candidateOf("laktat", 2)]);

    expect(merged.map((candidate) => candidate.form)).toEqual(["Laktat", "laktat"]);
    expect(coverage(merged, ["laktat"], 2).covered).toBe(1);
  });
});

describe("neededFor", () => {
  it("returns the first step that reaches the share", () => {
    // 200 candidates with the one that matters at 121, so 100 misses it and
    // 150 holds it.
    const candidates = fillerOf(200);
    candidates[120] = candidateOf("hypertoni");

    expect(neededFor(candidates, ["hypertonin"], 1)).toBe(150);
  });

  it("takes the whole list as its last step", () => {
    // 61 candidates: 50 miss, and the only larger size is all 61.
    const candidates = [...fillerOf(60), candidateOf("hypertoni")];

    expect(neededFor(candidates, ["hypertonin"], 1)).toBe(61);
  });

  it("returns null when the whole list falls short", () => {
    expect(neededFor(fillerOf(120), ["hypertonin"], 0.7)).toBeNull();
  });

  it("returns null for an empty list", () => {
    expect(neededFor([], ["hypertonin"], 0.7)).toBeNull();
  });

  it("takes the first step when nothing has to be covered", () => {
    expect(neededFor(fillerOf(120), [], 0.7)).toBe(50);
  });
});

describe("rankCandidates", () => {
  const notesOf = (word: string, notes: readonly CorpusNote[]): number | undefined =>
    rankCandidates(notes).find((candidate) => candidate.word === word)?.notes;

  it("drops a word that is only digits", () => {
    expect(rankCandidates([labelledNote("hypertoni", "12")])).toEqual([candidateOf("hypertoni")]);
  });

  it("drops a date and a unit", () => {
    expect(rankCandidates([labelledNote("hypertoni", "2026-12-01", "mg", "mmol/l")])).toEqual([
      candidateOf("hypertoni"),
    ]);
  });

  it("puts the word held by most notes first and breaks a tie by word", () => {
    const candidates = rankCandidates([
      labelledNote("zink", "järn"),
      labelledNote("järn", "koppar"),
      labelledNote("järn", "koppar", "zink"),
    ]);

    expect(candidates).toEqual([candidateOf("järn", 3), candidateOf("koppar", 2), candidateOf("zink", 2)]);
  });

  it("counts the notes whose text holds the word, not the notes that label it", () => {
    const candidates = rankCandidates([
      noteOf("CRP 140 och feber.", "CRP"),
      noteOf("Kontroll av CRP i morgon."),
      noteOf("Lågt CRP."),
    ]);

    expect(candidates).toEqual([{ word: "crp", form: "CRP", notes: 3 }]);
  });

  it("counts a word once in the note that repeats it", () => {
    expect(notesOf("hypertoni", [noteOf("Hypertoni sedan år. Hypertoni, hypertonin.", "hypertoni", "Hypertoni")])).toBe(1);
  });

  it("merges the casing of one word across notes", () => {
    expect(notesOf("hypertoni", [labelledNote("Hypertoni"), labelledNote("hypertoni")])).toBe(2);
  });

  it("counts a note whose text holds a bent form of the word", () => {
    expect(notesOf("hypertoni", [labelledNote("hypertoni"), noteOf("Behandlar hypertonin.")])).toBe(2);
  });

  it("does not count a word inside a longer one", () => {
    expect(
      notesOf("hypertoni", [labelledNote("hypertoni"), noteOf("En hypertonikris."), noteOf("Pulmonalhypertoni.")]),
    ).toBe(1);
  });

  it("lets letters and digits bound a word, and nothing else", () => {
    const inText = (text: string): number | undefined => notesOf("crp", [noteOf("CRP", "CRP"), noteOf(text)]);

    expect(inText("(CRP)")).toBe(2);
    expect(inText("CRP-stegring")).toBe(2);
    expect(inText("P-CRP")).toBe(2);
    expect(inText("CRP2")).toBe(1);
    expect(inText("2CRP")).toBe(1);
    expect(inText("åCRP")).toBe(1);
  });

  it("finds a word that holds more than letters and digits", () => {
    expect(notesOf("u.a.", [noteOf("Hjärta u.a. Lungor u.a.", "u.a."), noteOf("Buk U.A."), noteOf("Hud ua")])).toBe(2);
    expect(notesOf("b(12)+", [noteOf("Tar B(12)+ dagligen", "B(12)+"), noteOf("Tar B12")])).toBe(1);
  });

  it("counts a phrase only where the whole phrase stands", () => {
    const candidates = rankCandidates([
      noteOf("Smärta i vänster arm.", "vänster arm"),
      noteOf("Vänster arm svullen."),
      noteOf("Vänster ben, höger arm."),
      noteOf("Vänster armhåla."),
      noteOf("Arm, vänster."),
    ]);

    expect(candidates).toEqual([{ word: "vänster arm", form: "vänster arm", notes: 2 }]);
  });

  it("bounds the end of a phrase like the end of a word", () => {
    const inText = (text: string): number | undefined =>
      notesOf("vänster arm", [noteOf("Vänster arm", "vänster arm"), noteOf(text)]);

    expect(inText("Vänster arm.")).toBe(2);
    expect(inText("Vänster arm2")).toBe(1);
    expect(inText("Vänster armödem")).toBe(1);
  });

  it("bounds a word that starts with a sign where the sign is", () => {
    const inText = (text: string): number | undefined => notesOf("+crp", [noteOf("Svar +CRP", "+CRP"), noteOf(text)]);

    expect(inText("Nu +CRP igen")).toBe(2);
    expect(inText("Nu CRP igen")).toBe(1);
    expect(inText("Hb+CRP")).toBe(1);
  });

  it("finds a phrase whose first word is written more than once", () => {
    expect(notesOf("vänster arm", [noteOf("Vänster ben och vänster arm.", "vänster arm")])).toBe(1);
  });

  it("never bends a code when it counts", () => {
    expect(notesOf("nstemi", [labelledNote("NSTEMI"), noteOf("Efter nstemin.")])).toBe(1);
  });

  it("keeps the spelling that is most common in the texts", () => {
    const formOf = (...texts: string[]): string | undefined =>
      rankCandidates(texts.map((text, index) => noteOf(text, ...(index === 0 ? [text] : []))))[0]?.form;

    expect(formOf("Hypertoni", "hypertoni", "hypertoni")).toBe("hypertoni");
    expect(formOf("crp", "CRP", "CRP")).toBe("CRP");
  });

  it("counts a spelling every time a text writes it", () => {
    expect(rankCandidates([noteOf("Hypertoni", "Hypertoni"), noteOf("hypertoni, hypertoni")])[0]?.form).toBe(
      "hypertoni",
    );
  });

  it("takes the spelling with fewer upper-case letters when two are equally common", () => {
    const notes = [labelledNote("Hypertoni"), labelledNote("hypertoni")];

    expect(rankCandidates(notes)[0]?.form).toBe("hypertoni");
    expect(rankCandidates([...notes].reverse())[0]?.form).toBe("hypertoni");
  });

  it("gives the same list whatever the order of the notes", () => {
    const notes = [
      noteOf("CRP och hypertoni", "CRP", "hypertoni"),
      noteOf("Anti-TPO", "Anti-TPO"),
      noteOf("anti-TPO, crp", "anti-TPO", "crp"),
    ];

    expect(rankCandidates([...notes].reverse())).toEqual(rankCandidates(notes));
  });
});

describe("seededRandom", () => {
  const drawsOf = (seed: number): number[] => {
    const random = seededRandom(seed);
    return Array.from({ length: 200 }, () => random());
  };

  it("repeats its numbers for the same seed", () => {
    expect(drawsOf(7)).toEqual(drawsOf(7));
  });

  it("gives other numbers for another seed", () => {
    expect(drawsOf(7)).not.toEqual(drawsOf(8));
  });

  it("stays from zero up to one and spreads over it", () => {
    const draws = drawsOf(7);

    expect(draws.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(draws.filter((value) => value < 0.5).length).toBeGreaterThan(70);
    expect(draws.filter((value) => value < 0.5).length).toBeLessThan(130);
  });
});

describe("shuffleTies", () => {
  const candidates = [
    ...Array.from({ length: 20 }, (_, index) => candidateOf(`vanlig${index}`, 2)),
    ...Array.from({ length: 20 }, (_, index) => candidateOf(`ovanlig${index}`, 1)),
  ];

  it("repeats its order for the same seed", () => {
    expect(shuffleTies(candidates, seededRandom(1))).toEqual(shuffleTies(candidates, seededRandom(1)));
    expect(shuffleTies(candidates, seededRandom(1))).not.toEqual(shuffleTies(candidates, seededRandom(2)));
  });

  it("moves a candidate only among those with equal notes", () => {
    const shuffled = shuffleTies(candidates, seededRandom(1));

    expect(shuffled.map((candidate) => candidate.notes)).toEqual(candidates.map((candidate) => candidate.notes));
    expect(shuffled.slice(0, 20)).not.toEqual(candidates.slice(0, 20));
    expect(new Set(shuffled)).toEqual(new Set(candidates));
  });

  it("shuffles the short forms among themselves", () => {
    const merged = shortFormsFirst(["pga", "ua", "AF", "BT", "dx", "sin", "reg", "ev"], [candidateOf("hypertoni", 9)]);
    const shuffled = shuffleTies(merged, seededRandom(1));

    expect(shuffled).not.toEqual(merged);
    expect(shuffled[8]?.form).toBe("hypertoni");
  });

  it("can put any candidate of a tie in any place", () => {
    const tied = [candidateOf("a"), candidateOf("b"), candidateOf("c")];
    const random = seededRandom(3);
    const orders = new Set(
      Array.from({ length: 200 }, () =>
        shuffleTies(tied, random)
          .map((candidate) => candidate.word)
          .join(""),
      ),
    );

    expect(orders.size).toBe(6);
  });

  it("leaves the list it was given alone", () => {
    const before = [...candidates];
    shuffleTies(candidates, seededRandom(1));

    expect(candidates).toEqual(before);
  });
});

describe("tieSpread", () => {
  // One of two tied candidates covers the only word, so an order either covers
  // everything at size 1 or nothing.
  const tied = [candidateOf("hypertoni"), candidateOf("obehandlad")];

  it("gives the lowest and the highest share over the orders, for each size", () => {
    expect(tieSpread(tied, ["hypertoni"], [1, 2], 20, seededRandom(1))).toEqual([
      { min: 0, max: 1 },
      { min: 1, max: 1 },
    ]);
  });

  it("has no spread when no candidates tie", () => {
    const ranked = [candidateOf("hypertoni", 2), candidateOf("obehandlad", 1)];

    expect(tieSpread(ranked, ["hypertoni"], [1], 20, seededRandom(1))).toEqual([{ min: 1, max: 1 }]);
  });
});

describe("bootstrapShare", () => {
  const list = [candidateOf("hypertoni")];

  it("has no spread when every note is covered alike", () => {
    const notes = [labelsOf("hypertoni"), labelsOf("hypertonin")];

    expect(bootstrapShare(list, notes, 100, seededRandom(1))).toEqual({ low: 1, high: 1 });
  });

  it("gives the 5th and the 95th percentile of the share over notes drawn with replacement", () => {
    // A quarter of the draws takes the covered note twice, a quarter the other.
    const notes = [labelsOf("hypertoni"), labelsOf("diabetes")];

    expect(bootstrapShare(list, notes, 1000, seededRandom(1))).toEqual({ low: 0, high: 1 });
  });

  it("leaves one draw in twenty out at each end", () => {
    // Two of four notes are covered: one draw in sixteen has no covered note
    // and one in sixteen has nothing else, so both are inside the percentiles.
    const even = [labelsOf("hypertoni"), labelsOf("hypertoni"), labelsOf("diabetes"), labelsOf("diabetes")];
    expect(bootstrapShare(list, even, 10_000, seededRandom(1))).toEqual({ low: 0, high: 1 });

    // Two of three: one draw in 27 has no covered note, which is left out.
    const uneven = [labelsOf("hypertoni"), labelsOf("hypertoni"), labelsOf("diabetes")];
    expect(bootstrapShare(list, uneven, 10_000, seededRandom(1))).toEqual({ low: 0.5, high: 1 });
  });

  it("counts a word once in a draw that takes its note twice", () => {
    // With one note there is one draw: a covered word and an uncovered one.
    expect(bootstrapShare(list, [labelsOf("hypertoni", "diabetes")], 10, seededRandom(1))).toEqual({
      low: 0.5,
      high: 0.5,
    });
  });

  it("gives the share of the distinct words in a draw, not of the notes in it", () => {
    // 39 of 40 notes hold the covered word, so a share of notes would be near
    // one. A draw that takes the fortieth holds two words, one of them covered.
    const notes = Array.from({ length: 40 }, (_, index) => labelsOf(index === 0 ? "diabetes" : "hypertoni"));

    expect(bootstrapShare(list, notes, 1000, seededRandom(1))).toEqual({ low: 0.5, high: 1 });
  });

  it("repeats its numbers for the same seed", () => {
    const notes = Array.from({ length: 12 }, (_, index) => labelsOf("hypertoni", `ord${index}`, `sak${index % 5}`));

    expect(bootstrapShare(list, notes, 50, seededRandom(4))).toEqual(bootstrapShare(list, notes, 50, seededRandom(4)));
  });
});

describe("subsampleCurve", () => {
  const corpus = [labelledNote("hypertoni"), labelledNote("diabetes"), labelledNote("stroke", "CRP")];

  it("gives the mean number of words and the mean share for each number of notes", () => {
    expect(subsampleCurve(corpus, ["hypertoni", "astma"], [3], 5, seededRandom(1))).toEqual([
      { notes: 3, words: 4, share: 0.5 },
    ]);
  });

  it("never draws one note twice", () => {
    // Two notes of three hold 2 or 3 words; a note drawn twice would give 1.
    const [row] = subsampleCurve(corpus, ["hypertoni"], [2], 200, seededRandom(1));

    expect(row?.words).toBeGreaterThan(2);
    expect(row?.words).toBeLessThan(3);
    expect(row?.share).toBeCloseTo(2 / 3, 1);
  });

  it("repeats its numbers for the same seed", () => {
    const rows = (seed: number): unknown => subsampleCurve(corpus, ["hypertoni"], [1, 2], 7, seededRandom(seed));

    expect(rows(5)).toEqual(rows(5));
  });

  it("refuses to draw more notes than there are", () => {
    expect(() => subsampleCurve(corpus, ["hypertoni"], [4], 5, seededRandom(1))).toThrow("4 notes");
  });
});

describe("shareSeenTwice", () => {
  it("returns the share of the occurrences that are words seen in more than one note", () => {
    // hypertoni 3 notes, diabetes 2, hjärta 1, stroke 1:
    // 7 occurrences in all, 5 of them words seen more than once.
    const notes = [
      labelsOf("hypertoni", "diabetes", "hjärta"),
      labelsOf("hypertoni", "diabetes"),
      labelsOf("hypertoni", "stroke"),
    ];

    expect(shareSeenTwice(notes)).toBeCloseTo(5 / 7, 10);
  });

  it("counts a word once in the note that repeats it", () => {
    // hypertoni 2 notes, hjärta 1: 3 occurrences, 2 of them hypertoni.
    const notes = [labelsOf("hypertoni", "hypertoni", "hjärta"), labelsOf("Hypertoni")];

    expect(shareSeenTwice(notes)).toBeCloseTo(2 / 3, 10);
  });

  it("returns zero when no note holds a hard word", () => {
    expect(shareSeenTwice([])).toBe(0);
  });
});

describe("missedKinds", () => {
  it("puts each word in one kind: a phrase, then a digit or at most five letters, then the rest", () => {
    const kinds = missedKinds(
      ["vänster arm", "pq 190 ms", "v. 4", "cha2ds2-vasc", "naevi", "af/min", "portio", "dysartri"],
      [],
    );

    expect(kinds).toEqual({ phrases: 3, short: 3, rest: 2, inText: 0 });
  });

  it("counts the words that stand in any text, whole and however they are cased", () => {
    const texts = ["Dysartri och ataxi.", "Dysartri igen. Vänster arm, PQ 190."];

    expect(missedKinds(["dysartri", "vänster arm", "atax", "pq 190 ms"], texts).inText).toBe(2);
  });

  it("does not count a word that only stands bent in the text", () => {
    expect(missedKinds(["dysartri"], ["Dysartrin kvarstår."]).inText).toBe(0);
  });
});
