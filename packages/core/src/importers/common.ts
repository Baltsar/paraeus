import { documentId, SourceDocumentSchema, type SourceDocument } from "../model";

export type RawItem = Record<string, unknown>;

export const asItem = (item: unknown, message: string): RawItem => {
  if (typeof item !== "object" || item === null || Array.isArray(item)) {
    throw new Error(message);
  }
  return item as RawItem;
};

export const readString = (item: RawItem, key: string, message: string): string => {
  const value = item[key];
  if (typeof value !== "string") {
    throw new Error(message);
  }
  return value;
};

export const emptyToNull = (value: string): string | null => (value.trim() === "" ? null : value);

type DocumentFields = {
  title: string | null;
  author: string | null;
  issuer: string | null;
  date: string | null;
  text: string;
  connector: "victor-json" | "hisham-json" | "paste-text";
  file: string;
  index: number;
  externalId: string | null;
  occurrence: number;
};

/**
 * Counts how often the same date, type and text has been seen in one export, so
 * identical notes keep separate ids instead of being merged.
 */
export const createOccurrenceCounter = (): ((date: string | null, title: string | null, text: string) => number) => {
  const seen = new Map<string, number>();
  return (date, title, text) => {
    const key = documentId(date, text, title);
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    return count;
  };
};

export const createDocument = (fields: DocumentFields): SourceDocument =>
  SourceDocumentSchema.parse({
    id: documentId(fields.date, fields.text, fields.title, fields.occurrence),
    domain: "health",
    sourceKind: "1177-note",
    title: fields.title,
    author: fields.author,
    issuer: fields.issuer,
    date: fields.date,
    receivedAt: null,
    language: "sv",
    text: fields.text,
    origin: {
      connector: fields.connector,
      file: fields.file,
      index: fields.index,
      externalId: fields.externalId,
    },
  });
