import { healthSv } from "@paraeus/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { scoreNotes, type LabelledNote, type OtherMention, type Score } from "./score";

const noteOf = (values: Pick<LabelledNote, "id" | "text"> & Partial<LabelledNote>): LabelledNote => ({
  type: "besok",
  hardWords: [],
  findings: [],
  others: [],
  settled: [],
  ...values,
});

const scoreOf = (notes: LabelledNote[]): Score => scoreNotes(notes, [healthSv]);

// Labels are read from JSON, so a value outside the type can reach the scorer.
const aboutOf = (value: string): OtherMention["about"] => value as OtherMention["about"];

const twoDocuments = (first: string, second: string): string =>
  [
    `Datum 2026-01-01, anteckningstyp Besök, antecknad av Anna Alm.\n${first}`,
    `Datum 2026-01-02, anteckningstyp Besök, antecknad av Anna Alm.\n${second}`,
  ].join("\n");

describe("scoreNotes", () => {
  it("explains a hard word only when the reader shows it as a term", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: "Kompressionsfraktur och lumbalgi.",
        hardWords: ["Kompressionsfraktur", "lumbalgi"],
      }),
    ]);

    expect(score.words).toBe(2);
    expect(score.explained).toBe(1);
  });

  it("counts a heading the reader explains as explained", () => {
    const score = scoreOf([
      noteOf({
        id: "b",
        text: "Status: Opåverkad.",
        hardWords: ["Status"],
      }),
    ]);

    expect(score.words).toBe(1);
    expect(score.explained).toBe(1);
  });

  it("counts a hard word once across notes, ignoring casing", () => {
    const score = scoreOf([
      noteOf({ id: "c", text: "Status: Opåverkad.", hardWords: ["Status"] }),
      noteOf({ id: "d", text: "Oförändrat status i dag.", hardWords: ["status"] }),
    ]);

    expect(score.words).toBe(1);
    expect(score.explained).toBe(1);
    expect(score.silent).toBe(0);
  });

  it("hides no finding that the note says about the patient", () => {
    const score = scoreOf([
      noteOf({
        id: "e",
        text: "Kompressionsfraktur. Svullet höger knä.",
        findings: [
          { quote: "Kompressionsfraktur", place: "spine-lumbar" },
          { quote: "Svullet höger knä", place: "leg-right" },
        ],
      }),
    ]);

    expect(score.findings).toBe(2);
    expect(score.hidden).toEqual([]);
  });

  it("counts unknown words that the glossary leaves unexplained", () => {
    const score = scoreOf([
      noteOf({
        id: "h",
        text: "Lumbalgi och kompressionsfraktur.",
        hardWords: ["Lumbalgi", "kompressionsfraktur"],
      }),
    ]);

    expect(score.explained).toBe(1);
    expect(score.listed).toBe(1);
    expect(score.silent).toBe(0);
    expect(score.listedTotal).toBe(1);
    expect(score.listedHard).toBe(1);
  });
});

