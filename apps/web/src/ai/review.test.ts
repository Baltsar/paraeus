import { describe, expect, it } from "vitest";
import { createMarkStore, marksToCsv, totals, withMark, withoutMark, type Mark } from "./review";

const mark = (overrides: Partial<Mark> = {}): Mark => ({
  word: "telemetri",
  explain: "Övervakning av hjärtat på avstånd.",
  source: "ai",
  shortForm: false,
  verdict: "right",
  changedTo: null,
  at: "2026-12-02T09:30:00.000Z",
  ...overrides,
});

const BOM = "﻿";
const HEADER = "datum;ord;förklaring;källa;förkortning;svar;ändrad text";

const rowsOf = (csv: string): string[] => csv.slice(BOM.length).split("\r\n");

describe("marksToCsv", () => {
  it("starts with a byte order mark and the header, one line per mark", () => {
    const csv = marksToCsv([mark(), mark({ word: "AT", explain: "Allmäntillstånd.", source: "glossary", shortForm: true, verdict: "wrong" })]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(rowsOf(csv)).toEqual([
      HEADER,
      "2026-12-02T09:30:00.000Z;telemetri;Övervakning av hjärtat på avstånd.;AI;nej;rätt;",
      "2026-12-02T09:30:00.000Z;AT;Allmäntillstånd.;ordlista;ja;fel;",
    ]);
    expect(marksToCsv([])).toBe(`${BOM}${HEADER}`);
  });

  it("writes each source and verdict in Swedish, with the changed text last", () => {
    const csv = marksToCsv([mark({ source: "reviewed", verdict: "changed", changedTo: "Hjärtat övervakas på avstånd." })]);
    expect(rowsOf(csv)[1]).toBe("2026-12-02T09:30:00.000Z;telemetri;Övervakning av hjärtat på avstånd.;granskad ordlista;nej;ändrad;Hjärtat övervakas på avstånd.");
  });

  it("quotes a field that holds a semicolon, a quotation mark or a line break", () => {
    const csv = marksToCsv([mark({ explain: 'Ett "ord"; två', verdict: "changed", changedTo: "rad ett\nrad två" })]);
    expect(csv).toContain(';"Ett ""ord""; två";');
    expect(csv).toContain(';"rad ett\nrad två"');
    expect(marksToCsv([mark({ changedTo: "a\r\nb", verdict: "changed" })])).toContain(';"a\r\nb"');
  });

  it("keeps å, ä and ö through UTF-8", () => {
    const csv = marksToCsv([mark({ word: "kärlkramp", explain: "Smärta i bröstet när hjärtat får för lite syre, ofta vid ansträngning." })]);
    const bytes = new TextEncoder().encode(csv);
    // The byte order mark is what tells Excel the sheet is UTF-8.
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    expect(decoded).toContain("kärlkramp");
    expect(decoded).toContain("för lite syre");
  });

  it("writes no note text and no name, whatever else a mark carries", () => {
    const leaky = { ...mark(), note: "Anna Andersson, 58 år, söker för bröstsmärta.", name: "Anna Andersson", documentId: "0123456789abcdef" };
    const csv = marksToCsv([leaky]);
    expect(csv).not.toContain("Anna");
    expect(csv).not.toContain("bröstsmärta");
    expect(csv).not.toContain("0123456789abcdef");
    expect(rowsOf(csv)[1]?.split(";")).toHaveLength(7);
  });
});

describe("totals", () => {
  it("counts the verdicts by status and short form, in a fixed order", () => {
    const marks = [
      mark({ verdict: "right" }),
      mark({ word: "lungemboli", verdict: "wrong" }),
      mark({ word: "DD", shortForm: true, verdict: "changed", changedTo: "Differentialdiagnos." }),
      mark({ word: "pga", source: "glossary", status: "ai_draft", shortForm: true, verdict: "right" }),
      mark({ word: "AT", source: "glossary", status: "ai_draft", shortForm: true, verdict: "right" }),
      mark({ word: "remiss", source: "glossary", status: "source_checked", verdict: "right" }),
      mark({ word: "epikris", source: "glossary", status: "needs_recheck", verdict: "wrong" }),
      mark({ word: "kotkropp", source: "reviewed", status: "clinician_reviewed", verdict: "wrong" }),
    ];
    expect(totals(marks)).toEqual([
      { kind: "clinician_reviewed", shortForm: false, right: 0, wrong: 1, changed: 0 },
      { kind: "source_checked", shortForm: false, right: 1, wrong: 0, changed: 0 },
      { kind: "ai_draft", shortForm: true, right: 2, wrong: 0, changed: 0 },
      { kind: "needs_recheck", shortForm: false, right: 0, wrong: 1, changed: 0 },
      { kind: "ai", shortForm: false, right: 1, wrong: 1, changed: 0 },
      { kind: "ai", shortForm: true, right: 0, wrong: 0, changed: 1 },
    ]);
    expect(totals([])).toEqual([]);
  });

  it("counts a mark saved before statuses by its source", () => {
    expect(totals([mark({ source: "glossary", verdict: "right" }), mark({ word: "kotkropp", source: "reviewed", verdict: "right" })])).toEqual([
      { kind: "clinician_reviewed", shortForm: false, right: 1, wrong: 0, changed: 0 },
      { kind: "ai_draft", shortForm: false, right: 1, wrong: 0, changed: 0 },
    ]);
  });

  it("names the AI service in the CSV and keeps each service's verdicts apart", () => {
    const csv = marksToCsv([mark({ service: "OpenAI" })]);
    expect(rowsOf(csv)[1]?.split(";")[3]).toBe("AI, OpenAI");
    expect(totals([mark({ service: "Berget" }), mark({ word: "EKG", service: "Claude", verdict: "wrong" })])).toEqual([
      { kind: "ai", service: "Berget", shortForm: false, right: 1, wrong: 0, changed: 0 },
      { kind: "ai", service: "Claude", shortForm: false, right: 0, wrong: 1, changed: 0 },
    ]);
  });

  it("names a checked glossary word in the CSV", () => {
    const csv = marksToCsv([mark({ word: "remiss", source: "glossary", status: "source_checked" })]);
    expect(rowsOf(csv)[1]?.split(";")[3]).toBe("ordlista, stämd mot källa");
  });
});

describe("withMark and withoutMark", () => {
  it("keeps one mark per word and explanation, and a new verdict replaces the old", () => {
    const first = withMark([], mark({ verdict: "right" }));
    const changed = withMark(first, mark({ verdict: "changed", changedTo: "Ny text.", at: "2026-12-02T10:00:00.000Z" }));
    expect(changed).toEqual([mark({ verdict: "changed", changedTo: "Ny text.", at: "2026-12-02T10:00:00.000Z" })]);
    const other = withMark(changed, mark({ explain: "En annan förklaring av samma ord." }));
    expect(other).toHaveLength(2);
    expect(withoutMark(other, "telemetri", "Övervakning av hjärtat på avstånd.")).toEqual([mark({ explain: "En annan förklaring av samma ord." })]);
  });
});

describe("marksToCsv and spreadsheet formulas", () => {
  it("puts an apostrophe before a cell that starts with =, +, - or @", () => {
    for (const lead of ["=", "+", "-", "@"]) {
      const csv = marksToCsv([mark({ word: `${lead}SUM(A1)`, explain: `${lead}1+1`, verdict: "changed", changedTo: `${lead}cmd` })]);
      expect(rowsOf(csv)[1]).toBe(`2026-12-02T09:30:00.000Z;'${lead}SUM(A1);'${lead}1+1;AI;nej;ändrad;'${lead}cmd`);
    }
  });

  it("leaves a sign in the middle of a cell, and a plain cell, as written", () => {
    const csv = marksToCsv([mark({ word: "a=b", explain: "Lågt - men inte noll." })]);
    expect(rowsOf(csv)[1]).toBe("2026-12-02T09:30:00.000Z;a=b;Lågt - men inte noll.;AI;nej;rätt;");
  });

  it("keeps the apostrophe outside the quotes when the cell also needs quoting", () => {
    const csv = marksToCsv([mark({ explain: "=a;b" })]);
    expect(csv).toContain(`;"'=a;b";`);
  });
});

describe("createMarkStore", () => {
  it("holds marks, tells listeners, and clears them all", () => {
    const store = createMarkStore();
    let heard = 0;
    const stop = store.subscribe(() => (heard += 1));
    store.mark(mark());
    store.mark(mark({ explain: "En annan." }));
    expect(store.get()).toHaveLength(2);
    store.unmark("telemetri", "En annan.");
    expect(store.get()).toHaveLength(1);
    store.clear();
    expect(store.get()).toEqual([]);
    expect(heard).toBe(4);
    stop();
    store.mark(mark());
    expect(heard).toBe(4);
  });
});
