import { describe, expect, it } from "vitest";
import { findWords, svWords, type WordMatch } from "./lexicon";

function lowerSliced(input: string, matches: WordMatch[]): string[] {
  return matches.map((match) => input.slice(match.start, match.end).toLowerCase());
}

describe("findWords", () => {
  it("reports a hedge phrase once, without also reading it as a negation", () => {
    const input = "Kan ej uteslutas, ingen feber.";
    const matches = findWords(input, svWords);
    expect(matches).toEqual([
      { kind: "hedge", start: 0, end: 16, text: "kan ej uteslutas", canonical: null },
      { kind: "negation", start: 18, end: 23, text: "ingen", canonical: null },
    ]);
    expect(lowerSliced(input, matches)).toEqual(matches.map((match) => match.text));
  });

  it("reports sides with their canonical form and every time word", () => {
    const input = "Rtg vänster höft: oförändrad jämfört med föregående.";
    const matches = findWords(input, svWords);
    expect(matches).toContainEqual({ kind: "side", start: 4, end: 11, text: "vänster", canonical: "vänster" });
    for (const text of ["oförändrad", "jämfört med", "föregående"]) {
      expect(matches).toContainEqual(expect.objectContaining({ kind: "time", text }));
    }
    expect(lowerSliced(input, matches)).toEqual(matches.map((match) => match.text));
  });

  it("finds nothing in a plain measurement", () => {
    expect(findWords("Feber 38,5.", svWords)).toEqual([]);
  });

  it("sorts by start offset", () => {
    const starts = findWords("Rtg vänster höft: oförändrad jämfört med föregående.", svWords).map((match) => match.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });
});

const hedges = (input: string): string[] =>
  findWords(input, svWords)
    .filter(({ kind }) => kind === "hedge")
    .map(({ start, end }) => input.slice(start, end));

describe("the uncertain words", () => {
  it.each([
    ["Ev. appendicit.", ["Ev."]],
    ["Pneumoni, ev viral.", ["ev"]],
    ["Ev.fraktur i handleden.", ["Ev"]],
    ["Oklart fokus.", ["Oklart"]],
    ["Oklar buksmärta.", ["Oklar"]],
    ["Oklara besvär.", ["Oklara"]],
    ["Obs pneumoni.", ["Obs"]],
    ["OBS! Fraktur.", ["OBS"]],
    ["Remiss med frågeställning fraktur.", ["frågeställning"]],
    ["Kontroll av levern.", ["Kontroll av"]],
    ["Fraktur?", ["?"]],
    ["Fraktur??", ["??"]],
    ["Pneumoni? lungemboli?", ["?", "?"]],
    ["Fraktur?, svullnad.", ["?"]],
    ["Svullnad (fraktur?) i handleden.", ["?"]],
    ["Stadium 2?", ["?"]],
    ["Eventuell remiss.", ["Eventuell"]],
  ])("finds them in: %s", (input, expected) => {
    expect(hedges(input)).toEqual(expected);
  });

  it.each([
    "Evidens saknas.",
    "Besök av Eva.",
    "Inlagd för observation.",
    "Inlagd på obs-avdelningen.",
    "Obstruktiva andningsljud.",
    "Beklarad och fungerande.",
    "Kontroll om fyra veckor.",
    "Se 1177.se/sok?q=feber.",
  ])("finds none in: %s", (input) => {
    expect(hedges(input)).toEqual([]);
  });

  it("still reads the other kinds beside a question mark", () => {
    expect(findWords("Ingen fraktur?", svWords)).toEqual([
      { kind: "negation", start: 0, end: 5, text: "ingen", canonical: null },
      { kind: "hedge", start: 13, end: 14, text: "?", canonical: null },
    ]);
  });
});
