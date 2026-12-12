import { annotate, healthSv, importVictor, shortFormsSv, splitSentences, type GlossaryTerm, type Pack, type Placed } from "@paraeus/core";
import { describe, expect, it } from "vitest";
import { copies } from "../copy";
import { sourceLine } from "../screens/sourceLine";
import { aiCounts, knownTermCount, noteParagraphs, unexplainedAfterAi, type Paragraph, type Segment } from "./noteText";

type Options = { packs?: Pack[]; extra?: (text: string) => Placed[] };

const read = (body: string, options: Options = {}): Paragraph[] => {
  const packs = options.packs ?? [healthSv];
  const [document] = importVictor([{ title: "Besök", date: "2025-04-22", author: "A", body }], "made-up.json");
  if (document === undefined) throw new Error("no document");
  const sentences = splitSentences(document);
  const annotations = annotate(sentences, packs);
  const bySentence = new Map<string, typeof annotations>();
  for (const annotation of annotations) {
    bySentence.set(annotation.sentenceId, [...(bySentence.get(annotation.sentenceId) ?? []), annotation]);
  }
  return noteParagraphs(document, sentences, bySentence, packs, options.extra?.(document.text) ?? []);
};

// Written by hand rather than taken from placeAiTerms, so these tests hold the
// screen's rules and not the filter's.
const ai = (text: string, word: string, explain: string): Placed => {
  const start = text.indexOf(word);
  if (start === -1) throw new Error(`"${word}" is not in the note`);
  return { start, end: start + word.length, text: word, explain, source: "ai", pack: null, reviewedBy: null, shortForm: false, status: null, sources: [] };
};

const terms = (paragraphs: readonly Paragraph[]): Extract<Segment, { kind: "term" }>[] =>
  paragraphs.flatMap((paragraph) => paragraph.segments.flatMap((segment) => (segment.kind === "term" ? [segment] : [])));

const texts = (paragraphs: readonly Paragraph[]): string[] => paragraphs.map((paragraph) => paragraph.segments.map((segment) => segment.text).join(""));

describe("noteParagraphs", () => {
  it("keeps the original text exactly, paragraph by paragraph", () => {
    const body = "Kontaktorsak: Ryggsmärta.\nBedömning: Kompressionsfraktur kan ej uteslutas. DT beställs.";
    const paragraphs = read(body);
    expect(paragraphs.map((paragraph) => paragraph.segments.map((segment) => segment.text).join(""))).toEqual(body.split("\n"));
  });

  it("marks headings, glossary terms and hedge words in their places", () => {
    const [first, second] = read("Kontaktorsak: Ryggsmärta.\nBedömning: Kompressionsfraktur kan ej uteslutas. DT beställs.");
    expect(first?.segments[0]).toMatchObject({ kind: "term", text: "Kontaktorsak", heading: true, careful: false });
    expect(first?.segments[1]).toEqual({ kind: "heading", text: ":" });
    const kinds = second?.segments.map((segment) => [segment.kind, segment.text]);
    expect(kinds).toContainEqual(["term", "Kompressionsfraktur"]);
    expect(kinds).toContainEqual(["term", "DT"]);
    expect(second?.segments.find((segment) => segment.text === "kan ej uteslutas")).toMatchObject({ kind: "term", careful: true, heading: false });
  });

  it("keeps a hedge mark on an uncertain word the glossary does not explain", () => {
    const [line] = read("Eventuell remiss.");
    expect(line?.segments[0]).toEqual({ kind: "careful", text: "Eventuell" });
  });

  it("drops empty lines and gives an empty note no paragraphs", () => {
    expect(read("")).toEqual([]);
    expect(read("Anamnes: Trött.\n\nStatus: Opåverkad.")).toHaveLength(2);
  });
});

