import { annotate } from "./annotate";
import { importHisham } from "./importers/hisham";
import { mergeDocuments } from "./importers/merge";
import { importPasted } from "./importers/paste";
import { importVictor } from "./importers/victor";
import { splitSentences } from "./lang/sv/sentences";
import type { Annotation, Pack, Question, Sentence, SourceDocument } from "./model";
import { questionsFor } from "./questions";

export type Connector = "victor-json" | "hisham-json" | "paste-text";

export type ImportInput = { connector: Connector; json: unknown; file: string };

export type ImportResult = { documents: SourceDocument[]; added: number; unchanged: number };

export type FolderData = { sentences: Sentence[]; annotations: Annotation[]; questions: Question[] };

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * Tells the two exporters apart by the key only that exporter writes. A file
 * whose first note has neither key, both keys, or no object at all is unknown,
 * so the caller can ask the person instead of guessing.
 */
export const detectConnector = (json: unknown): Connector | null => {
  if (!Array.isArray(json)) return null;
  const first = asRecord(json[0]);
  if (first === null) return null;

  const hasBody = "body" in first;
  const hasContent = "content_md" in first;
  if (hasBody === hasContent) return null;
  return hasBody ? "victor-json" : "hisham-json";
};

// The CLI only ever receives a file name, but a browser drop may carry a path.
// Both separators are stripped so a Windows path cannot smuggle a directory in.
const basenameOf = (name: string): string => {
  const parts = name.split(/[/\\]+/).filter((part) => part !== "" && part !== "." && part !== "..");
  return parts.at(-1) ?? "fil";
};

/**
 * Maps imported file names to collision-free paths under `källor/`, keeping the
 * CLI's naming rule: the first copy keeps its name, later ones get `2-`, `3-`.
 * The original files are the evidence behind the notes, so they must never
 * overwrite each other.
 */
export const sourcePaths = (names: string[]): string[] => {
  const used = new Set<string>();
  return names.map((name) => {
    const base = basenameOf(name);
    let candidate = base;
    let counter = 2;
    while (used.has(candidate)) {
      candidate = `${counter}-${base}`;
      counter += 1;
    }
    used.add(candidate);
    return `källor/${candidate}`;
  });
};

/**
 * The derivation every view needs: sentences, their annotations and the
 * questions they raise. It is kept in core so the CLI and the web app cannot
 * drift apart in what a note means.
 */
export const buildFolderData = (documents: SourceDocument[], packs: Pack[]): FolderData => {
  const sentences = documents.flatMap((document) => splitSentences(document));
  const annotations = annotate(sentences, packs, documents);
  const questions = documents.flatMap((document) => questionsFor(document, sentences, annotations));
  return { sentences, annotations, questions };
};

/**
 * Imports one or more exports and merges them into the stored notes. The id is
 * content-based, so a superset export adds only the notes that are new since
 * the last import and leaves the rest untouched.
 */
export const importAll = (inputs: ImportInput[], existing: SourceDocument[]): ImportResult => {
  const imported = inputs.flatMap(({ connector, json, file }) => {
    if (connector === "paste-text") return importPasted(typeof json === "string" ? json : "", file);
    return connector === "victor-json" ? importVictor(json, file) : importHisham(json, file);
  });

  const existingIds = new Set(existing.map((document) => document.id));
  const newIds = new Set<string>();
  let unchanged = 0;
  for (const document of imported) {
    if (existingIds.has(document.id)) {
      unchanged += 1;
    } else {
      newIds.add(document.id);
    }
  }

  return {
    documents: mergeDocuments(existing, imported),
    added: newIds.size,
    unchanged,
  };
};
