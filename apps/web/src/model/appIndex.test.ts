import { describe, expect, it } from "vitest";
import {
  healthSv,
  importAll,
  type Pack,
  type SourceDocument,
} from "@paraeus/core";
import hishamFixture from "../../../../packages/core/test/fixtures/hisham.json";
import victorFixture from "../../../../packages/core/test/fixtures/victor.json";
import type { FolderFiles } from "../storage/folderStore";
import { buildFiles, loadIndex, type AppIndex } from "./appIndex";

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

const documents: SourceDocument[] = importAll(
  [
    { connector: "victor-json", json: victorFixture, file: "victor.json" },
    { connector: "hisham-json", json: hishamFixture, file: "hisham.json" },
  ],
  [],
).documents;

const sources = [
  { name: "victor.json", bytes: encode(JSON.stringify(victorFixture)) },
  { name: "hisham.json", bytes: encode(JSON.stringify(hishamFixture)) },
];

const currentFiles = (): FolderFiles => buildFiles(documents, [healthSv], sources);

const openIndex = (files: FolderFiles, packs: Pack[] = [healthSv]): AppIndex => {
  const result = loadIndex(files, packs);
  if (!result.ok) throw new Error(result.message);
  return result.index;
};

const documentWithId = (index: AppIndex, id: string): SourceDocument => {
  const document = index.byId.get(id);
  if (document === undefined) throw new Error(`Missing document ${id}`);
  return document;
};

describe("appIndex", () => {
  it("loads the fixtures with the newest note first", () => {
    const files = currentFiles();

    const result = loadIndex(files, [healthSv]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.index.documents).toHaveLength(4);
    expect(result.index.latest?.date).toBe("2025-04-01");
    expect(result.index.latest?.title).toBe("Telefonkontakt");
  });

  it("does not rewrite a folder built with the same packs", () => {
    const result = loadIndex(currentFiles(), [healthSv]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rewritten).toBeNull();
  });

  it("collects body regions with the notes that mention them", () => {
    const index = openIndex(currentFiles());
    const roentgen = index.documents.find((document) => document.title === "Röntgensvar");

    if (roentgen === undefined) throw new Error("Missing Röntgensvar in the fixtures");

    const hipLeft = index.regions.find((region) => region.value === "hip-left");

    expect(hipLeft?.documentIds).toContain(roentgen.id);
    // A value is counted once per note even when the note mentions it twice.
    expect(hipLeft?.documentIds).toHaveLength(new Set(hipLeft?.documentIds).size);
  });

  it("puts the questions of the newest note first and keeps note order", () => {
    const index = openIndex(currentFiles());
    const newestWithQuestions = index.documents.find((document) =>
      index.questions.some((question) => question.documentId === document.id),
    );

    if (newestWithQuestions === undefined) {
      throw new Error("The fixtures should raise at least one question");
    }

    expect(index.questions[0]?.documentId).toBe(newestWithQuestions.id);

    // Questions are grouped by note in the same order as the documents, so the
    // overview can show the newest note's questions without sorting again.
    const rankByDocument = new Map(
      index.documents.map((document, rank): [string, number] => [document.id, rank]),
    );
    const ranks = index.questions.map((question) => rankByDocument.get(question.documentId) ?? -1);

    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it("rewrites the folder when the glossary has changed and keeps the sources", () => {
    const files = currentFiles();
    const extendedPack: Pack = {
      ...healthSv,
      terms: [
        ...healthSv.terms,
        {
          term: "gångförmåga",
          aliases: [],
          explain: "Hur bra du kan gå.",
          status: "ai_draft",
          sources: [],
          checkedBy: null,
        },
      ],
    };

    const result = loadIndex(files, [extendedPack]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rewritten).not.toBeNull();

    const rewritten = result.rewritten;
    if (rewritten === null) throw new Error("Expected a rewritten folder");
    expect(rewritten.get("källor/victor.json")).toEqual(files.get("källor/victor.json"));
    expect(rewritten.get("källor/hisham.json")).toEqual(files.get("källor/hisham.json"));
    expect([...rewritten.keys()]).toEqual(
      expect.arrayContaining(["paraeus.json", "LÄS MIG.md", "ai/LÄS MIG.md"]),
    );
  });

  it("rejects a folder from a newer format version with the core message", () => {
    const files = currentFiles();
    const indexBytes = files.get("paraeus.json");
    if (indexBytes === undefined) throw new Error("Missing paraeus.json");

    const parsed = JSON.parse(new TextDecoder().decode(indexBytes)) as Record<string, unknown>;
    files.set(
      "paraeus.json",
      encode(JSON.stringify({ ...parsed, formatVersion: "9.0.0" })),
    );

    expect(loadIndex(files, [healthSv])).toEqual({
      ok: false,
      message: "Mappen är skapad av en nyare version av Paraeus. Uppdatera sidan och försök igen.",
    });
  });

  it("uses the core message when paraeus.json is not JSON", () => {
    const files = currentFiles();
    files.set("paraeus.json", encode("{ inte json"));

    expect(loadIndex(files, [healthSv])).toEqual({
      ok: false,
      message: "Mappen kunde inte läsas: paraeus.json har fel format.",
    });
  });

  it("reports a folder without paraeus.json as missing", () => {
    const files = currentFiles();
    files.delete("paraeus.json");

    expect(loadIndex(files, [healthSv])).toEqual({
      ok: false,
      message: "Mappen saknar paraeus.json och kan inte öppnas.",
    });
  });

  it("places notes without a date last", () => {
    const base = documents[0];
    if (base === undefined) throw new Error("The fixtures should give a note");
    const undated: SourceDocument = {
      ...base,
      id: "0000000000000000",
      title: "Utan datum",
      date: null,
    };
    const files = buildFiles([...documents, undated], [healthSv], sources);

    const index = openIndex(files);

    expect(index.documents.at(-1)?.id).toBe(undated.id);
    expect(index.latest?.date).toBe("2025-04-01");
    expect(documentWithId(index, undated.id).date).toBeNull();
  });
});