describe("noteParagraphs with the glossary's sources", () => {
  it("carries the glossary's explanation and its source on the term", () => {
    const [line] = read("DT beställs.");
    expect(line?.segments[0]).toMatchObject({ kind: "term", text: "DT", value: "DT", pack: healthSv.id, source: "glossary", reviewedBy: null, shortForm: false });
    expect(terms(read("DT beställs."))[0]?.explain).toBe(healthSv.terms.find((term) => term.term === "DT")?.explain);
  });

  it("carries the glossary's Arabic and Spanish translations on the term, and no review mark yet", () => {
    // Rtg is one of the handful of shipped translations; most terms have none yet.
    const rtg = healthSv.terms.find((term) => term.term === "Rtg");
    const [term] = terms(read("Rtg beställs."));
    expect(term?.translations).toEqual(rtg?.translations);
    expect(term?.translations?.es).toBe(rtg?.translations?.es);
    expect(term?.translationReviewed).toBeUndefined();
    expect(term?.status).toBe("ai_draft");
  });

  it("carries a volunteer's review mark for the language that has one", () => {
    const reviewed: GlossaryTerm[] = [
      {
        term: "kotkropp",
        aliases: [],
        explain: "Den tjocka delen av en ryggkota.",
        status: "ai_draft",
        sources: [],
        checkedBy: null,
        translations: { es: "La parte gruesa de una vértebra." },
        translationReviewed: ["es"],
      },
    ];
    const pack: Pack = { ...healthSv, id: "made-up-translated", terms: reviewed };
    const [term] = terms(read("Sänkt höjd av L1 kotkropp.", { packs: [pack] }));
    expect(term?.translations).toEqual({ es: "La parte gruesa de una vértebra." });
    expect(term?.translationReviewed).toEqual(["es"]);
  });

  it("names a reviewed entry and its reviewer", () => {
    const reviewed: Pack = { ...healthSv, id: "made-up-reviewed", terms: [{ term: "kotkropp", aliases: [], explain: "Den tjocka delen av en ryggkota.", status: "clinician_reviewed", sources: [], checkedBy: "sjuksköterska" }] };
    const [term] = terms(read("Sänkt höjd av L1 kotkropp.", { packs: [reviewed] }));
    expect(term).toMatchObject({ text: "kotkropp", source: "reviewed", status: "clinician_reviewed", reviewedBy: "sjuksköterska", explain: "Den tjocka delen av en ryggkota." });
  });

  it("keeps a needs_recheck term and labels it", () => {
    const recheck: Pack = { ...healthSv, id: "made-up-recheck", terms: [{ term: "kotkropp", aliases: [], explain: "Den tjocka delen av en ryggkota.", status: "needs_recheck", sources: [], checkedBy: null }] };
    const [term] = terms(read("Sänkt höjd av L1 kotkropp.", { packs: [recheck] }));
    expect(term).toMatchObject({ text: "kotkropp", source: "glossary", status: "needs_recheck", reviewedBy: null, explain: "Den tjocka delen av en ryggkota." });
    if (term === undefined) throw new Error("no term");
    expect(sourceLine(term, copies.sv.note, "Berget")).toBe("Ur Paraeus ordlista · källan har ändrats, kontrolleras igen");
  });

  it("counts a word from the short-form pack as a short form", () => {
    const [term] = terms(read("Inlagd pga yrsel.", { packs: [healthSv, shortFormsSv] }));
    expect(term).toMatchObject({ text: "pga", pack: shortFormsSv.id, shortForm: true });
  });
});

describe("noteParagraphs with words the AI explained", () => {
  it("makes an AI span a term that carries its own explanation", () => {
    const paragraphs = read("Inlagd för telemetri.", { extra: (text) => [ai(text, "telemetri", "Övervakning av hjärtat på avstånd.")] });
    expect(terms(paragraphs)).toEqual([
      expect.objectContaining({ kind: "term", text: "telemetri", value: "telemetri", pack: null, source: "ai", explain: "Övervakning av hjärtat på avstånd.", heading: false, careful: false }),
    ]);
    expect(texts(paragraphs)).toEqual(["Inlagd för telemetri."]);
  });

  it("keeps the heading look on an AI span inside a heading", () => {
    const [line] = read("Åtgärd: Telemetri.", { extra: (text) => [ai(text, "Åtgärd", "Det som görs.")] });
    expect(line?.segments[0]).toMatchObject({ kind: "term", text: "Åtgärd", source: "ai", heading: true, careful: false });
    expect(line?.segments[1]).toEqual({ kind: "heading", text: ":" });
  });

  it("keeps the hedge look on an AI span over a hedge word, with no second mark", () => {
    const [line] = read("Eventuell remiss.", { extra: (text) => [ai(text, "Eventuell", "Kanske.")] });
    expect(line?.segments[0]).toMatchObject({ kind: "term", text: "Eventuell", source: "ai", careful: true });
    expect(line?.segments.filter((segment) => segment.kind === "careful")).toEqual([]);
  });

  it("gives two overlapping AI spans one segment", () => {
    const paragraphs = read("Misstänkt instabil angina.", {
      extra: (text) => [ai(text, "instabil angina", "Kärlkramp som har ändrat sig."), ai(text, "angina", "Kärlkramp.")],
    });
    const found = terms(paragraphs).filter((term) => term.source === "ai");
    expect(found).toHaveLength(1);
    expect(texts(paragraphs)).toEqual(["Misstänkt instabil angina."]);
  });

  it("never splits one AI phrase into two buttons across a line break", () => {
    const paragraphs = read("Misstänkt instabil\nangina.", {
      extra: (text) => {
        const start = text.indexOf("instabil");
        const end = text.indexOf("angina") + "angina".length;
        return [{ start, end, text: text.slice(start, end), explain: "Kärlkramp.", source: "ai", pack: null, reviewedBy: null, shortForm: false, status: null, sources: [] }];
      },
    });
    expect(terms(paragraphs).filter((term) => term.source === "ai")).toEqual([]);
    expect(texts(paragraphs)).toEqual(["Misstänkt instabil", "angina."]);
  });

  it("lets the glossary keep a word the AI also explained, with one button", () => {
    const paragraphs = read("Kompressionsfraktur kan ej uteslutas.", { extra: (text) => [ai(text, "Kompressionsfraktur", "Ett annat svar.")] });
    const found = terms(paragraphs).filter((term) => term.text === "Kompressionsfraktur");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ source: "glossary", pack: healthSv.id });
  });
});

