import { describe, expect, it } from "vitest";
import { renderFolder } from "../folder";
import { healthSv } from "../packs/health-sv";
import { buildFolderData, importAll } from "../pipeline";
import { readFolder } from "../readFolder";
import { importPasted } from "./paste";

const first = (documents: ReturnType<typeof importPasted>): ReturnType<typeof importPasted>[number] => {
  const document = documents[0];
  if (document === undefined) throw new Error("Missing document");
  return document;
};

const ONE_NOTE = "Besöksanteckning\n2025-03-12\nKontaktorsak: Ont i knät.";

const TWO_LABELS = [
  "Datum 2025-04-01, anteckningstyp Telefonkontakt, antecknad av Sjuksköterska",
  "Ring tillbaka.",
  "Datum 12 mars 2025, anteckningstyp Besök, antecknad av Eva Lind",
  "Anamnes: Ont.",
].join("\n");

describe("importPasted", () => {
  it("gives nothing for empty or whitespace-only text", () => {
    expect(importPasted("", "inklistrad")).toEqual([]);
    expect(importPasted("   \n ", "inklistrad")).toEqual([]);
  });

  it("reads an unlabelled note as one note, with the date from its first lines", () => {
    const document = first(importPasted(ONE_NOTE, "inklistrad"));

    expect(document.date).toBe("2025-03-12");
    expect(document.title).toBeNull();
    expect(document.author).toBeNull();
    expect(document.text).toBe(ONE_NOTE);
    expect(document.issuer).toBeNull();
    expect(document.origin).toEqual({
      connector: "paste-text",
      file: "inklistrad",
      index: 0,
      externalId: null,
    });
  });

  it("finds a written date that shares a line with other text", () => {
    expect(first(importPasted("12 mars 2025 Vårdcentralen\nAnamnes: Trött.", "inklistrad")).date).toBe(
      "2025-03-12",
    );
  });

  it("leaves the date null rather than guessing", () => {
    expect(first(importPasted("Anamnes: Trött sedan 2 v.", "inklistrad")).date).toBeNull();
  });

  it("splits text with one label per note", () => {
    const documents = importPasted(TWO_LABELS, "inklistrad");
    expect(documents).toHaveLength(2);

    const [telefon, besok] = documents;
    expect(telefon).toMatchObject({
      date: "2025-04-01",
      title: "Telefonkontakt",
      author: "Sjuksköterska",
      text: "Ring tillbaka.",
    });
    expect(telefon?.origin).toEqual({
      connector: "paste-text",
      file: "inklistrad",
      index: 0,
      externalId: null,
    });
    expect(besok).toMatchObject({ date: "2025-03-12", text: "Anamnes: Ont." });
    expect(besok?.origin.index).toBe(1);
  });

  it("keeps two identical pasted notes apart", () => {
    const label = "Datum 2025-04-01, anteckningstyp Besök, antecknad av Eva Lind\nAnamnes: Ont.";
    const documents = importPasted(`${label}\n${label}`, "inklistrad");

    expect(documents).toHaveLength(2);
    expect(documents[0]?.id).not.toBe(documents[1]?.id);
  });

  it("gives a Windows line ending the same id as a Unix one", () => {
    const unix = first(importPasted(ONE_NOTE, "inklistrad"));
    const windows = first(importPasted(ONE_NOTE.replace(/\n/g, "\r\n"), "inklistrad"));
    expect(windows.id).toBe(unix.id);
  });

  it("turns a non-breaking space into an ordinary space", () => {
    const document = first(importPasted("Anamnes:\u00a0Ont i knät.", "inklistrad"));
    expect(document.text).toBe("Anamnes: Ont i knät.");
  });
});

describe("importAll with pasted text", () => {
  it("adds the pasted note", () => {
    const result = importAll(
      [{ connector: "paste-text", json: "Anamnes: Ont.", file: "inklistrad" }],
      [],
    );
    expect(result.added).toBe(1);
    expect(result.unchanged).toBe(0);
    expect(result.documents).toHaveLength(1);
  });
});

describe("a folder with a pasted note", () => {
  it("writes a paraeus.json that readFolder accepts", () => {
    const documents = importPasted(TWO_LABELS, "inklistrad");
    const data = buildFolderData(documents, [healthSv]);
    const files = renderFolder({ documents, ...data, packs: [healthSv] });

    const file = files.find(({ path }) => path === "paraeus.json");
    if (file === undefined) throw new Error("Missing paraeus.json");

    const result = readFolder(JSON.parse(file.content));
    if (!result.ok) throw new Error(result.message);
    expect(result.documents).toEqual(documents);
  });
});
