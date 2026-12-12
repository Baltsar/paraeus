import { describe, expect, it } from "vitest";
import gemmaN03 from "./fixtures/gemma-n03.txt?raw";
import setA from "../../test/notes/set-a.json";
import {
  judgingIn,
  mergeExplanations,
  parseModelLines,
  placeAiTerms,
  type AiTerm,
  type DropReason,
  type Placed,
} from "./explanations";

const reasonFor = (text: string, term: AiTerm): DropReason | "placed" => {
  const { placed, dropped } = placeAiTerms(text, [term]);
  if (placed.length === 1) {
    return "placed";
  }
  const first = dropped[0];
  if (first === undefined) {
    throw new Error("A term was neither placed nor dropped");
  }
  return first.reason;
};

const placeOne = (text: string, term: AiTerm): Placed => {
  const { placed } = placeAiTerms(text, [term]);
  const first = placed[0];
  if (first === undefined) {
    throw new Error(`Expected "${term.word}" to be placed`);
  }
  return first;
};

describe("parseModelLines", () => {
  it("reads WORD :: EXPLANATION", () => {
    expect(parseModelLines("Anamnes :: Patientens sjukdomshistoria")).toEqual([
      { word: "Anamnes", explain: "Patientens sjukdomshistoria" },
    ]);
  });

  it("accepts a leading dash, star, number or bold", () => {
    const output = [
      "- Cor :: Hjärtat",
      "* Pulm :: Lungorna",
      "1. Buk :: Magen",
      "12. Trop T :: Ett blodprov",
      "**Hereditet** :: Ärftlighet",
      "**DD :: Differentialdiagnos**",
      "- **EKG** :: Hjärtats elektriska aktivitet",
    ].join("\n");

    expect(parseModelLines(output)).toEqual([
      { word: "Cor", explain: "Hjärtat" },
      { word: "Pulm", explain: "Lungorna" },
      { word: "Buk", explain: "Magen" },
      { word: "Trop T", explain: "Ett blodprov" },
      { word: "Hereditet", explain: "Ärftlighet" },
      { word: "DD", explain: "Differentialdiagnos" },
      { word: "EKG", explain: "Hjärtats elektriska aktivitet" },
    ]);
  });

  it("ignores every other line", () => {
    const output = [
      "Här är förklaringarna:",
      "",
      "   ",
      "Cor: Hjärtat",
      ":: Utan ord",
      "Ord utan förklaring ::",
      "Pulm :: Lungorna",
      "Det var allt.",
    ].join("\r\n");

    expect(parseModelLines(output)).toEqual([{ word: "Pulm", explain: "Lungorna" }]);
  });

  it("splits on the first separator only", () => {
    expect(parseModelLines("BT :: Blodtryck :: mäts i armen")).toEqual([
      { word: "BT", explain: "Blodtryck :: mäts i armen" },
    ]);
  });
});

describe("judgingIn", () => {
  it.each([
    ["Uppsök vård om det blir värre", "sök vård"],
    ["Sök vård om det blir värre", "Sök vård"],
    ["Inget att oroa sig för", "oroa"],
    ["En lindrig infektion", "lindrig"],
    ["Ett gott tecken", "gott tecken"],
    ["Ett bra\ntecken", "bra\ntecken"],
    ["Ett normalt fynd", "normal"],
    ["En hjärtrisk", "risk"],
  ])("finds the judging words in %j", (text, found) => {
    expect(judgingIn(text)).toBe(found);
  });

  it.each(["Behandlingen börjar direkt", "I början av sjukdomen", "Smärtlindring", "Ett tecken på infektion"])(
    "finds none in %j",
    (text) => {
      expect(judgingIn(text)).toBeNull();
    },
  );
});

