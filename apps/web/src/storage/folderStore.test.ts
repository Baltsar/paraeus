import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openFolderStore } from "./folderStore";

let databaseCounter = 0;

function newDatabaseName(): string {
  databaseCounter += 1;
  return `paraeus-test-${databaseCounter}`;
}

function sampleFiles(): Map<string, Uint8Array> {
  return new Map<string, Uint8Array>([
    ["LÄS MIG.md", new TextEncoder().encode("# Läs mig")],
    ["journal/2025-04-01-abc.md", new TextEncoder().encode("# Anteckning")],
    ["källor/victor.json", new Uint8Array([0, 1, 2, 250, 255])],
  ]);
}

async function expectSameFiles(
  actual: Map<string, Uint8Array>,
  expected: Map<string, Uint8Array>,
): Promise<void> {
  expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort());
  for (const [path, bytes] of expected) {
    expect(actual.get(path)).toEqual(bytes);
  }
}

describe("folderStore", () => {
  it("reads back every file it was given", async () => {
    const store = await openFolderStore(newDatabaseName());
    const files = sampleFiles();

    await store.replaceAll(files);

    await expectSameFiles(await store.readAll(), files);
    store.close();
  });

  it("replaces the whole folder instead of merging", async () => {
    const store = await openFolderStore(newDatabaseName());
    await store.replaceAll(sampleFiles());

    const replacement = new Map<string, Uint8Array>([
      ["paraeus.json", new TextEncoder().encode('{"formatVersion":"0.1.0"}')],
    ]);
    await store.replaceAll(replacement);

    await expectSameFiles(await store.readAll(), replacement);
    store.close();
  });

  it("keeps the previous files when a replacement fails", async () => {
    const store = await openFolderStore(newDatabaseName());
    const first = sampleFiles();
    await store.replaceAll(first);

    // A function cannot be structured-cloned, so the put throws and the
    // transaction is aborted after the clear and the first puts.
    const notBytes = { write: () => undefined } as unknown as Uint8Array;
    const broken = new Map<string, Uint8Array>([["journal/ny.md", notBytes]]);

    await expect(store.replaceAll(broken)).rejects.toBeDefined();

    await expectSameFiles(await store.readAll(), first);
    store.close();
  });

  it("clears every file", async () => {
    const store = await openFolderStore(newDatabaseName());
    await store.replaceAll(sampleFiles());

    await store.clear();

    expect((await store.readAll()).size).toBe(0);
    store.close();
  });
});
