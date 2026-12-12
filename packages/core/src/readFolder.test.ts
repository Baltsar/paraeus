import { describe, expect, it } from "vitest";
import hishamFixture from "../test/fixtures/hisham.json";
import victorFixture from "../test/fixtures/victor.json";
import { renderFolder } from "./folder";
import { importHisham } from "./importers/hisham";
import { mergeDocuments } from "./importers/merge";
import { importPasted } from "./importers/paste";
import { importVictor } from "./importers/victor";
import { healthSv } from "./packs/health-sv";
import { buildFolderData } from "./pipeline";
import { readFolder } from "./readFolder";

const documents = mergeDocuments(
  importVictor(victorFixture, "victor.json"),
  importHisham(hishamFixture, "hisham.json"),
);

type RawIndex = {
  formatVersion: string;
  documents: Record<string, unknown>[];
  packs: unknown[];
};

// The folder the CLI writes, built in memory so the test stays free of disk.
const folderIndex = (): RawIndex => {
  const files = renderFolder({ documents, ...buildFolderData(documents, [healthSv]), packs: [healthSv] });
  const file = files.find(({ path }) => path === "paraeus.json");
  if (file === undefined) throw new Error("Missing paraeus.json");
  return JSON.parse(file.content) as RawIndex;
};

const withoutKey = (value: Record<string, unknown>, key: string): Record<string, unknown> => {
  const copy = { ...value };
  delete copy[key];
  return copy;
};

describe("readFolder", () => {
  it("reads back the folder the CLI writes", () => {
    const result = readFolder(folderIndex());
    if (!result.ok) throw new Error(result.message);

    expect(result.documents).toEqual(documents);
    expect(result.documents).toHaveLength(4);
    expect(result.packs).toEqual([{ id: "health-sv", version: healthSv.version, licence: "CC BY-SA 4.0" }]);
  });

  it("ignores the derived data, because the app recomputes it", () => {
    const index = folderIndex();
    const result = readFolder({
      formatVersion: index.formatVersion,
      documents: index.documents,
      packs: index.packs,
    });
    if (!result.ok) throw new Error(result.message);
    expect(result.documents).toHaveLength(4);
  });

  it.each(["0.1.0", "0.2.0", "0.3.0"])("reads a folder from version %s", (formatVersion) => {
    const result = readFolder({ ...folderIndex(), formatVersion });
    if (!result.ok) throw new Error(result.message);
    expect(result.documents).toHaveLength(4);
  });

  it("gives a 0.2.0 folder the same places as a fresh import of its documents", () => {
    const text = "Hereditet för hjärtinfarkt (far, 61 år). Buk: mjuk, oöm. Svullet höger knä. Inläggs på hjärtavdelning.";
    const fresh = importPasted(text, "note.txt");
    const freshData = buildFolderData(fresh, [healthSv]);

    // A 0.2.0 folder as it was written then: annotations without `about`.
    const files = renderFolder({ documents: fresh, ...freshData, packs: [healthSv] });
    const index = files.find(({ path }) => path === "paraeus.json");
    if (index === undefined) throw new Error("Missing paraeus.json");
    const parsed = JSON.parse(index.content) as { annotations: Record<string, unknown>[] };
    const old = {
      ...parsed,
      formatVersion: "0.2.0",
      annotations: parsed.annotations.map((annotation) => withoutKey(annotation, "about")),
    };

    const result = readFolder(old);
    if (!result.ok) throw new Error(result.message);
    const reopened = buildFolderData(result.documents, [healthSv]);
    const regions = reopened.annotations.filter(({ kind }) => kind === "region");

    expect(reopened).toStrictEqual(freshData);
    expect(regions.map(({ value, about }) => [value, about])).toEqual([
      ["chest", "relative"],
      ["abdomen", undefined],
      ["leg-right", undefined],
      ["chest", "care-unit"],
    ]);
  });

  it("refuses a folder from a newer version", () => {
    expect(readFolder({ ...folderIndex(), formatVersion: "9.0.0" })).toEqual({
      ok: false,
      reason: "newer-version",
      message: "Mappen är skapad av en nyare version av Paraeus. Uppdatera sidan och försök igen.",
    });
  });

  it("refuses a format version it cannot place", () => {
    const expected = {
      ok: false,
      reason: "unknown-version",
      message: "Mappen har en okänd formatversion och kan inte öppnas.",
    };
    expect(readFolder({ ...folderIndex(), formatVersion: "x" })).toEqual(expected);
    expect(readFolder({ ...folderIndex(), formatVersion: "0.0.9" })).toEqual(expected);
    expect(readFolder({ ...folderIndex(), formatVersion: "0.1.0-beta" })).toEqual(expected);
  });

  it("refuses a document that is not valid", () => {
    const index = folderIndex();
    const first = index.documents[0];
    if (first === undefined) throw new Error("Missing document");

    const expected = {
      ok: false,
      reason: "invalid",
      message: "Mappen kunde inte läsas: paraeus.json har fel format.",
    };
    expect(readFolder({ ...index, documents: [withoutKey(first, "id")] })).toEqual(expected);
    expect(readFolder({ ...index, documents: "ingen lista" })).toEqual(expected);
    expect(readFolder({ ...index, packs: [{ id: "health-sv" }] })).toEqual(expected);
  });

  it("refuses anything that is not a folder index", () => {
    const expected = {
      ok: false,
      reason: "invalid",
      message: "Mappen kunde inte läsas: paraeus.json har fel format.",
    };
    expect(readFolder(null)).toEqual(expected);
    expect(readFolder([])).toEqual(expected);
    expect(readFolder({})).toEqual(expected);
    expect(readFolder({ formatVersion: 1, documents: [], packs: [] })).toEqual(expected);
  });
});
