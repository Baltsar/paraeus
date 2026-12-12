import { describe, expect, it } from "vitest";
import { canSaveToDirectory, readDirectory, saveToDirectory } from "./directory";

class FakeFileHandle {
  readonly kind = "file" as const;
  bytes: Uint8Array;

  constructor(readonly name: string, bytes: Uint8Array = new Uint8Array()) {
    this.bytes = bytes;
  }

  async getFile(): Promise<{ arrayBuffer: () => Promise<ArrayBuffer> }> {
    const bytes = this.bytes;
    return { arrayBuffer: async () => bytes.slice().buffer };
  }

  async createWritable(): Promise<{
    write: (chunk: Uint8Array) => Promise<void>;
    close: () => Promise<void>;
  }> {
    const chunks: Uint8Array[] = [];
    return {
      write: async (chunk) => {
        chunks.push(chunk.slice());
      },
      close: async () => {
        this.bytes = joinBytes(chunks);
      },
    };
  }
}

class FakeDirectoryHandle {
  readonly kind = "directory" as const;
  readonly children = new Map<string, FakeDirectoryHandle | FakeFileHandle>();

  constructor(readonly name: string) {}

  async getDirectoryHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<FakeDirectoryHandle> {
    const existing = this.children.get(name);
    if (existing instanceof FakeDirectoryHandle) return existing;
    if (existing !== undefined) throw new Error(`${name} is a file`);
    if (options?.create !== true) throw new Error(`${name} does not exist`);

    const directory = new FakeDirectoryHandle(name);
    this.children.set(name, directory);
    return directory;
  }

  async getFileHandle(name: string, options?: { create?: boolean }): Promise<FakeFileHandle> {
    const existing = this.children.get(name);
    if (existing instanceof FakeFileHandle) return existing;
    if (existing !== undefined) throw new Error(`${name} is a directory`);
    if (options?.create !== true) throw new Error(`${name} does not exist`);

    const file = new FakeFileHandle(name);
    this.children.set(name, file);
    return file;
  }

  async *values(): AsyncIterableIterator<FakeDirectoryHandle | FakeFileHandle> {
    yield* this.children.values();
  }
}

const encoder = new TextEncoder();

function encode(text: string): Uint8Array {
  return encoder.encode(text);
}

function joinBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

function snapshot(
  directory: FakeDirectoryHandle,
  prefix = "",
): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  for (const [name, child] of directory.children) {
    const path = prefix === "" ? name : `${prefix}/${name}`;
    if (child instanceof FakeFileHandle) {
      files.set(path, child.bytes);
      continue;
    }
    for (const [nestedPath, bytes] of snapshot(child, path)) {
      files.set(nestedPath, bytes);
    }
  }
  return files;
}

function asDirectoryHandle(
  handle: FakeDirectoryHandle,
): FileSystemDirectoryHandle {
  return handle as unknown as FileSystemDirectoryHandle;
}

describe("canSaveToDirectory", () => {
  it("is false when the page has no directory picker", () => {
    expect(canSaveToDirectory()).toBe(false);
  });
});

