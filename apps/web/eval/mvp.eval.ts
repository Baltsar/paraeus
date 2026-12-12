import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildFolderData,
  healthSv,
  importPasted,
  placeAiTerms,
  shortFormsSv,
  type AiTerm,
  type DropReason,
  type Pack,
  type Placed,
} from "@paraeus/core";
import { it } from "vitest";
import { LOCAL_MODEL_URL, pickModel } from "./pick";
import { noteParagraphs } from "../src/model/noteText";

// The acceptance run of the MVP on a sealed set. It measures and asserts nothing about the score.
// The notes are never printed; only the sample file holds sentences of them.
//
// MVP_SET names notes.json ({ id, type, text, hardWords }[]), MVP_OUT names the folder for the results.
// The sealed set is never in the repository, so without MVP_SET the run is
// skipped and says why; a skip is not a pass, so it never reads as a score.

const STANDING_SENTENCE = "Anteckningarna är påhittade och skrivna av modeller. Riktiga är stökigare.";
const SAMPLE_SIZE = 100;
const SAMPLE_SEED = 20261202;
const SHORT_NOTE_WORDS = 150;
const SHORT_NOTE_SECONDS = 60;
const TEST_TIMEOUT_MS = 4 * 60 * 60 * 1000;

// The packs of the local build, the same two as packsFor(true) in the app.
const PACKS: Pack[] = [healthSv, shortFormsSv];

type EvalNote = { id: string; type: string; text: string; hardWords: string[] };
type Origin = "glossary" | "short form" | "ai";
const ORIGINS: Origin[] = ["glossary", "short form", "ai"];

type Shown = { text: string; explain: string; origin: Origin; start: number };

const NO_SET =
  "MVP_SET is not set, so the MVP is not measured. Set MVP_SET to the sealed set's notes.json and MVP_OUT to a folder for the results.";

