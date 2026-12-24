import { describe, expect, it } from "vitest";
import { renderFolder } from "../folder";
import { healthSv } from "../packs/health-sv";
import { buildFolderData, importAll } from "../pipeline";
import { readFolder } from "../readFolder";
import { importPasted, pageLinesIn } from "./paste";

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

  it("reads an unlabelled note as one note, with the date and the kind from its first lines", () => {
    const document = first(importPasted(ONE_NOTE, "inklistrad"));

    expect(document.date).toBe("2025-03-12");
    expect(document.title).toBe("Besöksanteckning");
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

const PAGE_TOP = ["1177", "Start", "Inkorg", "Bokade tider", "Journalen", "Intyg", "Läkemedel", "Anna Exempelsson", "Logga ut", "Meny", "Sök", "Journalen / Anteckningar", "Journalöversikt", "Anteckningar", "Diagnoser", "Provsvar", "Filtrera", "Visa fler"];
const PAGE_FOOT = ["Skriv ut", "Dela", "Tillbaka till toppen", "Kontakta oss", "Om 1177", "Behandling av personuppgifter", "Tillgänglighetsredogörelse"];
const NOTE_LINES = ["2025-05-06 14:32", "Röntgensvar", "Röntgenkliniken, Exempelsjukhuset", "Utlåtande: Rtg höger handled: Distal radiusfraktur.", "Signerad 2025-05-06"];

describe("a whole page pasted", () => {
  it("cuts the menu and the foot of the page and keeps the note", () => {
    const pasted = [...PAGE_TOP, ...NOTE_LINES, ...PAGE_FOOT].join("\n");
    const document = first(importPasted(pasted, "inklistrad"));

    expect(document.text).toBe(NOTE_LINES.join("\n"));
    expect(document.date).toBe("2025-05-06");
    expect(document.title).toBe("Röntgensvar");
    expect(pageLinesIn(pasted)).toBe(PAGE_TOP.length + PAGE_FOOT.length);
  });

  it("keeps a heading that is also a page word", () => {
    const note = "Diagnoser\nM54.5 Lumbago.\nLäkemedel\nParacetamol 500 mg vb.";
    expect(first(importPasted(note, "inklistrad")).text).toBe(note);
    expect(pageLinesIn(note)).toBe(0);
  });

  it("keeps page words inside the note", () => {
    const note = ["Start", "Inkorg", "Logga ut", "Anamnes: Ont.", "Diagnoser", "Provsvar", "Bedömning: Lumbago.", "Skriv ut", "Dela"].join("\n");
    expect(first(importPasted(note, "inklistrad")).text).toBe("Anamnes: Ont.\nDiagnoser\nProvsvar\nBedömning: Lumbago.");
  });

  it("hands a text of nothing but page words back whole", () => {
    const pasted = PAGE_TOP.join("\n");
    expect(first(importPasted(pasted, "inklistrad")).text).toBe(pasted);
    expect(pageLinesIn(pasted)).toBe(0);
  });

  it("leaves a text with the 1177 label to the label", () => {
    const pasted = ["Start", "Inkorg", "Logga ut", "Datum 2025-03-12, anteckningstyp Besöksanteckning, antecknad av Karin Exempelsson.", "Anamnes: Ont."].join("\n");
    expect(pageLinesIn(pasted)).toBe(0);
    expect(first(importPasted(pasted, "inklistrad")).title).toBe("Besöksanteckning");
  });
});

describe("the kind of note without a label", () => {
  it("reads it from a line that holds only the kind and a date", () => {
    expect(first(importPasted("Besöksanteckning 2025-03-12\nVårdcentralen Björkbacken\nAnamnes: Ont.", "inklistrad")).title).toBe("Besöksanteckning");
    expect(first(importPasted("2025-03-12 kl 14.30, Epikris\nAnamnes: Ont.", "inklistrad")).title).toBe("Epikris");
  });

  it("leaves it null when no line holds only a kind of note", () => {
    expect(first(importPasted("2025-03-12 Vårdcentralen\nAnamnes: Väntar på provsvar.", "inklistrad")).title).toBeNull();
    expect(first(importPasted("Provsvar har kommit.\nBedömning: ua.", "inklistrad")).title).toBeNull();
    expect(first(importPasted("Svar\nBedömning: ua.", "inklistrad")).title).toBeNull();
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