describe("labels that match nothing", () => {
  const TEXT = "Bedömning: Misstänkt appendicit. Smärta i buken.";

  const cases: { name: string; label: string; note: Partial<LabelledNote> }[] = [
    { name: "an empty hard word", label: '""', note: { hardWords: [""] } },
    { name: "a hard word that is not in the note", label: "pneumoni", note: { hardWords: ["pneumoni"] } },
    { name: "a hard word in another casing", label: "Appendicit", note: { hardWords: ["Appendicit"] } },
    { name: "a hard word with a leading space", label: '" appendicit"', note: { hardWords: [" appendicit"] } },
    { name: "a hard word with a trailing space", label: '"Smärta "', note: { hardWords: ["Smärta "] } },
    { name: "an empty finding quote", label: '""', note: { findings: [{ quote: "", place: null }] } },
    { name: "a blank finding quote", label: '" "', note: { findings: [{ quote: " ", place: null }] } },
    { name: "a finding quote that is not in the note", label: "Ont i magen", note: { findings: [{ quote: "Ont i magen", place: "abdomen" }] } },
    { name: "an empty other quote", label: '""', note: { others: [{ quote: "", place: "abdomen", about: "normal" }] } },
    { name: "an other quote that is not in the note", label: "Buk: ua", note: { others: [{ quote: "Buk: ua", place: "abdomen", about: "normal" }] } },
    { name: "an empty settled label", label: '""', note: { settled: [""] } },
    { name: "a settled label that is not in the note", label: "Sannolik appendicit", note: { settled: ["Sannolik appendicit"] } },
    { name: "a settled label over two sentences", label: "appendicit. Smärta", note: { settled: ["appendicit. Smärta"] } },
    { name: "a settled label that takes in a heading", label: "Bedömning: Misstänkt", note: { settled: ["Bedömning: Misstänkt"] } },
    { name: "a finding in a place the app does not have", label: "knee", note: { findings: [{ quote: "Smärta i buken", place: "knee" }] } },
    { name: "an other in a place the app does not have", label: "stomach", note: { others: [{ quote: "buken", place: "stomach", about: "normal" }] } },
    { name: "an about the labels do not have", label: "someone", note: { others: [{ quote: "buken", place: "abdomen", about: aboutOf("someone") }] } },
  ];

  it.each(cases)("throws on $name", ({ label, note }) => {
    const run = (): Score => scoreOf([noteOf({ id: "fine", text: TEXT }), noteOf({ id: "n-99", text: TEXT, ...note })]);

    expect(run).toThrow("n-99");
    expect(run).toThrow(label);
  });

  it.each([
    { name: "finding quote", note: { findings: [{ quote: "knä", place: "leg" }] } },
    { name: "other quote", note: { others: [{ quote: "knä", place: "leg", about: aboutOf("normal") }] } },
    { name: "settled label", note: { settled: ["knä"] } },
  ])("throws on a $name that occurs more than once in the note", ({ note }) => {
    const run = (): Score => scoreOf([noteOf({ id: "n-98", text: "Svullet knä, ömt knä.", ...note })]);

    expect(run).toThrow("n-98");
    expect(run).toThrow('"knä"');
  });

  it("throws on a quote that occurs once in each of two documents", () => {
    const run = (): Score =>
      scoreOf([
        noteOf({
          id: "n-97",
          text: twoDocuments("Svullet knä.", "Svullet knä."),
          findings: [{ quote: "Svullet knä", place: "leg" }],
        }),
      ]);

    expect(run).toThrow("n-97");
  });

  // Case counts: the app's text is compared letter by letter, and a label in
  // another casing would otherwise settle nothing without anyone noticing.
  it.each([
    { label: "misstänkt appendicit", text: "Misstänkt appendicit." },
    { label: "Misstänkt appendicit", text: "Buksmärta, misstänkt appendicit." },
    { label: "Misstänkt appendicit", text: "MISSTÄNKT APPENDICIT." },
  ])("throws on the settled label $label in the text $text", ({ label, text }) => {
    const run = (): Score => scoreOf([noteOf({ id: "n-96", text, settled: [label] })]);

    expect(run).toThrow("n-96");
    expect(run).toThrow(label);
  });

  it("checks labels against the imported documents, not the pasted text", () => {
    const text = `Min journal\n${twoDocuments("Svullet knä.", "Ont i axeln.")}`;

    expect(() => scoreOf([noteOf({ id: "n-95", text, hardWords: ["Min journal"] })])).toThrow("Min journal");
    expect(() => scoreOf([noteOf({ id: "n-95", text, findings: [{ quote: "Ont i axeln", place: "arm" }] })])).not.toThrow();
  });

  it("does not place a quote across two documents", () => {
    const run = (): Score =>
      scoreOf([
        noteOf({
          id: "n-94",
          text: twoDocuments("Svullet knä.", "Ont i axeln."),
          findings: [{ quote: "knä.\nOnt", place: "leg" }],
        }),
      ]);

    expect(run).toThrow("n-94");
  });

  it("does not look for a settled label's sentence in another document", () => {
    const run = (): Score =>
      scoreOf([
        noteOf({
          id: "n-91",
          text: twoDocuments("Mår bra efter ett långt besök hos läkaren.", "Bedömning: Misstänkt artros."),
          settled: ["Bedömning: Misstänkt"],
        }),
      ]);

    expect(run).toThrow("n-91");
  });

  it("accepts every place the app has, and no place", () => {
    const run = (): Score =>
      scoreOf([
        noteOf({
          id: "n-93",
          text: "Öm hals, blödning och trötthet.",
          findings: [
            { quote: "Öm hals", place: "neck" },
            { quote: "blödning", place: "pelvis" },
            { quote: "trötthet", place: null },
          ],
          others: [{ quote: "hals", place: "spine-thoracic", about: "care-unit" }],
        }),
      ]);

    expect(run).not.toThrow();
  });

  it("accepts a hard word that occurs often and a settled label that is also a finding", () => {
    const run = (): Score =>
      scoreOf([
        noteOf({
          id: "n-92",
          text: "BT 120. BT 130. Misstänkt appendicit.",
          hardWords: ["BT"],
          findings: [{ quote: "Misstänkt appendicit", place: "abdomen" }],
          settled: ["Misstänkt appendicit"],
        }),
      ]);

    expect(run).not.toThrow();
  });
});

