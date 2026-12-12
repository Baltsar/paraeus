import { describe, expect, it } from "vitest";
import {
  healthSv,
  importAll,
  type Annotation,
  type Sentence,
  type SourceDocument,
} from "@paraeus/core";
import demoExport from "../demo/demo-export.json";
import { buildFiles, loadIndex, type AppIndex } from "./appIndex";
import { atlasPlaces, atlasSummary, litNotes, newestMentions, type AtlasPlace } from "./atlasPlaces";

type LineInput = { text: string; regions?: string[]; hedge?: boolean };

type NoteInput = { date: string | null; title: string | null; lines: LineInput[] };

// A hand-built index keeps the given note order, so the tests can pin how the
// atlas treats dates and sentence order without going through an importer.
const indexOf = (notes: NoteInput[]): AppIndex => {
  const documents: SourceDocument[] = [];
  const byId = new Map<string, SourceDocument>();
  const sentencesByDoc = new Map<string, Sentence[]>();
  const annotationsBySentence = new Map<string, Annotation[]>();

  notes.forEach((note, noteIndex) => {
    const id = noteIndex.toString(16).padStart(16, "0");
    const document: SourceDocument = {
      id,
      domain: "health",
      sourceKind: "paste-text",
      title: note.title,
      author: null,
      issuer: null,
      date: note.date,
      receivedAt: null,
      language: "sv",
      text: note.lines.map((line) => line.text).join("\n"),
      origin: {
        connector: "paste-text",
        file: "test.txt",
        index: noteIndex,
        externalId: null,
      },
    };
    documents.push(document);
    byId.set(id, document);

    const sentences: Sentence[] = [];
    let offset = 0;
    note.lines.forEach((line, lineIndex) => {
      const sentence: Sentence = {
        id: `${id}:${lineIndex}`,
        documentId: id,
        index: lineIndex,
        start: offset,
        end: offset + line.text.length,
        text: line.text,
        section: null,
      };
      offset += line.text.length + 1;
      sentences.push(sentence);

      const annotations: Annotation[] = [];
      for (const region of line.regions ?? []) {
        annotations.push({
          kind: "region",
          sentenceId: sentence.id,
          start: 0,
          end: line.text.length,
          text: line.text,
          value: region,
          pack: "test",
        });
      }
      if (line.hedge === true) {
        annotations.push({
          kind: "hedge",
          sentenceId: sentence.id,
          start: 0,
          end: line.text.length,
          text: line.text,
          value: null,
          pack: "test",
        });
      }
      annotationsBySentence.set(sentence.id, annotations);
    });

    sentencesByDoc.set(id, sentences);
  });

  return {
    documents,
    byId,
    sentencesByDoc,
    annotationsBySentence,
    questions: [],
    regions: [],
    unknown: [],
    latest: documents[0] ?? null,
  };
};

const demoDocuments = importAll(
  [{ connector: "victor-json", json: demoExport, file: "demo-export.json" }],
  [],
).documents;

const demoIndex = (): AppIndex => {
  const files = buildFiles(demoDocuments, [healthSv], []);
  const result = loadIndex(files, [healthSv]);
  if (!result.ok) throw new Error(result.message);
  return result.index;
};

const findPlace = (places: readonly AtlasPlace[], region: string): AtlasPlace => {
  const found = places.find((place) => place.region === region);
  if (found === undefined) throw new Error(`Missing place ${region}`);
  return found;
};

const firstSentence = (index: AppIndex, documentId: string): Sentence => {
  const sentence = index.sentencesByDoc.get(documentId)?.[0];
  if (sentence === undefined) throw new Error(`Missing sentence for ${documentId}`);
  return sentence;
};