describe("placeAiTerms", () => {
  const note =
    "Vid triage uppmättes saturation 97 procent på luft. Ny Triage senare. " +
    "Corona nämndes inte. Cor: regelbunden rytm. ATP mättes. Pulm: ua. " +
    "HbA1c 48. PQ-tid förlängd. Misstänkt NSTEMI/instabil angina. " +
    "ST-sänkning V4-V6. Hereditet (far, 61 år). Trop\nT tas.";

  it("places a word on the note's own spelling, at its first whole-word occurrence", () => {
    const placed = placeOne(note, { word: "Triage", explain: "Sortering efter hur bråttom det är" });

    expect(placed).toEqual({
      start: note.indexOf("triage"),
      end: note.indexOf("triage") + "triage".length,
      text: "triage",
      explain: "Sortering efter hur bråttom det är",
      source: "ai",
      pack: null,
      reviewedBy: null,
      shortForm: false,
      status: null,
      sources: [],
    });
  });

  it("matches whole words only", () => {
    const cor = placeOne(note, { word: "Cor", explain: "Hjärtat" });

    expect(cor.start).toBe(note.indexOf("Cor:"));
    expect(reasonFor(note, { word: "AT", explain: "Allmäntillstånd" })).toBe("not-in-text");
  });

  it("drops a word the note does not hold", () => {
    expect(reasonFor(note, { word: "pneumoni", explain: "Lunginflammation" })).toBe("not-in-text");
  });

  it("drops a word of more than three words before looking at its value", () => {
    expect(reasonFor(note, { word: "saturation 97 procent på luft", explain: "Syremättnad" })).toBe(
      "too-many-words",
    );
  });

  it("drops a word that holds a value", () => {
    expect(reasonFor(note, { word: "saturation 97", explain: "Syremättnad" })).toBe("value");
    expect(reasonFor(note, { word: "61 år", explain: "Ålder" })).toBe("value");
  });

  it("drops an explanation that holds a value", () => {
    expect(reasonFor(note, { word: "Cor", explain: "Hjärtat, slår 60 gånger i minuten" })).toBe("value");
  });

  it("keeps a digit that belongs to a code", () => {
    expect(reasonFor(note, { word: "HbA1c", explain: "Långtidssocker" })).toBe("placed");
    expect(reasonFor(note, { word: "V4-V6", explain: "Elektroder på bröstets vänstra sida" })).toBe(
      "placed",
    );
  });

  it("drops an explanation that judges", () => {
    expect(reasonFor(note, { word: "ua", explain: "Lungorna låter normala" })).toBe("judging");
  });

  it.each([
    "Ett normalt fynd",
    "En riskfaktor för hjärtsjukdom",
    "Ett allvarligt tillstånd",
    "Bör följas upp",
    "Inget farligt",
    "Ofarligt för de flesta",
    "Ett onormalt värde",
    "Läkaren måste titta på det",
    "Sök vård om det blir värre",
    "Du kan söka vård igen",
    "Då ska du ringa",
    "Rekommenderas till alla",
    "En varning för biverkningar",
    "Kontakta mottagningen",
    "En godartad knöl",
    "En elakartad tumör",
    "Hon är frisk",
    "Livsfarligt om det inte behandlas",
    "Ett livsallvarligt tillstånd",
    "En hjärtrisk",
    "Ökad cancerrisk",
    "Infarktrisken ökar",
    "Strokerisk efter operationen",
    "En patientrisk",
    "Allergirisken är låg",
    "Blödningsrisk",
    "Läkaren varnar för biverkningar",
    "Varna personalen",
    "Det du ska göra är att vila",
    "Något du bör veta",
    "Sedan du måste vila",
    "Det du behöver göra",
    "Du borde vila",
    "Uppsök vård om det blir värre",
    "Inget att oroa sig för",
    "Ett oroande fynd",
    "En lindrig infektion",
    "Lindriga besvär",
    "Ett gott tecken",
    "Ett bra tecken",
  ])("drops the judging explanation %j", (explain) => {
    expect(reasonFor(note, { word: "Cor", explain })).toBe("judging");
  });

  it.each([
    "Ett blodprov som mäter skada i hjärtmuskeln",
    "Hur hjärtat slår",
    "Sjukdomshistorien",
    "Hjärtats elektriska aktivitet",
    "Elektrisk aktivitet i hjärtat",
    "En psykiatrisk mottagning",
    "Ett generiskt läkemedel",
    "Symmetriska reflexer",
    "Gastrisk tömning",
    "Empirisk behandling",
    "En obstetrisk avdelning",
    "En koncentrisk förtjockning",
    "Behandlingen börjar direkt",
    "I början av sjukdomen",
    "En börda för hjärtat",
    "När du skadade knät",
    "Det börjar i hjärtat",
    "Smärtlindring med tabletter",
    "Ett tecken på infektion",
    "Undersökningen görs på vårdcentralen",
    "Ett besök på mottagningen",
    "Oro och nedstämdhet",
  ])("keeps the neutral explanation %j", (explain) => {
    expect(reasonFor(note, { word: "Cor", explain })).toBe("placed");
  });

  it("drops an explanation over 160 characters", () => {
    expect(reasonFor(note, { word: "Cor", explain: "a".repeat(161) })).toBe("too-long");
    expect(reasonFor(note, { word: "Cor", explain: "a".repeat(160) })).toBe("placed");
  });

  it("drops the same word a second time, in any case", () => {
    const { placed, dropped } = placeAiTerms(note, [
      { word: "Triage", explain: "Sortering" },
      { word: "TRIAGE", explain: "Sortering igen" },
    ]);

    expect(placed.map((entry) => entry.explain)).toEqual(["Sortering"]);
    expect(dropped).toEqual([{ term: { word: "TRIAGE", explain: "Sortering igen" }, reason: "duplicate" }]);
  });

  it("does not throw on a word full of regex characters", () => {
    expect(reasonFor(note, { word: "NSTEMI/instabil angina", explain: "En typ av hjärtinfarkt" })).toBe(
      "placed",
    );
    expect(reasonFor(note, { word: "ST-sänkning", explain: "En förändring på EKG" })).toBe("placed");
    expect(reasonFor(note, { word: "(far", explain: "Pappa" })).toBe("placed");
    expect(reasonFor(note, { word: "x)(+[*", explain: "Inget" })).toBe("not-in-text");
  });

  it("treats a hyphen joined to a letter or digit as part of the word", () => {
    expect(reasonFor("ST-sänkning ses.", { word: "ST", explain: "En del av EKG-kurvan" })).toBe(
      "not-in-text",
    );
    expect(reasonFor("ST-sänkning ses.", { word: "sänkning", explain: "Lägre än förut" })).toBe(
      "not-in-text",
    );
    expect(reasonFor("Cor-ljud hördes.", { word: "Cor", explain: "Hjärtat" })).toBe("not-in-text");
    expect(reasonFor("Elektroder V4-V6.", { word: "V6", explain: "En elektrod" })).toBe("not-in-text");
  });

  it("lets a hyphen followed by a space end the word", () => {
    expect(placeOne("Bröst- och buksmärta.", { word: "bröst", explain: "Bröstkorgen" }).text).toBe(
      "Bröst",
    );
  });

  it("lets whitespace in a word match any whitespace in the note", () => {
    expect(placeOne(note, { word: "Trop T", explain: "Ett blodprov" }).text).toBe("Trop\nT");
  });

  it.each([
    ["Ej palpabel resistens.", "Ej palpabel", "Går att känna med händerna"],
    ["Misstänkt pneumoni i vänster lunga.", "Misstänkt pneumoni", "Lunginflammation"],
    ["Smärta i vänster knä.", "vänster knä", "Höger knä"],
    ["Tidigare infarkt 2019.", "Tidigare infarkt", "Hjärtattack"],
    ["Ont i höger knä.", "höger knä", "Knät"],
  ])("drops an explanation that changes what the note says: %j, %j -> %j", (text, word, explain) => {
    expect(reasonFor(text, { word, explain })).toBe("drift");
  });

  it.each([
    ["Ej palpabel resistens.", "Ej palpabel", "Går inte att känna med händerna"],
    ["Pat afebril.", "afebril", "Utan feber"],
    ["SpO2 i vila.", "SpO2", "Hur mycket syre blodet bär"],
    ["Pneumoni.", "Pneumoni", "Infektion i lungan som kan vara orsakad av bakterier"],
    ["Smärta i höger knä.", "höger knä", "Knät på höger sida, där patienten känner sin smärta"],
    ["Pulm: rena andningsljud.", "Pulm", "Båda lungorna"],
    ["Misstänkt NSTEMI.", "Misstänkt NSTEMI", "Misstanke om en typ av hjärtinfarkt"],
    ["DD lungemboli.", "DD", "Differentialdiagnos"],
    ["Oförändrad jämfört med 2023.", "Oförändrad", "Har inte ändrats"],
    ["Progressiv dyspné.", "Progressiv", "Blir värre med tiden"],
    ["Tidigare frisk.", "Tidigare", "Förut"],
  ])("keeps an explanation that says what the note says: %j, %j -> %j", (text, word, explain) => {
    expect(reasonFor(text, { word, explain })).toBe("placed");
  });

  it("lets a later answer explain a word whose first answer changed its meaning", () => {
    const { placed, dropped } = placeAiTerms("Ej palpabel resistens.", [
      { word: "Ej palpabel", explain: "Går att känna" },
      { word: "Ej palpabel", explain: "Går inte att känna" },
    ]);

    expect(placed.map((entry) => entry.explain)).toEqual(["Går inte att känna"]);
    expect(dropped.map(({ reason }) => reason)).toEqual(["drift"]);
  });

  it.each([
    ["AT", "AT opåverkad.", true],
    ["Cor", "Cor: ua.", true],
    ["PQ", "PQ förlängd.", true],
    ["HbA1c", "HbA1c 48.", true],
    ["NSTEMI", "Misstänkt NSTEMI.", true],
    ["Pulm", "Pulm: ua.", true],
    ["Triage", "Vid triage.", false],
    ["ST-sänkning", "ST-sänkning ses.", false],
  ])("marks %j as a short form: %j -> %s", (word, text, shortForm) => {
    expect(placeOne(text, { word, explain: "En förklaring" }).shortForm).toBe(shortForm);
  });
});