// hypertyreos stands for a word the glossary lacks. If the glossary gains it, pick another.
describe("listed words", () => {
  it("does not list a word by a note that does not hold it as hard", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Startar hypertyreosbehandling.", hardWords: ["hypertyreos"] }),
      noteOf({ id: "b", text: "Känd hypertyreos." }),
    ]);

    expect(score.listed).toBe(0);
    expect(score.silentWords).toEqual(["hypertyreos"]);
  });

  it("lists a word only when every note that holds it as hard lists it", () => {
    const listing = noteOf({ id: "a", text: "Känd hypertyreos.", hardWords: ["hypertyreos"] });
    const silent = noteOf({ id: "b", text: "Startar hypertyreosbehandling.", hardWords: ["hypertyreos"] });

    expect(scoreOf([listing]).listed).toBe(1);
    expect(scoreOf([listing, silent]).listed).toBe(0);
    expect(scoreOf([listing, silent]).silent).toBe(1);
  });

  it("lists a one-token word only when the list holds exactly that word", () => {
    const score = scoreOf([noteOf({ id: "a", text: "PHQ-9 ger 14 poäng.", hardWords: ["PHQ-9"] })]);

    expect(score.listedTotal).toBe(1);
    expect(score.listed).toBe(0);
    expect(score.silent).toBe(1);
  });

  it("does not list a phrase through one of its long tokens", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Subklinisk hypertyreos.", hardWords: ["Subklinisk hypertyreos"] }),
    ]);

    expect(score.listedTotal).toBe(1);
    expect(score.listed).toBe(0);
    expect(score.silent).toBe(1);
  });

  it("lists a phrase when every token of four or more letters is listed", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Funktionsklass NYHA I-II.", hardWords: ["NYHA I-II"] }),
      noteOf({ id: "b", text: "Lumbalgi och spondylit.", hardWords: ["Lumbalgi och spondylit"] }),
    ]);

    expect(score.listed).toBe(2);
    // The count is exact: the listed tokens are not the labelled phrases.
    expect(score.listedHard).toBe(0);
  });

  it("asks for every token of a phrase that has no long one", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Svar på PSA/CRP.", hardWords: ["PSA/CRP"] }),
      noteOf({ id: "b", text: "BT vb.", hardWords: ["BT vb"] }),
    ]);

    expect(score.listed).toBe(1);
    expect(score.silentWords).toEqual(["bt vb"]);
  });

  it("does not list a hard word that has no letters", () => {
    const score = scoreOf([noteOf({ id: "a", text: "Trycket var 140/90.", hardWords: ["140/90"] })]);

    expect(score.silentWords).toEqual(["140/90"]);
  });
});

describe("explained words", () => {
  it("explains a word only when every note that lists it shows it as a term", () => {
    const showing = noteOf({ id: "a", text: "Status: Opåverkad.", hardWords: ["Status"] });
    const hiding = noteOf({ id: "b", text: "Fotstatus normal.", hardWords: ["status"] });

    expect(scoreOf([showing]).explained).toBe(1);
    expect(scoreOf([showing, hiding]).explained).toBe(0);
    expect(scoreOf([showing, hiding]).silentWords).toEqual(["status"]);
  });

  it("does not let a note that does not list the word decide", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Status: Opåverkad.", hardWords: ["Status"] }),
      noteOf({ id: "b", text: "Inget nytt." }),
    ]);

    expect(score.explained).toBe(1);
  });

  it("does not explain a compound through a part of it", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Rtg-kontroll planeras om 6 veckor.", hardWords: ["Rtg-kontroll"] }),
    ]);

    expect(score.explained).toBe(0);
    expect(score.silentWords).toEqual(["rtg-kontroll"]);
  });
});