describe("saveToDirectory", () => {
  it("writes every file, creating the folders it needs", async () => {
    const root = new FakeDirectoryHandle("paraeus");
    const files = new Map<string, Uint8Array>([
      ["LÄS MIG.md", encode("# Läs mig")],
      ["journal/2025-04-01-abc.md", encode("# Anteckning")],
      ["källor/victor.json", new Uint8Array([0, 1, 2, 250, 255])],
    ]);

    await saveToDirectory(asDirectoryHandle(root), files);

    const written = snapshot(root);
    expect([...written.keys()].sort()).toEqual([...files.keys()].sort());
    for (const [path, bytes] of files) {
      expect(written.get(path)).toEqual(bytes);
    }
  });

  it("writes into a folder that already exists", async () => {
    const root = new FakeDirectoryHandle("paraeus");
    const journal = new FakeDirectoryHandle("journal");
    root.children.set("journal", journal);

    await saveToDirectory(asDirectoryHandle(root), new Map([["journal/a.md", encode("a")]]));

    expect(snapshot(root).get("journal/a.md")).toEqual(encode("a"));
  });

  it("replaces a file that is already there", async () => {
    const root = new FakeDirectoryHandle("paraeus");
    root.children.set("paraeus.json", new FakeFileHandle("paraeus.json", encode("old")));

    await saveToDirectory(
      asDirectoryHandle(root),
      new Map([["paraeus.json", encode("new")]]),
    );

    expect(snapshot(root).get("paraeus.json")).toEqual(encode("new"));
  });

  it("drops paths that could leave the folder but keeps the safe ones", async () => {
    const root = new FakeDirectoryHandle("paraeus");
    const files = new Map<string, Uint8Array>([
      ["", encode("empty")],
      ["/", encode("root")],
      [".", encode("dot")],
      ["..", encode("up")],
      ["../x.txt", encode("up")],
      ["a/../../b.md", encode("up")],
      ["journal/a.md", encode("a")],
    ]);

    await saveToDirectory(asDirectoryHandle(root), files);

    expect([...snapshot(root).keys()]).toEqual(["journal/a.md"]);
  });

  it("cleans empty and current-directory segments", async () => {
    const root = new FakeDirectoryHandle("paraeus");

    await saveToDirectory(
      asDirectoryHandle(root),
      new Map([
        ["./journal//a.md", encode("a")],
        ["källor/./victor.json", encode("v")],
      ]),
    );

    expect([...snapshot(root).keys()].sort()).toEqual(["journal/a.md", "källor/victor.json"]);
  });
});

describe("readDirectory", () => {
  it("reads nested files with their bytes", async () => {
    const root = new FakeDirectoryHandle("paraeus");
    const journal = new FakeDirectoryHandle("journal");
    root.children.set("paraeus.json", new FakeFileHandle("paraeus.json", encode('{"formatVersion":"0.1.0"}')));
    root.children.set("journal", journal);
    journal.children.set("a.md", new FakeFileHandle("a.md", encode("# Anteckning")));
    journal.children.set("källor", new FakeDirectoryHandle("källor"));
    const källor = journal.children.get("källor");
    if (!(källor instanceof FakeDirectoryHandle)) throw new Error("Missing källor");
    källor.children.set("victor.json", new FakeFileHandle("victor.json", new Uint8Array([0, 1, 2, 250, 255])));

    const files = await readDirectory(asDirectoryHandle(root));

    expect([...files.keys()].sort()).toEqual(
      ["journal/a.md", "journal/källor/victor.json", "paraeus.json"].sort(),
    );
    expect(files.get("paraeus.json")).toEqual(encode('{"formatVersion":"0.1.0"}'));
    expect(files.get("journal/a.md")).toEqual(encode("# Anteckning"));
    expect(files.get("journal/källor/victor.json")).toEqual(new Uint8Array([0, 1, 2, 250, 255]));
  });

  it("skips dot-files and dot-folders", async () => {
    const root = new FakeDirectoryHandle("paraeus");
    root.children.set(".DS_Store", new FakeFileHandle(".DS_Store", encode("metadata")));
    const git = new FakeDirectoryHandle(".git");
    git.children.set("config", new FakeFileHandle("config", encode("config")));
    root.children.set(".git", git);
    root.children.set("paraeus.json", new FakeFileHandle("paraeus.json", encode("{}")));

    const files = await readDirectory(asDirectoryHandle(root));

    expect([...files.keys()]).toEqual(["paraeus.json"]);
  });

  it("reads decomposed Swedish names as composed ones", async () => {
    const root = new FakeDirectoryHandle("paraeus");
    const decomposedFolder = new FakeDirectoryHandle("ka\u0308llor");
    decomposedFolder.children.set(
      "victor.json",
      new FakeFileHandle("victor.json", encode("v")),
    );
    root.children.set(decomposedFolder.name, decomposedFolder);
    const decomposedFile = new FakeFileHandle("LA\u0308S MIG.md", encode("läs"));
    root.children.set(decomposedFile.name, decomposedFile);

    const files = await readDirectory(asDirectoryHandle(root));

    expect([...files.keys()].sort()).toEqual(["källor/victor.json", "LÄS MIG.md"].sort());
  });

  it("gives an empty folder an empty map", async () => {
    const files = await readDirectory(asDirectoryHandle(new FakeDirectoryHandle("paraeus")));

    expect(files.size).toBe(0);
  });
});
