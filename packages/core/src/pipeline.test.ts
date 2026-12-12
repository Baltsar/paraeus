import { describe, expect, it } from "vitest";
import hishamFixture from "../test/fixtures/hisham.json";
import victorFixture from "../test/fixtures/victor.json";
import { annotate } from "./annotate";
import { renderFolder } from "./folder";
import { importHisham } from "./importers/hisham";
import { mergeDocuments } from "./importers/merge";
import { importVictor } from "./importers/victor";
import { splitSentences } from "./lang/sv/sentences";
import { healthSv } from "./packs/health-sv";
import { buildFolderData, detectConnector, importAll, sourcePaths } from "./pipeline";
import { questionsFor } from "./questions";

describe("detectConnector", () => {
  it("recognises both fixtures", () => {
    expect(detectConnector(victorFixture)).toBe("victor-json");
    expect(detectConnector(hishamFixture)).toBe("hisham-json");
  });

  it("returns null for anything it cannot place", () => {
    expect(detectConnector([])).toBeNull();
    expect(detectConnector({})).toBeNull();
    expect(detectConnector([{}])).toBeNull();
    expect(detectConnector([{ body: "", content_md: "" }])).toBeNull();
  });
});

describe("sourcePaths", () => {
  it("keeps the first copy and prefixes later collisions", () => {
    expect(sourcePaths(["a.json", "a.json", "../x/b.json"])).toEqual([
      "källor/a.json",
      "källor/2-a.json",
      "källor/b.json",
    ]);
  });

  it("treats a backslash path as a path too", () => {
    expect(sourcePaths(["..\\x\\c.json"])).toEqual(["källor/c.json"]);
  });
});

describe("importAll", () => {
  const victorInput = { connector: "victor-json" as const, json: victorFixture, file: "victor.json" };

  it("imports the fixture into empty storage", () => {
    const result = importAll([victorInput], []);
    expect(result.added).toBe(3);
    expect(result.unchanged).toBe(0);
    expect(result.documents).toHaveLength(3);
  });

  it("adds only the new notes of a superset export", () => {
    const first = importAll([victorInput], []);
    const followUp = {
      title: "Uppföljning",
      date: "2025-05-06",
      author: "Sjuksköterska",
      body: "Ny anteckning efter besöket.",
    };
    const second = importAll(
      [{ connector: "victor-json", json: [...victorFixture, followUp], file: "victor-2.json" }],
      first.documents,
    );

    expect(second.added).toBe(1);
    expect(second.unchanged).toBe(3);
    expect(second.documents).toHaveLength(4);
  });

  it("keeps two identical empty notes on the same day apart", () => {
    // The exporter writes one entry per phone contact, so an empty contact on
    // the same day can legitimately appear twice and must not collapse.
    const telefon = { title: "Telefonkontakt", date: "2025-04-01", author: "", body: "" };
    const first = importAll(
      [{ connector: "victor-json", json: [telefon, telefon], file: "telefon.json" }],
      [],
    );
    expect(first.added).toBe(2);
    expect(first.documents).toHaveLength(2);
    expect(first.documents[0]?.id).not.toBe(first.documents[1]?.id);

    const followUp = {
      title: "Uppföljning",
      date: "2025-05-06",
      author: "Sjuksköterska",
      body: "Ny anteckning efter besöket.",
    };
    const second = importAll(
      [{ connector: "victor-json", json: [telefon, telefon, followUp], file: "telefon-2.json" }],
      first.documents,
    );
    expect(second.added).toBe(1);
    expect(second.unchanged).toBe(2);
    expect(second.documents.filter(({ title }) => title === "Telefonkontakt")).toHaveLength(2);
  });
});

describe("buildFolderData", () => {
  const documents = mergeDocuments(
    importVictor(victorFixture, "victor.json"),
    importHisham(hishamFixture, "hisham.json"),
  );
  const data = buildFolderData(documents, [healthSv]);

  it("runs the same split, annotate and question pipeline in that order", () => {
    const sentences = documents.flatMap((document) => splitSentences(document));
    const annotations = annotate(sentences, [healthSv]);
    const questions = documents.flatMap((document) => questionsFor(document, sentences, annotations));

    expect(data).toEqual({ sentences, annotations, questions });
    expect(data.sentences.length).toBeGreaterThan(0);
    expect(data.annotations.length).toBeGreaterThan(0);
    expect(data.questions.length).toBeGreaterThan(0);
  });

  it("is exactly what the folder's paraeus.json holds", () => {
    const files = renderFolder({ documents, ...data, packs: [healthSv] });
    const file = files.find(({ path }) => path === "paraeus.json");
    if (file === undefined) throw new Error("Missing paraeus.json");
    const index = JSON.parse(file.content) as {
      documents: unknown[];
      sentences: unknown[];
      annotations: unknown[];
      questions: unknown[];
    };

    expect(index.documents).toEqual(documents);
    expect(index.sentences).toEqual(data.sentences);
    expect(index.annotations).toEqual(data.annotations);
    expect(index.questions).toEqual(data.questions);
  });
});
