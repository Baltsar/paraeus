import { describe, expect, it } from "vitest";
import { fixtureItem } from "../../test/fixture";
import victorFixture from "../../test/fixtures/victor.json";
import { documentId } from "../model";
import { mergeDocuments } from "./merge";
import { importVictor } from "./victor";

describe("importVictor", () => {
  const documents = importVictor(victorFixture, "victor.json");
  const firstNote = fixtureItem(victorFixture, 0);

  it("reads every note from the fixture", () => {
    expect(documents).toHaveLength(3);
    expect(documents[0]).toMatchObject({
      id: documentId("2025-03-12", firstNote.body, "Besöksanteckning"),
      domain: "health",
      sourceKind: "1177-note",
      title: "Besöksanteckning",
      author: "Eva Lind, Leg. läkare",
      issuer: null,
      date: "2025-03-12",
      receivedAt: null,
      language: "sv",
      text: firstNote.body,
      origin: { connector: "victor-json", file: "victor.json", index: 0, externalId: null },
    });
  });

  it("normalizes written and timed dates", () => {
    expect(documents.map((document) => document.date)).toEqual([
      "2025-03-12",
      "2025-03-12",
      "2025-04-01",
    ]);
  });

  it("keeps an empty body as an empty text", () => {
    expect(documents[2]?.text).toBe("");
    expect(documents[2]?.id).toBe(documentId("2025-04-01", "", "Telefonkontakt"));
  });

  it("ignores unknown keys", () => {
    const [document] = importVictor([{ ...firstNote, addedLater: true }], "victor.json");
    expect(document?.title).toBe("Besöksanteckning");
  });

  it("rejects malformed input with the connector name first", () => {
    expect(() => importVictor({}, "victor.json")).toThrow(/^victor-json:/);
    expect(() => importVictor([{ foo: 1 }], "victor.json")).toThrow(/^victor-json:/);
  });

  it("keeps two identical notes from one export apart", () => {
    const note = { title: "Telefonkontakt", date: "2025-04-01", author: "", body: "" };
    const twins = importVictor([{ ...note, author: "Sjuksköterska A" }, { ...note, author: "Sjuksköterska B" }], "made-up.json");
    expect(twins).toHaveLength(2);
    expect(twins[0]?.id).not.toBe(twins[1]?.id);
    expect(mergeDocuments(twins)).toHaveLength(2);
  });
});
