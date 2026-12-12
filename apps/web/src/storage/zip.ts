import { unzipSync, zipSync, type Zippable } from "fflate";
import type { FolderFiles } from "./folderStore";

/** The top level of a Paraeus folder; a wrapper directory above these is not part of it. */
const KNOWN_TOP_LEVEL = new Set([
  "journal",
  "källor",
  "ai",
  "paraeus.json",
  "LÄS MIG.md",
]);

const TEXT_COMPRESSION_LEVEL = 6;
// Imported exports are kept byte for byte, so they are stored rather than deflated.
const SOURCE_COMPRESSION_LEVEL = 0;

export function toZip(files: FolderFiles): Uint8Array {
  const entries: Zippable = {};
  for (const [path, bytes] of files) {
    const level = path.startsWith("källor/")
      ? SOURCE_COMPRESSION_LEVEL
      : TEXT_COMPRESSION_LEVEL;
    entries[path] = [bytes, { level }];
  }
  return zipSync(entries);
}

export function fromZip(bytes: Uint8Array): FolderFiles {
  const unzipped = unzipSync(bytes);
  const entries: [string, Uint8Array][] = [];

  for (const [storedPath, data] of Object.entries(unzipped)) {
    // Directory entries carry no file of their own.
    if (storedPath.endsWith("/")) continue;
    const path = repairZipName(storedPath);
    // Finder's "Compress" adds metadata entries, and one of them above the folder
    // would hide the single wrapper directory from the prefix detection below.
    if (isMacMetadata(path)) continue;
    if (path.startsWith("/") || path.includes("\\")) continue;
    if (path.split("/").includes("..")) continue;
    // Zips made on macOS often store decomposed letters (a + diaeresis for ä); the
    // folder format names "källor" and "LÄS MIG.md" in composed form.
    entries.push([path.normalize("NFC"), data]);
  }

  const prefix = sharedTopLevelPrefix(entries.map(([path]) => path));
  const files: FolderFiles = new Map();
  for (const [path, data] of entries) {
    files.set(prefix === null ? path : path.slice(prefix.length + 1), data);
  }
  return files;
}

/**
 * Finder's Archive Utility sometimes omits the UTF-8 flag on an entry name, so
 * fflate decodes the raw bytes as latin1: "källor" arrives as "kÃ¤llor". When
 * every character fits in a byte, read those characters back as bytes and decode
 * them as strict UTF-8. A name that is already correct either has no character
 * above 127, or one of them is not a valid UTF-8 byte, so it comes back unchanged.
 */
export function repairZipName(name: string): string {
  const bytes: number[] = [];
  let high = false;
  for (let index = 0; index < name.length; index += 1) {
    const code = name.charCodeAt(index);
    // A character above 255 cannot have come from a single byte of the name.
    if (code > 255) return name;
    if (code > 127) high = true;
    bytes.push(code);
  }
  if (!high) return name;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return name;
  }
}

/** macOS zips carry Finder bookkeeping that is not part of the folder. */
function isMacMetadata(path: string): boolean {
  if (path.startsWith("__MACOSX/")) return true;
  const lastSegment = path.slice(path.lastIndexOf("/") + 1);
  return lastSegment === ".DS_Store" || lastSegment.startsWith("._");
}

/**
 * A zip made from a folder usually has one wrapper directory holding the whole
 * folder. Strip it, but only when no known top-level entry is inside it.
 */
function sharedTopLevelPrefix(paths: string[]): string | null {
  const [first] = paths;
  if (first === undefined) return null;

  const prefix = first.split("/")[0];
  if (prefix === undefined || prefix === "" || KNOWN_TOP_LEVEL.has(prefix)) {
    return null;
  }

  const nested = paths.every((path) => path.startsWith(`${prefix}/`));
  return nested ? prefix : null;
}
