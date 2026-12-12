import { describe, expect, it } from "vitest";
import { fixtureItem } from "../../test/fixture";
import hishamFixture from "../../test/fixtures/hisham.json";
import { documentId } from "../model";
import { importHisham } from "./hisham";
import { markdownToPlain } from "./markdown";

describe("importHisham", () => {
  const documents = importHisham(hishamFixture, "hisham.json");
  const firstNote = fixtureItem(hishamFixture, 0);
  const firstText = markdownToPlain(firstNote.content_md);

  it("reads every note from the fixture", () => {
    expect(documents).toHaveLength(2);
    expect(documents[0]).toMatchObject({
      id: documentId("2025-03-12", firstText, "Besöksanteckning"),
      domain: "health",
      sourceKind: "1177-note",
      title: "Besöksanteckning",
      author: "Eva Lind",
      issuer: "Vårdcentralen Exempel",
      date: "2025-03-12",
      receivedAt: null,
      language: "sv",
      text: firstText,
      origin: {
        connector: "hisham-json",
        file: "hisham.json",
        index: 0,
        externalId: "rec-001",
      },
    });
  });

  it("strips Markdown from the body", () => {
    expect(documents[0]?.text.startsWith("Kontaktorsak: Försämrad gångförmåga.")).toBe(true);
    expect(documents[1]?.text).toBe("Aktuellt\nInga nya läkemedel.");
  });

  it("normalizes written dates", () => {
    expect(documents.map((document) => document.date)).toEqual(["2025-03-12", "2025-03-12"]);
  });

  it("rejects malformed input with the connector name first", () => {
    expect(() => importHisham({}, "hisham.json")).toThrow(/^hisham-json:/);
    expect(() => importHisham([{ foo: 1 }], "hisham.json")).toThrow(/^hisham-json:/);
  });
});