describe("mergeExplanations", () => {
  const span = (start: number, end: number, source: Placed["source"], explain: string): Placed => ({
    start,
    end,
    text: "x".repeat(end - start),
    explain,
    source,
    pack: source === "ai" ? null : "health-sv",
    reviewedBy: source === "reviewed" ? "sjuksköterska" : null,
    shortForm: false,
    status: source === "ai" ? null : source === "reviewed" ? "clinician_reviewed" : "ai_draft",
    sources: [],
  });

  it("puts a source_checked span before an ai_draft one at the same start", () => {
    const draft: Placed = { ...span(4, 9, "glossary", "Utkast"), status: "ai_draft" };
    const checked: Placed = { ...span(4, 9, "glossary", "Stämd"), status: "source_checked" };
    expect(mergeExplanations([draft, checked], []).map((placed) => placed.explain)).toEqual(["Stämd", "Utkast"]);
    expect(mergeExplanations([checked, draft], []).map((placed) => placed.explain)).toEqual(["Stämd", "Utkast"]);
  });

  it("lets a reviewed entry win over AI on the same span", () => {
    const reviewed = span(4, 7, "reviewed", "Granskad");

    expect(mergeExplanations([reviewed], [span(4, 7, "ai", "Från modellen")])).toEqual([reviewed]);
  });

  it("drops an AI span that overlaps a glossary span", () => {
    const glossary = span(10, 20, "glossary", "Ordlistan");

    expect(mergeExplanations([glossary], [span(15, 25, "ai", "Från modellen")])).toEqual([glossary]);
    expect(mergeExplanations([glossary], [span(5, 11, "ai", "Från modellen")])).toEqual([glossary]);
  });

  it.each([
    ["short first", ["Nitroglycerin", "Nitroglycerin sublingualt"]],
    ["long first", ["Nitroglycerin sublingualt", "Nitroglycerin"]],
  ])("keeps the longer of two overlapping AI spans (%s)", (_order, words) => {
    const note = "Nitroglycerin sublingualt med viss effekt.";
    const { placed } = placeAiTerms(
      note,
      words.map((word) => ({ word, explain: `Om ${word}` })),
    );

    expect(placed).toHaveLength(2);
    expect(mergeExplanations([], placed).map((entry) => entry.text)).toEqual(["Nitroglycerin sublingualt"]);
  });

  it("keeps the earlier of two overlapping AI spans of the same length", () => {
    const earlier = span(0, 5, "ai", "Först");
    const later = span(3, 8, "ai", "Sedan");

    expect(mergeExplanations([], [earlier, later])).toEqual([earlier]);
    expect(mergeExplanations([], [later, earlier])).toEqual([earlier]);
  });

  it("settles AI against the glossary before AI against AI", () => {
    const glossary = span(10, 14, "glossary", "Ordlistan");
    const long = span(5, 20, "ai", "Lång");
    const short = span(0, 6, "ai", "Kort");

    expect(mergeExplanations([glossary], [long, short])).toEqual([short, glossary]);
  });

  it("keeps adjacent spans and sorts by start", () => {
    const glossary = span(10, 20, "glossary", "Ordlistan");
    const before = span(0, 10, "ai", "Före");
    const after = span(20, 24, "ai", "Efter");
    const reviewed = span(30, 33, "reviewed", "Granskad");

    expect(mergeExplanations([reviewed, glossary], [after, before])).toEqual([
      before,
      glossary,
      after,
      reviewed,
    ]);
  });
});

describe("Gemma's answer for set A's note n03", () => {
  const n03 = setA.find((note) => note.id === "n03");
  if (n03 === undefined) {
    throw new Error("Set A has no note n03");
  }

  it("parses all 23 lines, places 21 and drops two as judging", () => {
    const terms = parseModelLines(gemmaN03);
    const { placed, dropped } = placeAiTerms(n03.text, terms);

    expect(terms).toHaveLength(23);
    expect(placed).toHaveLength(21);
    expect(dropped.map(({ term, reason }) => [term.word, reason])).toEqual([
      ["AT opåverkad", "judging"],
      ["Sinusrytm", "judging"],
    ]);
    for (const entry of placed) {
      expect(n03.text.slice(entry.start, entry.end)).toBe(entry.text);
    }
  });
});
