import { describe, expect, it } from "vitest";
import { documentId } from "../model";
import {
  asItem,
  createDocument,
  createOccurrenceCounter,
  emptyToNull,
  readString,
} from "./common";

describe("asItem", () => {
  it("returns the object it was given", () => {
    const item = { title: "Besöksanteckning" };

    expect(asItem(item, "not an object")).toBe(item);
  });

  it("rejects everything that is not a plain object", () => {
    expect(() => asItem(null, "not an object")).toThrow("not an object");
    expect(() => asItem(undefined, "not an object")).toThrow("not an object");
    expect(() => asItem([{ title: "Besöksanteckning" }], "not an object")).toThrow("not an object");
    expect(() => asItem("Besöksanteckning", "not an object")).toThrow("not an object");
    expect(() => asItem(42, "not an object")).toThrow("not an object");
  });
});

describe("readString", () => {
  it("returns a string value, including an empty one", () => {
    expect(readString({ title: "Besök" }, "title", "missing title")).toBe("Besök");
    expect(readString({ title: "" }, "title", "missing title")).toBe("");
  });

  it("rejects a missing key", () => {
    expect(() => readString({}, "title", "missing title")).toThrow("missing title");
  });

  it("rejects a value that is not a string", () => {
    expect(() => readString({ title: 1 }, "title", "missing title")).toThrow("missing title");
    expect(() => readString({ title: null }, "title", "missing title")).toThrow("missing title");
    expect(() => readString({ title: ["Besök"] }, "title", "missing title")).toThrow("missing title");
  });
});

describe("emptyToNull", () => {
  it("turns an empty or blank string into null", () => {
    expect(emptyToNull("")).toBeNull();
    expect(emptyToNull("   ")).toBeNull();
    expect(emptyToNull("\n\t ")).toBeNull();
  });

  it("keeps a non-blank string as it was written", () => {
    expect(emptyToNull("Besök")).toBe("Besök");
    expect(emptyToNull(" Besök ")).toBe(" Besök ");
    expect(emptyToNull("0")).toBe("0");
  });
});

describe("createOccurrenceCounter", () => {
  it("numbers repeated notes from zero", () => {
    const occurrenceOf = createOccurrenceCounter();

    expect(occurrenceOf("2025-04-01", "Telefonkontakt", "")).toBe(0);
    expect(occurrenceOf("2025-04-01", "Telefonkontakt", "")).toBe(1);
    expect(occurrenceOf("2025-04-01", "Telefonkontakt", "")).toBe(2);
  });

  it("starts a different text at zero again", () => {
    const occurrenceOf = createOccurrenceCounter();
    occurrenceOf("2025-04-01", "Telefonkontakt", "");
    occurrenceOf("2025-04-01", "Telefonkontakt", "");

    expect(occurrenceOf("2025-04-01", "Telefonkontakt", "Ring tillbaka.")).toBe(0);
  });

  it("keeps a different date or title apart", () => {
    const occurrenceOf = createOccurrenceCounter();

    expect(occurrenceOf("2025-04-01", "Telefonkontakt", "Ont")).toBe(0);
    expect(occurrenceOf("2025-04-02", "Telefonkontakt", "Ont")).toBe(0);
    expect(occurrenceOf("2025-04-01", "Besök", "Ont")).toBe(0);
    expect(occurrenceOf(null, null, "Ont")).toBe(0);
  });

  it("counts each counter on its own", () => {
    const firstExport = createOccurrenceCounter();
    const secondExport = createOccurrenceCounter();
    firstExport("2025-04-01", "Telefonkontakt", "");

    expect(secondExport("2025-04-01", "Telefonkontakt", "")).toBe(0);
  });
});

describe("createDocument", () => {
  const fields: Parameters<typeof createDocument>[0] = {
    title: "Besöksanteckning",
    author: "Eva Lind, Leg. läkare",
    issuer: "Vårdcentralen",
    date: "2025-03-12",
    text: "Anamnes: Ont i knät.",
    connector: "victor-json",
    file: "victor.json",
    index: 3,
    externalId: "note-1",
    occurrence: 0,
  };

  it("builds a document with every field in place", () => {
    expect(createDocument(fields)).toEqual({
      id: documentId("2025-03-12", "Anamnes: Ont i knät.", "Besöksanteckning"),
      domain: "health",
      sourceKind: "1177-note",
      title: "Besöksanteckning",
      author: "Eva Lind, Leg. läkare",
      issuer: "Vårdcentralen",
      date: "2025-03-12",
      receivedAt: null,
      language: "sv",
      text: "Anamnes: Ont i knät.",
      origin: {
        connector: "victor-json",
        file: "victor.json",
        index: 3,
        externalId: "note-1",
      },
    });
  });

  it("keeps a missing date null and still gives an id", () => {
    const document = createDocument({ ...fields, date: null, title: null });

    expect(document.date).toBeNull();
    expect(document.title).toBeNull();
    expect(document.id).toBe(documentId(null, fields.text));
  });

  it("uses the occurrence to keep otherwise identical notes apart", () => {
    const first = createDocument(fields);
    const second = createDocument({ ...fields, occurrence: 1 });
    const third = createDocument({ ...fields, occurrence: 2 });

    expect(second.id).toBe(documentId(fields.date, fields.text, fields.title, 1));
    expect(new Set([first.id, second.id, third.id]).size).toBe(3);
  });

  it("rejects a date that is not a real calendar date", () => {
    expect(() => createDocument({ ...fields, date: "2025-02-30" })).toThrow(/real calendar date/);
    expect(() => createDocument({ ...fields, date: "12 mars 2025" })).toThrow(/ISO date/);
  });
});
