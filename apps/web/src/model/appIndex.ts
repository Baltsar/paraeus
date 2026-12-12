import {
  asideOf,
  buildFolderData,
  readFolder,
  renderFolder,
  sourcePaths,
  unknownTerms,
  type Annotation,
  type Pack,
  type Question,
  type Sentence,
  type SourceDocument,
} from "@paraeus/core";
import type { FolderFiles } from "../storage/folderStore";

const INDEX_PATH = "paraeus.json";
const SOURCES_PREFIX = "källor/";
const MISSING_INDEX_MESSAGE = "Mappen saknar paraeus.json och kan inte öppnas.";

type DerivedData = ReturnType<typeof buildFolderData>;

export type AppIndex = {
  documents: SourceDocument[];
  byId: Map<string, SourceDocument>;
  sentencesByDoc: Map<string, Sentence[]>;
  annotationsBySentence: Map<string, Annotation[]>;
  questions: Question[];
  regions: { value: string; documentIds: string[] }[];
  unknown: string[];
  latest: SourceDocument | null;
};

export type LoadResult =
  | { ok: true; index: AppIndex; rewritten: FolderFiles | null }
  | { ok: false; message: string };

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

const hasSameBytes = (stored: Uint8Array | undefined, rendered: Uint8Array): boolean => {
  if (stored === undefined || stored.length !== rendered.length) return false;
  for (let index = 0; index < rendered.length; index += 1) {
    if (stored[index] !== rendered[index]) return false;
  }
  return true;
};

/**
 * The Swedish message for a broken index lives in `readFolder`, so it is asked
 * with a value it must reject instead of copying the text into the web app.
 */
const invalidFolderMessage = (): string => {
  const result = readFolder("not json");
  if (result.ok) {
    // readFolder only accepts an object, so this would mean its contract changed.
    throw new Error("readFolder accepted a value that is not a folder.");
  }
  return result.message;
};

// The newest note is the first card on the overview, so the notes are ordered
// by date descending. Notes without a date cannot be placed in time and go last,
// in id order so the same folder always renders the same list.
const byNewest = (a: SourceDocument, b: SourceDocument): number => {
  if (a.date === b.date) {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }
  if (a.date === null) return 1;
  if (b.date === null) return -1;
  return a.date < b.date ? 1 : -1;
};

const groupBy = <Item, Key extends string>(
  items: readonly Item[],
  keyOf: (item: Item) => Key,
): Map<Key, Item[]> => {
  const grouped = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = grouped.get(key);
    if (list === undefined) {
      grouped.set(key, [item]);
    } else {
      list.push(item);
    }
  }
  return grouped;
};

const buildIndex = (documents: SourceDocument[], data: DerivedData): AppIndex => {
  const ordered = documents.slice().sort(byNewest);

  const sentencesByDoc = groupBy(data.sentences, (sentence) => sentence.documentId);
  const annotationsBySentence = groupBy(data.annotations, (annotation) => annotation.sentenceId);

  // Each document keeps its own question order; the documents themselves decide
  // which question comes first, so the overview can show the newest note's
  // questions first.
  const questionsByDoc = groupBy(data.questions, (question) => question.documentId);
  const questions = ordered.flatMap((document) => questionsByDoc.get(document.id) ?? []);

  const documentIdsBySentence = new Map<string, string>();
  const textsBySentence = new Map<string, string>();
  for (const sentence of data.sentences) {
    documentIdsBySentence.set(sentence.id, sentence.documentId);
    textsBySentence.set(sentence.id, sentence.text);
  }

  // A place the note only rules out, or that is a relative's, is no finding on
  // the person's body, so the overview does not count it.
  const regionsBySentence = groupBy(
    data.annotations.filter((annotation) => annotation.kind === "region"),
    (annotation) => annotation.sentenceId,
  );
  const idsByRegion = new Map<string, Set<string>>();
  for (const annotation of data.annotations) {
    if (annotation.kind !== "region" || annotation.value === null) continue;
    const places = regionsBySentence.get(annotation.sentenceId) ?? [];
    if (asideOf(textsBySentence.get(annotation.sentenceId) ?? "", annotation, places) !== null) continue;
    const documentId = documentIdsBySentence.get(annotation.sentenceId);
    if (documentId === undefined) continue;
    const ids = idsByRegion.get(annotation.value);
    if (ids === undefined) {
      idsByRegion.set(annotation.value, new Set([documentId]));
    } else {
      ids.add(documentId);
    }
  }

  const rankByDocument = new Map<string, number>(
    ordered.map((document, index): [string, number] => [document.id, index]),
  );
  const regions = [...idsByRegion.entries()]
    .map(([value, ids]) => ({
      value,
      // The rank keeps the newest document first inside each region as well.
      documentIds: [...ids].sort(
        (a, b) => (rankByDocument.get(a) ?? 0) - (rankByDocument.get(b) ?? 0),
      ),
    }))
    .sort((a, b) => {
      if (a.documentIds.length !== b.documentIds.length) {
        return b.documentIds.length - a.documentIds.length;
      }
      return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
    });

  return {
    documents: ordered,
    byId: new Map<string, SourceDocument>(
      documents.map((document): [string, SourceDocument] => [document.id, document]),
    ),
    sentencesByDoc,
    annotationsBySentence,
    questions,
    regions,
    unknown: unknownTerms(data.sentences, data.annotations),
    latest: ordered[0] ?? null,
  };
};

/**
 * Rebuilds every derived file from `paraeus.json` and reports whether the stored
 * folder is stale. A newer glossary or a fixed rule therefore reaches notes that
 * were imported with an older version without the person re-importing anything.
 */
export const loadIndex = (files: FolderFiles, packs: Pack[]): LoadResult => {
  const storedIndex = files.get(INDEX_PATH);
  if (storedIndex === undefined) {
    return { ok: false, message: MISSING_INDEX_MESSAGE };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decode(storedIndex));
  } catch {
    return { ok: false, message: invalidFolderMessage() };
  }

  const folder = readFolder(parsed);
  if (!folder.ok) {
    return { ok: false, message: folder.message };
  }

  const data = buildFolderData(folder.documents, packs);
  const index = buildIndex(folder.documents, data);
  const rendered = renderFolder({ documents: folder.documents, ...data, packs });

  const rewritten: FolderFiles = new Map();
  let changed = false;
  for (const file of rendered) {
    const bytes = encode(file.content);
    rewritten.set(file.path, bytes);
    if (!hasSameBytes(files.get(file.path), bytes)) changed = true;
  }

  if (!changed) {
    return { ok: true, index, rewritten: null };
  }

  // The originals are evidence, not derived data, so they are carried over
  // byte for byte instead of being rendered again.
  for (const [path, bytes] of files) {
    if (path.startsWith(SOURCES_PREFIX)) rewritten.set(path, bytes);
  }

  return { ok: true, index, rewritten };
};

/**
 * Renders a new folder in memory, sources included. Import and re-import hand
 * the result to the store as one replacement, so a failed write never leaves a
 * half-written folder behind.
 */
export const buildFiles = (
  documents: SourceDocument[],
  packs: Pack[],
  sources: { name: string; bytes: Uint8Array }[],
): FolderFiles => {
  const data = buildFolderData(documents, packs);
  const files: FolderFiles = new Map();

  for (const file of renderFolder({ documents, ...data, packs })) {
    files.set(file.path, encode(file.content));
  }

  const paths = sourcePaths(sources.map((source) => source.name));
  sources.forEach((source, index) => {
    const path = paths[index];
    if (path !== undefined) files.set(path, source.bytes);
  });

  return files;
};