describe("atlasPlaces on the demo export", () => {
  const demo = atlasPlaces(demoIndex());

  it("lists the mentioned places in body order with their notes", () => {
    expect(demo.map((place) => [place.region, place.column, place.careful, place.notes.map((note) => note.date)])).toEqual([
      ["head", "left", false, ["2025-04-22"]],
      ["spine-lumbar", "right", true, ["2025-05-06", "2025-04-22"]],
      ["hip-left", "right", false, ["2025-02-12", "2025-01-14"]],
      ["leg-right", "left", false, ["2025-09-18"]],
      ["leg", "left", false, ["2025-09-18"]],
    ]);
  });

  it("keeps a hedge on the note without marking the place careful", () => {
    expect(findPlace(demo, "hip-left").notes.map((note) => note.careful)).toEqual([false, true]);
    expect(findPlace(demo, "head").notes[0]?.careful).toBe(true);
  });

  it("gives one mention per region in the newest spine note", () => {
    expect(findPlace(demo, "spine-lumbar").notes[0]?.mentions.map((mention) => [mention.text, mention.careful])).toEqual([
      ["DT ländrygg: Lätt sänkt höjd av L1 kotkropp, misstänkt osteoporotisk kompressionsfraktur.", true],
      ["Spondylos i nedre ländryggen, likadan som vid MR 2024.", false],
    ]);
  });

  it("lists the mentions of the older spine note in sentence order", () => {
    expect(findPlace(demo, "spine-lumbar").notes[1]?.mentions.map((mention) => mention.text)).toEqual([
      "Ont i ländryggen.",
      "Ömmar över L1.",
      "DT ländrygg beställs.",
    ]);
  });

  it("returns the newest mentions first", () => {
    expect(newestMentions(findPlace(demo, "spine-lumbar"), 2).map((entry) => [entry.note.date, entry.mention.careful])).toEqual([
      ["2025-05-06", true],
      ["2025-05-06", false],
    ]);
  });

  it("summarises the places, notes and date span", () => {
    expect(atlasSummary(demo)).toEqual({ places: 5, notes: 5, first: "2025-01-14", last: "2025-09-18" });
  });
});

describe("atlasPlaces on a hand-built index", () => {
  it("puts one sentence with two regions under both places", () => {
    const index = indexOf([
      {
        date: "2025-01-01",
        title: null,
        lines: [{ text: "Huvud och mage.", regions: ["head", "abdomen"] }],
      },
    ]);
    const places = atlasPlaces(index);
    const headMention = findPlace(places, "head").notes[0]?.mentions[0];
    const abdomenMention = findPlace(places, "abdomen").notes[0]?.mentions[0];

    expect(headMention?.sentenceId).toBe(abdomenMention?.sentenceId);
    expect(headMention?.text).toBe("Huvud och mage.");
  });

  it("keeps a whole limb and its named side as two places", () => {
    const index = indexOf([
      {
        date: "2025-01-01",
        title: null,
        lines: [
          { text: "Ont i höften.", regions: ["hip"] },
          { text: "Ont i vänster höft.", regions: ["hip-left"] },
        ],
      },
    ]);

    expect(atlasPlaces(index).map((place) => place.region)).toEqual(["hip", "hip-left"]);
  });

  it("sorts an unknown region last and ignores a region without a value", () => {
    const index = indexOf([
      { date: "2025-01-01", title: null, lines: [{ text: "Ont i magen.", regions: ["zzz"] }] },
      { date: "2025-01-02", title: null, lines: [{ text: "Ont i huvudet.", regions: ["head"] }] },
    ]);
    const headDocument = index.documents[1];
    if (headDocument === undefined) throw new Error("Expected a second document");
    const sentence = firstSentence(index, headDocument.id);
    const annotations = index.annotationsBySentence.get(sentence.id);
    if (annotations === undefined) throw new Error("Expected annotations");
    annotations.push({
      kind: "region",
      sentenceId: sentence.id,
      start: 0,
      end: sentence.text.length,
      text: sentence.text,
      value: null,
      pack: "test",
    });

    const places = atlasPlaces(index);

    expect(places.map((place) => place.region)).toEqual(["head", "zzz"]);
    expect(findPlace(places, "head").notes[0]?.mentions).toHaveLength(1);
  });

  it("keeps an undated note last and leaves its date out of the summary", () => {
    const index = indexOf([
      { date: "2025-05-01", title: null, lines: [{ text: "A.", regions: ["head"] }] },
      { date: "2025-03-01", title: null, lines: [{ text: "B.", regions: ["head"] }] },
      { date: null, title: null, lines: [{ text: "C.", regions: ["head"] }] },
    ]);
    const head = findPlace(atlasPlaces(index), "head");

    expect(head.notes.map((note) => note.date)).toEqual(["2025-05-01", "2025-03-01", null]);
    expect(atlasSummary([head])).toEqual({ places: 1, notes: 3, first: "2025-03-01", last: "2025-05-01" });
  });

  it("orders the mentions of a note by sentence index", () => {
    const index = indexOf([
      {
        date: "2025-01-01",
        title: null,
        lines: [
          { text: "Första.", regions: ["head"] },
          { text: "Andra.", regions: ["head"] },
        ],
      },
    ]);
    const document = index.documents[0];
    if (document === undefined) throw new Error("Expected a document");
    const sentences = index.sentencesByDoc.get(document.id);
    if (sentences === undefined) throw new Error("Expected sentences");
    index.sentencesByDoc.set(document.id, [...sentences].reverse());

    expect(findPlace(atlasPlaces(index), "head").notes[0]?.mentions.map((mention) => mention.text)).toEqual([
      "Första.",
      "Andra.",
    ]);
  });

  it("reports no date span when every note is undated", () => {
    const index = indexOf([{ date: null, title: null, lines: [{ text: "A.", regions: ["head"] }] }]);

    expect(atlasSummary(atlasPlaces(index))).toEqual({ places: 1, notes: 1, first: null, last: null });
  });

  it("uses the only date for both ends of the span", () => {
    const index = indexOf([{ date: "2025-04-01", title: null, lines: [{ text: "A.", regions: ["head"] }] }]);
    const summary = atlasSummary(atlasPlaces(index));

    expect(summary.first).toBe("2025-04-01");
    expect(summary.last).toBe("2025-04-01");
  });

  it("returns the sentence text unchanged, spacing included", () => {
    const text = "  Ont  i huvudet.";
    const index = indexOf([{ date: "2025-01-01", title: null, lines: [{ text, regions: ["head"] }] }]);

    expect(findPlace(atlasPlaces(index), "head").notes[0]?.mentions[0]?.text).toBe(text);
  });

  it("returns nothing when no sentence names a region", () => {
    const index = indexOf([{ date: "2025-01-01", title: null, lines: [{ text: "Ingen kroppsdel." }] }]);

    expect(atlasPlaces(index)).toEqual([]);
    expect(atlasSummary([])).toEqual({ places: 0, notes: 0, first: null, last: null });
  });
});