describe("aiCounts", () => {
  it("counts the AI words shown, and the answers not shown, which add up to all answers", () => {
    const paragraphs = read("Kompressionsfraktur och telemetri.", {
      extra: (text) => [ai(text, "Kompressionsfraktur", "Ett annat svar."), ai(text, "telemetri", "Övervakning av hjärtat på avstånd.")],
    });
    expect(aiCounts(paragraphs, 5)).toEqual({ explained: 1, hidden: 4 });
    expect(aiCounts([], 0)).toEqual({ explained: 0, hidden: 0 });
  });
});

describe("unexplainedAfterAi", () => {
  // Temgesic stands for a word the glossary lacks, so only the AI span explains it.
  it("leaves out a word an AI span on the note explains, and keeps the rest", () => {
    const paragraphs = read("Misstänkt telemetri och DD. Sublingualt Temgesic ges.", {
      extra: (text) => [ai(text, "telemetri", "Övervakning."), ai(text, "Sublingualt Temgesic", "Läkemedel under tungan.")],
    });
    expect(unexplainedAfterAi(["telemetri", "DD", "temgesic", "Okänt"], paragraphs)).toEqual(["DD", "Okänt"]);
  });

  it("matches whole words only, ignoring case", () => {
    const paragraphs = read("Telemetri pågår.", { extra: (text) => [ai(text, "Telemetri", "Övervakning.")] });
    expect(unexplainedAfterAi(["TELEMETRI", "tele", "metri"], paragraphs)).toEqual(["tele", "metri"]);
  });

  it("changes nothing when the AI has explained nothing", () => {
    const paragraphs = read("Telemetri pågår.");
    expect(unexplainedAfterAi(["Telemetri"], paragraphs)).toEqual(["Telemetri"]);
  });
});

describe("knownTermCount", () => {
  it("counts a glossary word once however often it appears", () => {
    const paragraphs = read("Måttlig coxartros höger.\nCoxartros oförändrad.");
    expect(terms(paragraphs).filter((term) => term.value === "coxartros")).toHaveLength(2);
    expect(knownTermCount(paragraphs)).toBe(1);
  });

  it("leaves out a word the AI explained and a glossary word with no explanation", () => {
    const blank: Pack = {
      id: "blank-sv",
      domain: "health",
      language: "sv",
      version: "0.0.1",
      licence: "CC0-1.0",
      terms: [{ term: "telemetri", aliases: [], explain: "", status: "ai_draft", sources: [], checkedBy: null }],
      lexicon: [],
    };
    const paragraphs = read("Coxartros och telemetri. Sublingualt Temgesic ges.", {
      packs: [healthSv, blank],
      extra: (text) => [ai(text, "Sublingualt Temgesic", "Läkemedel under tungan.")],
    });
    expect(terms(paragraphs).map((term) => term.source)).toEqual(expect.arrayContaining(["glossary", "ai"]));
    expect(knownTermCount(paragraphs)).toBe(1);
  });

  it("is zero for a note with no glossary words", () => {
    expect(knownTermCount([])).toBe(0);
  });
});
