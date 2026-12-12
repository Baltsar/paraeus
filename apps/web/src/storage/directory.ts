import type { FolderFiles } from "./folderStore";

declare global {
  interface Window {
    /** The File System Access API exists in Chrome and Edge only. */
    showDirectoryPicker?: (options?: {
      mode?: "read" | "readwrite";
    }) => Promise<FileSystemDirectoryHandle>;
  }

  // TypeScript's DOM lib declares the handles but not how to iterate a directory.
  interface FileSystemDirectoryHandle {
    values(): AsyncIterableIterator<FileSystemHandle>;
  }
}

export function canSaveToDirectory(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.showDirectoryPicker === "function"
  );
}

function safeSegments(path: string): string[] | null {
  const segments = path
    .split("/")
    .filter((segment) => segment !== "" && segment !== ".");
  if (segments.length === 0 || segments.includes("..")) return null;
  return segments;
}

export async function saveToDirectory(
  handle: FileSystemDirectoryHandle,
  files: FolderFiles,
): Promise<void> {
  for (const [path, bytes] of files) {
    const segments = safeSegments(path);
    if (segments === null) continue;

    const name = segments.pop();
    if (name === undefined) continue;

    let directory = handle;
    for (const segment of segments) {
      directory = await directory.getDirectoryHandle(segment, { create: true });
    }

    const fileHandle = await directory.getFileHandle(name, { create: true });
    const writable = await fileHandle.createWritable();
    // The DOM types only accept an ArrayBuffer-backed view, which slice returns.
    await writable.write(bytes.slice());
    await writable.close();
  }
}

export async function readDirectory(
  handle: FileSystemDirectoryHandle,
): Promise<FolderFiles> {
  const files: FolderFiles = new Map();
  await collectFiles(handle, "", files);
  return files;
}

async function collectFiles(
  directory: FileSystemDirectoryHandle,
  prefix: string,
  files: FolderFiles,
): Promise<void> {
  for await (const entry of directory.values()) {
    // Dot-files such as .DS_Store are not part of a Paraeus folder.
    if (entry.name.startsWith(".")) continue;

    const name = entry.name.normalize("NFC");
    const path = prefix === "" ? name : `${prefix}/${name}`;
    if (entry.kind === "file") {
      const file = await (entry as FileSystemFileHandle).getFile();
      files.set(path, new Uint8Array(await file.arrayBuffer()));
    } else {
      await collectFiles(entry as FileSystemDirectoryHandle, path, files);
    }
  }
}