describe("atlasPlaces with places the note puts aside", () => {
  const indexFor = (text: string): AppIndex => {
    const document: SourceDocument = {
      id: "00000000000000a1",
      domain: "health",
      sourceKind: "paste-text",
      title: "Besök",
      author: null,
      issuer: null,
      date: "2026-03-01",
      receivedAt: null,
      language: "sv",
      text,
      origin: { connector: "paste-text", file: "test.txt", index: 0, externalId: null },
    };
    const result = loadIndex(buildFiles([document], [healthSv], []), [healthSv]);
    if (!result.ok) throw new Error(result.message);
    return result.index;
  };

  it("dims a place the note only rules out and counts no note for it", () => {
    const index = indexFor("Ingen skallfraktur. Ont i bröstet.");
    const head = findPlace(atlasPlaces(index), "head");

    expect(head.aside).toBe("ruled-out");
    expect(head.notes[0]?.mentions[0]?.aside).toBe("ruled-out");
    expect(litNotes(head)).toBe(0);
    expect(findPlace(atlasPlaces(index), "chest").aside).toBeNull();
    expect(index.regions.map(({ value }) => value)).toEqual(["chest"]);
  });

  it("keeps a place lit when one of its mentions is a finding", () => {
    const chest = findPlace(atlasPlaces(indexFor("Ingen smärta i bröstet. Tryck över bröstet.")), "chest");

    expect(chest.aside).toBeNull();
    expect(chest.notes[0]?.mentions.map(({ aside }) => aside)).toEqual(["ruled-out", null]);
    expect(litNotes(chest)).toBe(1);
  });

  it("puts a relative's disease aside", () => {
    const index = indexFor("Hereditet: mor bröstcancer.\nOnt i magen.");

    expect(findPlace(atlasPlaces(index), "chest").aside).toBe("relative");
    expect(index.regions.map(({ value }) => value)).toEqual(["abdomen"]);
  });

  it("dims a routine status line with nothing wrong in it", () => {
    const index = indexFor("Hjärta: RR, inga blåsljud.\nBuk: mjuk, öm i höger fossa.");

    expect(findPlace(atlasPlaces(index), "chest").aside).toBe("ruled-out");
    expect(findPlace(atlasPlaces(index), "abdomen").aside).toBeNull();
    expect(index.regions.map(({ value }) => value)).toEqual(["abdomen"]);
  });

  it("keeps an earlier event lit and gives its year", () => {
    const chest = findPlace(atlasPlaces(indexFor("Tidigare sjukdomar: Hjärtinfarkt 2009.")), "chest");

    expect(chest.aside).toBeNull();
    expect(chest.notes[0]?.mentions[0]?.year).toBe(2009);
    expect(litNotes(chest)).toBe(1);
  });
});