describe("places of findings", () => {
  it("lights a finding by a region of its place that overlaps its quote", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: "Rodnad kring knäna.",
        findings: [{ quote: "Rodnad kring knä", place: "leg" }],
      }),
    ]);

    expect(score.placesTotal).toBe(1);
    expect(score.placesLit).toBe(1);
    expect(score.unlitPlaces).toEqual([]);
  });

  it("does not light a finding by a place in the same sentence but outside its quote", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: "Obehag centralt, far hade hjärtinfarkt.",
        findings: [{ quote: "Obehag centralt", place: "chest" }],
      }),
    ]);

    expect(score.placesTotal).toBe(1);
    expect(score.placesLit).toBe(0);
    expect(score.unlitPlaces).toEqual([{ id: "a", place: "chest", quote: "Obehag centralt" }]);
    expect(score.notesLit).toBe(0);
  });

  it("does not light a finding by a place named in another sentence", () => {
    const score = scoreOf([
      noteOf({
        id: "p",
        text: "Tryckande obehag centralt. Hereditet för hjärtinfarkt (far, 61 år).",
        findings: [{ quote: "Tryckande obehag centralt", place: "chest" }],
      }),
    ]);

    expect(score.notesWithPlace).toBe(1);
    expect(score.notesLit).toBe(0);
  });

  it("does not light a finding by a place that only touches its quote", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: "Öm armbåge/knä.",
        findings: [
          { quote: "Öm armbåge/", place: "leg" },
          { quote: "/knä", place: "arm" },
        ],
      }),
    ]);

    expect(score.placesTotal).toBe(2);
    expect(score.placesLit).toBe(0);
  });

  it("does not light a finding by a place in another document of the note", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: twoDocuments("Smärta i vänster knä.", "Smärta i ryggslutet."),
        findings: [{ quote: "Smärta i ryggslutet", place: "leg-left" }],
      }),
    ]);

    expect(score.placesLit).toBe(0);
  });

  it("finds the place of a finding in the second document of the note", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: twoDocuments("Mår bra efter besöket hos läkaren.", "Smärta i vänster knä."),
        findings: [{ quote: "vänster knä", place: "leg-left" }],
      }),
    ]);

    expect(score.placesLit).toBe(1);
  });

  it.each([
    { text: "Smärta i vänster knä.", place: "leg", lit: 1 },
    { text: "Smärta i höger knä.", place: "leg", lit: 1 },
    { text: "Smärta i knä.", place: "leg", lit: 1 },
    { text: "Smärta i vänster knä.", place: "leg-left", lit: 1 },
    { text: "Smärta i höger knä.", place: "leg-left", lit: 0 },
    { text: "Smärta i knä.", place: "leg-left", lit: 0 },
    { text: "Smärta i vänster axel.", place: "leg-left", lit: 0 },
  ])("lights $lit of one finding labelled $place in: $text", ({ text, place, lit }) => {
    const score = scoreOf([noteOf({ id: "a", text, findings: [{ quote: text, place }] })]);

    expect(score.placesLit).toBe(lit);
  });

  it("counts each place once per note and lights it through any of its findings", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: "Svullnad sedan i går. Smärta i vänster knä.",
        findings: [
          { quote: "Svullnad", place: "leg-left" },
          { quote: "vänster knä", place: "leg-left" },
        ],
      }),
      noteOf({
        id: "b",
        text: "Smärta i vänster knä.",
        findings: [{ quote: "vänster knä", place: "leg-left" }],
      }),
    ]);

    expect(score.placesTotal).toBe(2);
    expect(score.placesLit).toBe(2);
  });

  it("counts a note as lit only when every place of its findings is lit", () => {
    const score = scoreOf([
      noteOf({
        id: "j",
        text: "Smärta i vänster knä. Illamående och trötthet.",
        findings: [
          { quote: "vänster knä", place: "leg-left" },
          { quote: "trötthet", place: null },
        ],
      }),
      noteOf({
        id: "k",
        text: "Ont i magen, strålar mot skuldran.",
        findings: [
          { quote: "Ont i magen", place: "abdomen" },
          { quote: "strålar mot skuldran", place: "arm" },
          { quote: "mot skuldran", place: "arm" },
        ],
      }),
      noteOf({
        id: "l",
        text: "Ingen feber.",
        findings: [{ quote: "feber", place: null }],
      }),
    ]);

    expect(score.findings).toBe(6);
    expect(score.notesWithPlace).toBe(2);
    expect(score.notesLit).toBe(1);
    expect(score.placesTotal).toBe(3);
    expect(score.placesLit).toBe(2);
    expect(score.unlitPlaces).toEqual([{ id: "k", place: "arm", quote: "strålar mot skuldran" }]);
  });
});

