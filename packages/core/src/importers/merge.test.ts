import { describe, expect, it } from "vitest";
import { fixtureItem } from "../../test/fixture";
import hishamFixture from "../../test/fixtures/hisham.json";
import victorFixture from "../../test/fixtures/victor.json";
import { importHisham } from "./hisham";
import { mergeDocuments } from "./merge";
import { importVictor } from "./victor";

describe("mergeDocuments", () => {
  const victorDocuments = importVictor(victorFixture, "victor.json");
  const hishamDocuments = importHisham(hishamFixture, "hisham.json");
  const merged = mergeDocuments(victorDocuments, hishamDocuments);
  const sharedId = fixtureItem(victorDocuments, 0).id;

  it("gives the shared note the same id from both exporters", () => {
    expect(sharedId).toBe(fixtureItem(hishamDocuments, 0).id);
  });

  it("keeps one copy of the shared note", () => {
    expect(merged).toHaveLength(4);
    expect(merged.filter((document) => document.id === sharedId)).toHaveLength(1);
  });

  it("keeps the first copy and fills its empty fields from the duplicate", () => {
    const shared = merged.find((document) => document.id === sharedId);
    expect(shared?.author).toBe("Eva Lind, Leg. läkare");
    expect(shared?.issuer).toBe("Vårdcentralen Exempel");
    expect(shared?.origin.connector).toBe("victor-json");
  });

  it("keeps the first-seen order", () => {
    expect(merged.map((document) => document.id)).toEqual([
      ...victorDocuments.map((document) => document.id),
      fixtureItem(hishamDocuments, 1).id,
    ]);
  });

  it("fills a null title from a later duplicate", () => {
    const incomplete = { ...fixtureItem(victorDocuments, 0), id: "0123456789abcdef", title: null };
    const complete = { ...incomplete, title: "Besöksanteckning" };
    const result = mergeDocuments([incomplete], [complete]);
    expect(result).toHaveLength(1);
    expect(result[0]?.title).toBe("Besöksanteckning");
  });

  it("matches the nth identical note across both exporters", () => {
    const victorTwins = importVictor(
      [
        { title: "Telefonkontakt", date: "2025-04-01", author: "A", body: "" },
        { title: "Telefonkontakt", date: "2025-04-01", author: "B", body: "" },
      ],
      "v.json",
    );
    const hishamTwins = importHisham(
      [
        { date: "2025-04-01", record_type: "Telefonkontakt", author: "A", facility: "Vårdcentralen Exempel", record_id: "1", content_md: "" },
        { date: "2025-04-01", record_type: "Telefonkontakt", author: "B", facility: "Vårdcentralen Exempel", record_id: "2", content_md: "" },
      ],
      "h.json",
    );
    const merged = mergeDocuments(victorTwins, hishamTwins);
    expect(merged).toHaveLength(2);
    expect(merged.every((document) => document.issuer === "Vårdcentralen Exempel")).toBe(true);
  });

  it("dedupes a note whose Markdown copy has markdownify escapes and links", () => {
    const plain = importVictor([{ title: "Besök", date: "2025-05-02", author: "A", body: "Smärta p.g.a. fall_skada, se 1177." }], "v.json");
    const escaped = importHisham(
      [{ date: "2025-05-02", record_type: "Besök", author: "A", facility: "", record_id: "", content_md: "Smärta p.g.a. fall\\_skada, se [1177](https://www.1177.se)." }],
      "h.json",
    );
    expect(escaped[0]?.text).toBe("Smärta p.g.a. fall_skada, se 1177.");
    expect(mergeDocuments(plain, escaped)).toHaveLength(1);
  });
});