const requiredEnv = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} must be set.`);
  return value;
};

const isNote = (value: unknown): value is EvalNote => {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.type === "string" &&
    typeof record.text === "string" &&
    Array.isArray(record.hardWords) &&
    record.hardWords.every((word) => typeof word === "string")
  );
};

const readNotes = (path: string): EvalNote[] => {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("The set must be a non-empty list of notes.");
  const notes: EvalNote[] = [];
  for (const item of parsed as unknown[]) {
    if (!isNote(item)) throw new Error("The set holds a note with the wrong shape.");
    notes.push(item);
  }
  return notes;
};

// Seeded, so the sample is the same on every run of the same answers.
const mulberry32 = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffled = <T>(items: readonly T[], random: () => number): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
};

const percent = (part: number, whole: number): string => (whole === 0 ? "n/a" : `${((100 * part) / whole).toFixed(1)}%`);

type NoteResult = {
  id: string;
  type: string;
  words: number;
  seconds: number;
  aiTerms: AiTerm[];
  placed: { text: string; explain: string; source: Placed["source"]; shortForm: boolean; start: number; end: number }[];
  dropped: { word: string; explain: string; reason: DropReason }[];
  shown: { text: string; explain: string; origin: Origin }[];
  explained: { word: string; origin: Origin | null }[];
};

it(
  "measures the MVP on the sealed set",
  async (context) => {
    const setFile = process.env.MVP_SET;
    if (setFile === undefined || setFile === "") {
      console.log(NO_SET);
      return context.skip(NO_SET);
    }
    const notes = readNotes(setFile);
    const out = requiredEnv("MVP_OUT");
    mkdirSync(out, { recursive: true });

    // MVP_PROVIDER and MVP_KEY measure a provider from the table instead of the local model.
    const picked = pickModel(process.env, (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
      globalThis.fetch(input, init),
    );
    const model = picked.model;
    if (!(await model.isUp())) {
      throw new Error(picked.name === "the local model" ? `No model answers on ${LOCAL_MODEL_URL}.` : `${picked.name} did not accept the key or did not answer.`);
    }

    const results: NoteResult[] = [];
    let notSent = 0;
    const sentenceOf = new Map<string, string>();
    const sampleRows: { key: string; word: string; sentence: string; explanation: string; source: Origin }[] = [];

    for (const note of notes) {
      const started = performance.now();
      const documents = importPasted(note.text, `${note.id}.txt`);
      const data = buildFolderData(documents, PACKS);
      const aiTerms: AiTerm[] = [];
      const placed: Placed[] = [];
      const droppedAll: NoteResult["dropped"] = [];
      const shown: Shown[] = [];

      for (const document of documents) {
        // The same text the app would send; a note it would not offer is not sent.
        const input = picked.input(document);
        if (input === null) {
          notSent += 1;
          continue;
        }
        const terms = await model.explain(input);
        aiTerms.push(...terms);
        const placement = placeAiTerms(document.text, terms);
        placed.push(...placement.placed);
        for (const drop of placement.dropped) droppedAll.push({ word: drop.term.word, explain: drop.term.explain, reason: drop.reason });

        const sentences = data.sentences.filter((sentence) => sentence.documentId === document.id);
        const annotationsBySentence = new Map<string, typeof data.annotations>();
        for (const annotation of data.annotations) {
          const list = annotationsBySentence.get(annotation.sentenceId) ?? [];
          list.push(annotation);
          annotationsBySentence.set(annotation.sentenceId, list);
        }
        // The same merge the note screen makes.
        const paragraphs = noteParagraphs(document, sentences, annotationsBySentence, PACKS, placement.placed);
        let cursor = 0;
        for (const paragraph of paragraphs) {
          for (const segment of paragraph.segments) {
            if (segment.kind !== "term") continue;
            const origin: Origin = segment.source === "ai" ? "ai" : segment.shortForm ? "short form" : "glossary";
            const start = document.text.indexOf(segment.text, cursor);
            if (start >= 0) cursor = start + segment.text.length;
            shown.push({ text: segment.text, explain: segment.explain, origin, start: start >= 0 ? start : 0 });
            const sentence = sentences.find((candidate) => start >= candidate.start && start < candidate.end);
            sentenceOf.set(`${note.id}:${shown.length - 1}`, sentence?.text ?? "");
          }
        }
      }
      const seconds = (performance.now() - started) / 1000;

      const explained = [...new Set(note.hardWords.map((word) => word.toLowerCase()))].map((word) => {
        const hits = shown.filter((span) => span.text.toLowerCase() === word);
        const origin = ORIGINS.find((candidate) => hits.some((hit) => hit.origin === candidate)) ?? null;
        return { word, origin };
      });

      shown.forEach((span, position) => {
        sampleRows.push({
          key: `${note.id}:${position}`,
          word: span.text,
          sentence: sentenceOf.get(`${note.id}:${position}`) ?? "",
          explanation: span.explain,
          source: span.origin,
        });
      });

      results.push({
        id: note.id,
        type: note.type,
        words: note.text.split(/\s+/u).filter((word) => word !== "").length,
        seconds,
        aiTerms,
        placed: placed.map((span) => ({
          text: span.text,
          explain: span.explain,
          source: span.source,
          shortForm: span.shortForm,
          start: span.start,
          end: span.end,
        })),
        dropped: droppedAll,
        shown: shown.map((span) => ({ text: span.text, explain: span.explain, origin: span.origin })),
        explained,
      });
      process.stdout.write(`note ${results.length}/${notes.length} done in ${seconds.toFixed(1)} s\n`);
    }

    writeFileSync(join(out, "answers.json"), `${JSON.stringify(results, null, 2)}\n`);

    const random = mulberry32(SAMPLE_SEED);
    const sample = shuffled(sampleRows, random)
      .slice(0, SAMPLE_SIZE)
      .map(({ word, sentence, explanation, source }, position) => ({ n: position + 1, word, sentence, explanation, source }));
    writeFileSync(join(out, "sample.json"), `${JSON.stringify(sample, null, 2)}\n`);

    // Numbers only from here on.
    console.log(`Measured ${picked.name}. Documents too long for AI, not sent: ${notSent}`);
    const pairs = results.flatMap((result) => result.explained);
    const covered = pairs.filter((pair) => pair.origin !== null).length;
    console.log(`Hard words explained and shown (per note, distinct): ${covered} of ${pairs.length} = ${percent(covered, pairs.length)}`);
    for (const origin of ORIGINS) {
      const count = pairs.filter((pair) => pair.origin === origin).length;
      console.log(`  by ${origin}: ${count} of ${pairs.length} = ${percent(count, pairs.length)}`);
    }
    const distinctWords = new Map<string, boolean>();
    for (const pair of pairs) distinctWords.set(pair.word, (distinctWords.get(pair.word) ?? false) || pair.origin !== null);
    const distinctCovered = [...distinctWords.values()].filter(Boolean).length;
    console.log(`Hard words across the set, distinct (explained in at least one note): ${distinctCovered} of ${distinctWords.size} = ${percent(distinctCovered, distinctWords.size)}`);

    const reasons = new Map<string, number>();
    for (const result of results) for (const drop of result.dropped) reasons.set(drop.reason, (reasons.get(drop.reason) ?? 0) + 1);
    const answers = results.reduce((sum, result) => sum + result.aiTerms.length, 0);
    console.log(`AI answers: ${answers}, dropped: ${[...reasons.values()].reduce((a, b) => a + b, 0)}`);
    for (const [reason, count] of [...reasons.entries()].sort()) console.log(`  dropped ${reason}: ${count}`);

    const seconds = results.map((result) => result.seconds);
    const mean = seconds.reduce((a, b) => a + b, 0) / seconds.length;
    console.log(`Seconds per note: mean ${mean.toFixed(1)}, max ${Math.max(...seconds).toFixed(1)}`);
    const short = results.filter((result) => result.words <= SHORT_NOTE_WORDS);
    const quick = short.filter((result) => result.seconds < SHORT_NOTE_SECONDS).length;
    console.log(`Notes of ${SHORT_NOTE_WORDS} words or less under ${SHORT_NOTE_SECONDS} s: ${quick} of ${short.length} = ${percent(quick, short.length)}`);
    console.log(STANDING_SENTENCE);
  },
  TEST_TIMEOUT_MS,
);