// The gate. A label calls these findings, so the app may not dim their place;
// the notes are written to be dimmed, which shows that the gate can fail.
describe("hidden findings", () => {
  const hiddenOf = (text: string, quote: string, place: string | null): string[] =>
    scoreOf([noteOf({ id: "a", text, findings: [{ quote, place }] })]).hidden;

  it("names a finding whose place is dimmed", () => {
    expect(hiddenOf("Far hade lunginflammation.", "lunginflammation", "chest")).toEqual(["lunginflammation"]);
  });

  // The place word may stand outside the quote, so the sentence is asked.
  it("names a finding by a dimmed place beside its quote", () => {
    expect(hiddenOf("Far hade lunginflammation.", "Far hade", "chest")).toEqual(["Far hade"]);
    expect(hiddenOf("Öm i magen, inläggs på hjärtavdelning.", "Öm i magen", "chest")).toEqual(["Öm i magen"]);
  });

  it("names no finding whose sentence no form dims", () => {
    const text = "Lungor u.a.\nförutom krepitationer basalt höger.";
    expect(hiddenOf(text, "krepitationer basalt höger", "chest")).toEqual([]);
    expect(hiddenOf(text, "Lungor u.a.", "chest")).toEqual([]);
  });

  it("names the finding of that sentence when a relative's dims its place", () => {
    const text = "Far fick hjärtinfarkt, bror hade lunginflammation.\nFörutom krepitationer basalt höger.";
    expect(hiddenOf(text, "lunginflammation", "chest")).toEqual(["lunginflammation"]);
    // Nothing in this finding's own sentence is dimmed.
    expect(hiddenOf(text, "krepitationer basalt höger", "chest")).toEqual([]);
  });

  it("does not name a finding whose place the sentence also lights", () => {
    expect(hiddenOf("Lunginflammation, inläggs på hjärtavdelning.", "Lunginflammation", "chest")).toEqual([]);
    expect(hiddenOf("Lunginflammation, inläggs på hjärtavdelning.", "inläggs på hjärtavdelning", "chest")).toEqual([]);
  });

  it("is not satisfied by another place in the sentence, dimmed or lit", () => {
    expect(hiddenOf("Öm i magen, inläggs på hjärtavdelning.", "Öm i magen", "abdomen")).toEqual([]);
    expect(hiddenOf("Öm i magen, inläggs på hjärtavdelning.", "inläggs på hjärtavdelning", "chest")).toEqual(["inläggs på hjärtavdelning"]);
  });

  it("is not satisfied by the same place in another sentence", () => {
    const text = "Tryck i bröstkorgen. Far hade lunginflammation.";
    expect(hiddenOf(text, "lunginflammation", "chest")).toEqual(["lunginflammation"]);
    expect(hiddenOf(text, "Tryck i bröstkorgen", "chest")).toEqual([]);
  });

  it("asks every sentence a quote runs through", () => {
    const text = "Mår bra. Far hade lunginflammation. Öm i magen.";
    expect(hiddenOf(text, "bra. Far hade", "chest")).toEqual(["bra. Far hade"]);
    expect(hiddenOf(text, "lunginflammation. Öm", "chest")).toEqual(["lunginflammation. Öm"]);
    expect(hiddenOf(text, "Öm i magen", "chest")).toEqual([]);
    // A dimmed place in one of them is not made up for by a light in the next.
    const both = "Far hade lunginflammation. Tryck i bröstkorgen.";
    expect(hiddenOf(both, "lunginflammation. Tryck i bröstkorgen", "chest")).toEqual(["lunginflammation. Tryck i bröstkorgen"]);
  });

  it.each([
    { text: "Inläggs på höger höftenhet.", place: "hip", hidden: true },
    { text: "Inläggs på höger höftenhet.", place: "hip-right", hidden: true },
    { text: "Inläggs på höger höftenhet.", place: "hip-left", hidden: false },
    { text: "Inläggs på höftenhet, höger sida.", place: "hip", hidden: true },
    { text: "Inläggs på höftenhet.", place: "hip", hidden: true },
    { text: "Inläggs på höftenhet.", place: "hip-right", hidden: false },
    { text: "Ont i höger höft, inläggs på höftenhet.", place: "hip", hidden: false },
    { text: "Ont i höger höft, inläggs på höftenhet.", place: "hip-right", hidden: false },
  ])("reads a side as the light does: $place in: $text", ({ text, place, hidden }) => {
    expect(hiddenOf(text, text, place)).toEqual(hidden ? [text] : []);
  });

  it("does not count a dimmed place as lit", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Far hade lunginflammation.", findings: [{ quote: "lunginflammation", place: "chest" }] }),
    ]);

    expect(score.placesTotal).toBe(1);
    expect(score.placesLit).toBe(0);
    expect(score.unlitPlaces).toEqual([{ id: "a", place: "chest", quote: "lunginflammation" }]);
  });

  it("has no place to hide for a finding without one", () => {
    expect(hiddenOf("Far hade lunginflammation.", "lunginflammation", null)).toEqual([]);
  });

  it("names a finding once, however many dimmed words its sentence holds", () => {
    const text = "Far hade lunginflammation, bror fick hjärtinfarkt.";
    expect(hiddenOf(text, text, "chest")).toEqual([text]);
  });

  it("names every hidden finding of every note and no other", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: "Far hade lunginflammation. Svullet höger knä. Inläggs på hjärtavdelning. Lungor ua.",
        findings: [
          { quote: "lunginflammation", place: "chest" },
          { quote: "Svullet höger knä", place: "leg-right" },
          { quote: "hjärtavdelning", place: "chest" },
          { quote: "Lungor ua", place: "chest" },
        ],
      }),
      noteOf({ id: "b", text: "Far fick hjärtinfarkt.", findings: [{ quote: "hjärtinfarkt", place: "chest" }] }),
    ]);

    expect(score.hidden).toEqual(["lunginflammation", "hjärtavdelning", "hjärtinfarkt"]);
  });

  it("reads each document of a note by itself", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: twoDocuments("Far fick hjärtinfarkt.", "Tryck över lungorna."),
        findings: [{ quote: "Tryck över lungorna", place: "chest" }],
      }),
      noteOf({
        id: "b",
        text: twoDocuments("Tryck i lungorna.", "Far fick hjärtinfarkt."),
        findings: [{ quote: "hjärtinfarkt", place: "chest" }],
      }),
    ]);

    expect(score.hidden).toEqual(["hjärtinfarkt"]);
  });
});

