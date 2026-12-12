import type { SourceDocument } from "./model";
import { SourceDocumentSchema } from "./model";
import { FORMAT_VERSION } from "./version";

export type PackReference = { id: string; version: string; licence: string };

export type ReadFolderReason = "invalid" | "newer-version" | "unknown-version";

export type ReadFolderSuccess = {
  ok: true;
  documents: SourceDocument[];
  packs: PackReference[];
};

export type ReadFolderFailure = { ok: false; reason: ReadFolderReason; message: string };

export type ReadFolderResult = ReadFolderSuccess | ReadFolderFailure;

// The copy is fixed: the interface shows it as it is, and a person who cannot
// open their own folder should be told what kind of problem they have.
const MESSAGES: Record<ReadFolderReason, string> = {
  invalid: "Mappen kunde inte läsas: paraeus.json har fel format.",
  "newer-version": "Mappen är skapad av en nyare version av Paraeus. Uppdatera sidan och försök igen.",
  "unknown-version": "Mappen har en okänd formatversion och kan inte öppnas.",
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const failure = (reason: ReadFolderReason): ReadFolderFailure => ({
  ok: false,
  reason,
  message: MESSAGES[reason],
});

// Only `major.minor.patch` counts. A prerelease or a build suffix is not a
// version this app has written, so it is treated as unknown rather than guessed.
const parseVersion = (value: string): [number, number, number] | null => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
  if (match === null) return null;
  return [Number(match[1] ?? "0"), Number(match[2] ?? "0"), Number(match[3] ?? "0")];
};

// 0.1.0 folders were written before the "paste-text" connector existed, and
// 0.2.0 folders before an annotation could say whom it is about. Their documents
// have the same shape, so they still open; annotations are recomputed, so what
// a 0.2.0 folder lacks is filled in. The current version is always readable;
// every older one must be listed here on purpose.
const READABLE_OLDER_VERSIONS: readonly (readonly [number, number, number])[] = [
  [0, 1, 0],
  [0, 2, 0],
];

const compareVersions = (
  left: readonly [number, number, number],
  right: readonly [number, number, number],
): number => {
  for (let position = 0; position < 3; position += 1) {
    const a = left[position] ?? 0;
    const b = right[position] ?? 0;
    if (a !== b) return a < b ? -1 : 1;
  }
  return 0;
};

const readPack = (value: unknown): PackReference | null => {
  const pack = asRecord(value);
  if (pack === null) return null;
  const { id, version, licence } = pack;
  if (typeof id !== "string" || typeof version !== "string" || typeof licence !== "string") return null;
  return { id, version, licence };
};

/**
 * Reads a `paraeus.json` back into the documents the app works from. The
 * derived data in the file is ignored, because the app recomputes it from the
 * documents and the packs it ships; a file from another version cannot be
 * trusted to have the same derivations, so it is refused with a reason instead.
 */
export const readFolder = (paraeusJson: unknown): ReadFolderResult => {
  const index = asRecord(paraeusJson);
  if (index === null || typeof index.formatVersion !== "string") return failure("invalid");

  const version = parseVersion(index.formatVersion);
  const current = parseVersion(FORMAT_VERSION);
  if (version === null || current === null) return failure("unknown-version");

  const order = compareVersions(version, current);
  if (order > 0) return failure("newer-version");
  const readable =
    order === 0 || READABLE_OLDER_VERSIONS.some((older) => compareVersions(version, older) === 0);
  if (!readable) return failure("unknown-version");

  if (!Array.isArray(index.documents)) return failure("invalid");
  const documents: SourceDocument[] = [];
  for (const value of index.documents) {
    const parsed = SourceDocumentSchema.safeParse(value);
    if (!parsed.success) return failure("invalid");
    documents.push(parsed.data);
  }

  if (!Array.isArray(index.packs)) return failure("invalid");
  const packs: PackReference[] = [];
  for (const value of index.packs) {
    const pack = readPack(value);
    if (pack === null) return failure("invalid");
    packs.push(pack);
  }

  return { ok: true, documents, packs };
};
