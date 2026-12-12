import { readFileSync } from "node:fs";
import { annotate, healthSv, importVictor, splitSentences } from "@paraeus/core";
import { describe, expect, it } from "vitest";
import { copies } from "../copy";
import { noteParagraphs, type Segment } from "../model/noteText";
import { sourceLine } from "../screens/sourceLine";

// Decision 8: the door explains "coxartros" with the glossary's own words, and the app
// gives that same explanation for the door's record line. The notes are read from the
// pages themselves, so editing either side alone fails here.
const RECORD_LINE = "Rtg vä höft: Måttlig coxartros.";
const PAGES = ["../../index.html", "../../forsta-din-journal.html"] as const;

const visible = (fragment: string): string => fragment.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

type Note = { rec: string; mean: string };

// Every note label that both quotes the record and says what it means.
const notesOn = (path: string): Note[] => {
  const html = readFileSync(new URL(path, import.meta.url), "utf8");
  return [...html.matchAll(/<div class="label">([\s\S]*?)<\/div>/g)].flatMap((label): Note[] => {
    const body = label[1] ?? "";
    const rec = body.match(/<p class="rec">([\s\S]*?)<\/p>/)?.[1];
    const mean = body.match(/<p class="mean">([\s\S]*?)<\/p>/)?.[1];
    return rec === undefined || mean === undefined ? [] : [{ rec: visible(rec), mean: visible(mean) }];
  });
};

const glossary = (): string => {
  const entry = healthSv.terms.find((term) => term.term === "coxartros");
  if (entry === undefined) throw new Error("coxartros is not in health-sv");
  return entry.explain;
};

// What the app makes of the door's record line: the coxartros segment of the note.
const appTerm = (): Extract<Segment, { kind: "term" }> => {
  const [document] = importVictor([{ title: "Röntgensvar", date: "2025-02-12", author: "A", body: RECORD_LINE }], "made-up.json");
  if (document === undefined) throw new Error("no document");
  const sentences = splitSentences(document);
  const annotations = annotate(sentences, [healthSv]);
  const bySentence = new Map<string, typeof annotations>();
  for (const annotation of annotations) {
    bySentence.set(annotation.sentenceId, [...(bySentence.get(annotation.sentenceId) ?? []), annotation]);
  }
  const term = noteParagraphs(document, sentences, bySentence, [healthSv], [])
    .flatMap((paragraph) => paragraph.segments)
    .find((segment): segment is Extract<Segment, { kind: "term" }> => segment.kind === "term" && segment.value === "coxartros");
  if (term === undefined) throw new Error("the app finds no coxartros in the record line");
  return term;
};

describe("the hip word on the door", () => {
  for (const path of PAGES) {
    it(`starts the glossary's explanation in every coxartros note on ${path}`, () => {
      const notes = notesOn(path).filter((note) => note.rec.includes("coxartros"));
      expect(notes.length).toBeGreaterThan(0);
      for (const note of notes) {
        expect(note.rec).toBe(RECORD_LINE);
        expect(glossary().startsWith(note.mean.replace(/\.$/, ""))).toBe(true);
      }
    });
  }

  it("gets the same explanation from the app for the door's record line", () => {
    expect(appTerm().explain).toBe(glossary());
  });

  // The card says where the explanation comes from, as the app does under the word.
  // If the word's status in the glossary changes, the app's line changes and so must the door's.
  it("tags the door's card with the line the app shows under coxartros", () => {
    const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
    const east = html.match(/<div class="note east">([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/)?.[1] ?? "";
    const tag = east.match(/<p class="src">([\s\S]*?)<\/p>/)?.[1];
    expect(tag).toBe(sourceLine(appTerm(), copies.sv.note, "Berget"));
    expect(tag).toBe("Ur Paraeus ordlista · inte granskad");
    expect(east).not.toContain("Så betyder det");
  });
});