describe("other mentions", () => {
  it("lights an other mention whose quote holds a place no form dims", () => {
    const score = scoreOf([
      noteOf({
        id: "f",
        text: "Hennes far har haft en hjärtinfarkt.",
        others: [{ quote: "hjärtinfarkt", place: "chest", about: "relative" }],
      }),
    ]);

    expect(score.othersLit).toBe(1);
    expect(score.othersLitQuotes).toEqual([{ id: "f", quote: "hjärtinfarkt", about: "relative" }]);
  });

  it("does not light an other mention that a form dims", () => {
    const score = scoreOf([
      noteOf({
        id: "f",
        text: "Hereditet för hjärtinfarkt (far, 61 år).",
        others: [{ quote: "hjärtinfarkt", place: "chest", about: "relative" }],
      }),
    ]);

    expect(score.othersLit).toBe(0);
    expect(score.othersLitQuotes).toEqual([]);
  });

  it("counts any place that overlaps the quote, whatever its value", () => {
    const score = scoreOf([
      noteOf({
        id: "g",
        text: "Smärta i vänster knä. Rodnad kring höfterna.",
        others: [
          { quote: "vänster knä", place: "leg-right", about: "normal" },
          { quote: "knä", place: "head", about: "negated" },
          { quote: "kring höft", place: "pelvis", about: "care-unit" },
          { quote: "Smärta", place: "leg-left", about: "normal" },
        ],
      }),
    ]);

    expect(score.othersLit).toBe(3);
    expect(score.othersLitQuotes).toEqual([
      { id: "g", quote: "vänster knä", about: "normal" },
      { id: "g", quote: "knä", about: "negated" },
      { id: "g", quote: "kring höft", about: "care-unit" },
    ]);
  });
});

describe("failing words and sentences", () => {
  // Filiforma stands for a word the glossary lacks; Status and lumbalgi are covered.
  it("names the silent words", () => {
    const score = scoreOf([
      noteOf({
        id: "a",
        text: "Status: Filiforma pulsar, lumbalgi.",
        hardWords: ["Status", "Filiforma", "lumbalgi"],
      }),
    ]);

    expect(score.silentWords).toEqual(["filiforma"]);
    expect(score.silent).toBe(1);
  });

  it("names the note, the sentence and the question that a settled label should have stopped", () => {
    const score = scoreOf([
      noteOf({
        id: "m",
        text: "Feber. Misstänkt kompressionsfraktur.",
        settled: ["Misstänkt"],
      }),
      noteOf({
        id: "n",
        text: "Oförändrad coxartros i höger höft. Inget nytt.",
        settled: ["Inget"],
      }),
    ]);

    expect(score.questionsOnSettled).toEqual([
      {
        id: "m",
        sentence: "Misstänkt kompressionsfraktur.",
        question: 'Journalen skriver "Misstänkt kompressionsfraktur". Är det bekräftat, uteslutet eller fortfarande osäkert?',
      },
    ]);
  });

  it("does not count a question that is marked as maybe answered", () => {
    const score = scoreOf([
      noteOf({
        id: "m",
        text: "Misstänkt fraktur. Misstänkt coxartros.\nBedömning: Fraktur.",
        settled: ["Misstänkt fraktur", "Misstänkt coxartros"],
      }),
      noteOf({ id: "n", text: "Misstänkt fraktur.\nBedömning: Fraktur." }),
    ]);

    expect(score.questions).toBe(3);
    expect(score.questionsMarked).toBe(2);
    expect(score.questionsOnSettled.map(({ sentence }) => sentence)).toEqual(["Misstänkt coxartros."]);
  });

  it("does not let a settled word settle another sentence's question", () => {
    const score = scoreOf([
      noteOf({
        id: "o",
        text: "Oförändrad coxartros.\nIngen feber.",
        settled: ["Ingen"],
      }),
    ]);

    expect(score.questionsOnSettled).toEqual([]);
  });

  it("counts every question made, settled or not", () => {
    const score = scoreOf([
      noteOf({ id: "a", text: "Misstänkt kompressionsfraktur. Oförändrad coxartros.", settled: ["Misstänkt"] }),
      noteOf({ id: "b", text: "Sannolik pneumoni." }),
      noteOf({ id: "c", text: "Inget nytt." }),
    ]);

    expect(score.questions).toBe(3);
    expect(score.questionsMarked).toBe(0);
    expect(score.questionsOnSettled).toHaveLength(1);
  });
});

describe("the set A runner", () => {
  const STANDING = "Anteckningarna är påhittade och skrivna av modeller. Riktiga är stökigare.";

  // The runner is loaded with a set of its own, so these tests neither need
  // set A nor print its score in the normal suite.
  const loadRunner = async (set: string | null): Promise<() => void> => {
    const registered: (() => void)[] = [];
    vi.resetModules();
    vi.doMock("node:fs", () => ({
      existsSync: () => set !== null,
      readFileSync: () => {
        if (set === null) throw new Error("ENOENT");
        return set;
      },
    }));
    vi.doMock("vitest", () => ({
      it: (_name: string, run: () => void) => {
        registered.push(run);
      },
    }));
    await import("./set-a.eval");
    const run = registered[0];
    if (run === undefined) throw new Error("The runner registered no test.");
    return run;
  };

  afterEach(() => {
    vi.doUnmock("node:fs");
    vi.doUnmock("vitest");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("throws when the set is missing", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const run = await loadRunner(null);

    expect(run).toThrow("set-a.json is missing");
  });

  it("prints the standing sentence after the score", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const run = await loadRunner(JSON.stringify([noteOf({ id: "a", text: "Status: Opåverkad.", hardWords: ["Status"] })]));

    run();

    const printed = log.mock.calls.map((call) => String(call[0]));
    expect(printed).toHaveLength(2);
    expect(printed[0]).toContain('"explained":1');
    expect(printed[1]).toBe(STANDING);
  });
});
