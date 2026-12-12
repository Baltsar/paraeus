import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { applySheet, decodeSheet, main, parseCsv, readSheet } from "./apply.mjs";
import { HEADER, HEALTH_HEADER, SOURCE_HEADER, loadDrafts, main as writeSheet, pack, sourceCell } from "./sheet.mjs";

const term = (word, explain) => ({ term: word, aliases: [], explain });
const TERMS = [term("pga", "På grund av."), term("Hb", "Blodvärdet."), term("kl", "Klockan.")];
const row = (line, cells) => ({ line, cells });
const reviewed = (word, explain, role = "sjuksköterska") => ({ term: word, status: "clinician_reviewed", sources: [], checkedBy: role, explain });

const SRC = {
  kind: "termbank",
  id: "15517138816526",
  title: "Socialstyrelsens termbank",
  version: "4.3.6",
  url: "https://www.socialstyrelsen.se/",
  checkedAt: null,
};

describe("decodeSheet", () => {
  it("drops the BOM and joins å, ä and ö written as two code points", () => {
    const bytes = new TextEncoder().encode("﻿ändra");
    assert.equal(decodeSheet(bytes), "ändra");
  });

  it("refuses a sheet that is not UTF-8", () => {
    assert.throws(() => decodeSheet(Uint8Array.from([0x6e, 0xe4, 0x72])), /not UTF-8/);
  });
});

describe("parseCsv and readSheet", () => {
  it("reads quoted fields with ';', quotes and line breaks, and CRLF lines", () => {
    assert.deepEqual(parseCsv('a;"b;c";"sa ""hej"""\r\n1;"två\nrader";3\r\n', ";"), [
      ["a", "b;c", 'sa "hej"'],
      ["1", "två\nrader", "3"],
    ]);
  });

  it("checks the header, skips empty rows and keeps each row's line", () => {
    const text = `${HEADER.join(";")}\r\n1;pga;På grund av.;ja;;\r\n;;;;;\r\n3;kl;Klockan.;fel;;\r\n\r\n`;
    assert.deepEqual(readSheet(text), [
      row(2, ["1", "pga", "På grund av.", "ja", "", ""]),
      row(4, ["3", "kl", "Klockan.", "fel", "", ""]),
    ]);
  });

  it("reads a sheet saved with ',' and refuses another header", () => {
    assert.equal(readSheet(`${HEADER.join(",")}\n1,pga,På grund av.,ja,,\n`).length, 1);
    assert.throws(() => readSheet("nr;ord\n1;pga\n"), /header/);
    assert.throws(() => readSheet(`${HEADER.join(";")}\n1;pga;På grund av.;ja;;\n`, HEALTH_HEADER), /header/);
  });

  it("apply: the health-sv header with \"finns i\" is read", () => {
    const text = `${HEALTH_HEADER.join(";")}\r\n2;Hb;Blodvärdet.;9;ja;;\r\n`;
    const rows = readSheet(text, HEALTH_HEADER);
    assert.deepEqual(rows, [row(2, ["2", "Hb", "Blodvärdet.", "9", "ja", "", ""])]);
    const result = applySheet({ rows, role: "sjuksköterska", drafts: TERMS, ledger: [], header: HEALTH_HEADER });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.ledger, [reviewed("Hb", "Blodvärdet.")]);
    assert.deepEqual(result.open, ["pga", "kl"]);
  });
});

describe("applySheet", () => {
  const SHAPE = "it does not start with a capital letter and end with a period";

  it("records ja and ändra with the role, and marks fel wrong with the reviewer's suggestion", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "Ja", "", ""]),
        row(3, ["2", "Hb", "Blodvärdet.", "ändra", "Hemoglobin, blodvärdet.", ""]),
        row(4, ["3", "kl", "Klockan.", "fel", "Klockslaget.", "betyder något annat"]),
      ],
      role: " sjuksköterska ",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.ledger, [
      reviewed("pga", "På grund av."),
      reviewed("Hb", "Hemoglobin, blodvärdet."),
      { term: "kl", status: "wrong", sources: [], checkedBy: "sjuksköterska", suggestion: "Klockslaget." },
    ]);
    assert.deepEqual(result.counts, { ja: 1, ändra: 1, fel: 1 });
    assert.deepEqual(result.wrong, [{ term: "kl", comment: "betyder något annat" }]);
    assert.deepEqual(result.stale, []);
    assert.deepEqual(result.open, []);
    // The pack then lacks the short form the reviewer called wrong.
    assert.deepEqual(
      pack.applyLedger(TERMS, result.ledger).map(({ term: word }) => word),
      ["pga", "Hb"],
    );
  });

  it("writes fel with no suggestion as the verdict alone", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "ja", "", ""]),
        row(3, ["2", "Hb", "Blodvärdet.", "ja", "", ""]),
        row(4, ["3", "kl", "Klockan.", "FEL", "", ""]),
      ],
      role: "läkare",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(result.ledger.at(-1), { term: "kl", status: "wrong", sources: [], checkedBy: "läkare" });
  });

  it("keeps earlier verdicts for words the sheet does not hold, in the pack's order", () => {
    const earlier = reviewed("kl", "Klockan.", "läkare");
    const wrong = { term: "Hb", status: "wrong", sources: [], checkedBy: "läkare", suggestion: "Blodvärdet." };
    const result = applySheet({
      rows: [row(2, ["1", "pga", "På grund av.", "ja", "", ""])],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [earlier, wrong],
    });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.ledger, [reviewed("pga", "På grund av."), wrong, earlier]);
  });

  it("refuses the whole sheet and names every bad row", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "", "", ""]),
        row(3, ["2", "Hb", "Blodvärdet.", "ändra", "Ett normalt blodvärde.", ""]),
        row(4, ["2", "Hb", "Blodvärdet.", "ja", "", ""]),
        row(5, ["3", "kl", "Klockan.", "kanske", "", ""]),
      ],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [],
    });
    assert.equal(result.ledger, undefined);
    assert.deepEqual(result.errors, [
      'Line 2 (pga): no answer in "stämmer (ja/ändra/fel)"',
      'Line 3 (Hb): the new text breaks the rules: it judges ("normal")',
      "Line 4 (Hb): the word is in the sheet twice",
      'Line 5 (kl): "kanske" is not ja, ändra or fel',
    ]);
  });

  it("refuses ändra without a text, ja with a text, a number and no role", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "ändra", "", ""]),
        row(3, ["2", "Hb", "Blodvärdet.", "ja", "Hemoglobin.", ""]),
      ],
      role: "",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(result.errors, [
      "--role must name the reviewer's role on one line",
      'Line 2 (pga): "ändra" with no text in "ditt förslag"',
      'Line 3 (Hb): "ja" with a text of its own; answer "ändra" to use that text',
    ]);
    const number = applySheet({
      rows: [row(2, ["1", "pga", "På grund av.", "ändra", "Tas 2 gånger.", ""])],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(number.errors, ["Line 2 (pga): the new text breaks the rules: it holds a number"]);
  });

  it("apply: a role outside ROLES is refused", () => {
    const result = applySheet({ rows: [row(2, ["1", "pga", "På grund av.", "ja", "", ""])], role: "Anna", drafts: TERMS, ledger: [] });
    assert.equal(result.ledger, undefined);
    assert.deepEqual(result.errors, [`--role must be one of ${pack.ROLES.join(", ")}`]);
  });

  it("refuses an ändra text without a capital first and a period last", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "ändra", "på grund av.", ""]),
        row(3, ["2", "Hb", "Blodvärdet.", "ändra", "Hemoglobin, blodvärdet", ""]),
        row(4, ["3", "kl", "Klockan.", "ja", "", ""]),
      ],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(result.errors, [
      `Line 2 (pga): the new text breaks the rules: ${SHAPE}`,
      `Line 3 (Hb): the new text breaks the rules: ${SHAPE}`,
    ]);
  });

  it("apply: a \"ja\" on a text that changed is stale, not reviewed", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "ja", "", ""]),
        row(3, ["2", "Hb", "Blodvärdet, som det stod förut.", "ja", "", ""]),
        row(4, ["3", "kl", "Klockan, som det stod förut.", "ändra", "Klockslaget.", ""]),
      ],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.stale, ["Hb", "kl"]);
    assert.deepEqual(result.ledger, [reviewed("pga", "På grund av.")]);
    assert.deepEqual(result.open, ["Hb", "kl"]);
    assert.deepEqual(result.counts, { ja: 1, ändra: 0, fel: 0 });
  });

  it("apply: a word no longer in the pack is stale", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "ja", "", ""]),
        row(3, ["4", "malignitet", "Elakartad.", "fel", "", ""]),
        row(4, ["3", "kl", "Klockan.", "ja", "", ""]),
      ],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [{ term: "kl", status: "wrong", sources: [], checkedBy: "läkare" }],
    });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.stale, ["malignitet", "kl"]);
    assert.deepEqual(result.ledger, [reviewed("pga", "På grund av."), { term: "kl", status: "wrong", sources: [], checkedBy: "läkare" }]);
    assert.deepEqual(result.open, ["Hb"]);
  });

  it("apply: missing words are reported as still open", () => {
    const result = applySheet({ rows: [row(2, ["1", "pga", "På grund av.", "ja", "", ""])], role: "sjuksköterska", drafts: TERMS, ledger: [] });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.ledger, [reviewed("pga", "På grund av.")]);
    assert.deepEqual(result.open, ["Hb", "kl"]);
  });

  it("refuses a word that is already reviewed, and an empty sheet", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "ja", "", ""]),
        row(3, ["2", "Hb", "Blodvärdet.", "ja", "", ""]),
      ],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [reviewed("Hb", "Blodvärdet.", "läkare")],
    });
    assert.deepEqual(result.errors, ["Line 3 (Hb): the word is already reviewed; write a new sheet"]);
    const empty = applySheet({ rows: [], role: "sjuksköterska", drafts: TERMS, ledger: [] });
    assert.deepEqual(empty.errors, ["The sheet has no rows"]);
  });

  it("refuses a duplicate row", () => {
    const result = applySheet({
      rows: [
        row(2, ["1", "pga", "På grund av.", "ja", "", ""]),
        row(3, ["1", "pga", "På grund av.", "ja", "", ""]),
        row(4, ["3", "kl", "Klockan.", "ja", "", ""]),
      ],
      role: "sjuksköterska",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(result.errors, ["Line 3 (pga): the word is in the sheet twice"]);
  });

  it("apply: source \"ja\" sets checkedAt on every source of the entry, all of which the sheet showed", () => {
    const law = { ...SRC, kind: "law", id: "2017:30", title: "Hälso- och sjukvårdslag", version: "SFS 2017:30" };
    const drafts = [term("remiss", "En begäran om vård."), term("vårdplan", "En plan för vården."), term("frikort", "Ett kort.")];
    const ledger = [
      { term: "remiss", status: "ai_draft", sources: [SRC, law], checkedBy: null },
      { term: "vårdplan", status: "ai_draft", sources: [SRC], checkedBy: null },
      { term: "frikort", status: "ai_draft", sources: [SRC], checkedBy: null },
    ];
    const result = applySheet({
      rows: [
        row(2, ["1", "remiss", "En begäran om vård.", sourceCell([SRC, law]), "begäran om en åtgärd", "ja", "", ""]),
        row(3, ["2", "vårdplan", "En plan för vården.", sourceCell([SRC]), "", "ändra", "En plan för vården och omsorgen.", ""]),
        row(4, ["3", "frikort", "Ett kort.", sourceCell([SRC]), "", "fel", "", "fel källa"]),
      ],
      role: "grundare",
      drafts,
      ledger,
      kind: "source",
      header: SOURCE_HEADER,
      today: "2026-12-09",
    });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.ledger, [
      {
        term: "remiss",
        status: "source_checked",
        sources: [
          { ...SRC, checkedAt: "2026-12-09" },
          { ...law, checkedAt: "2026-12-09" },
        ],
        checkedBy: "grundare",
        explain: "En begäran om vård.",
      },
      {
        term: "vårdplan",
        status: "source_checked",
        sources: [{ ...SRC, checkedAt: "2026-12-09" }],
        checkedBy: "grundare",
        explain: "En plan för vården och omsorgen.",
      },
      { term: "frikort", status: "wrong", sources: [SRC], checkedBy: "grundare" },
    ]);
    assert.deepEqual(
      pack.applyLedger(drafts, result.ledger).map(({ term: word, status }) => [word, status]),
      [
        ["remiss", "source_checked"],
        ["vårdplan", "source_checked"],
      ],
    );
  });

  it("skips a source row whose sources are not the ones the entry has now", () => {
    const law = { ...SRC, kind: "law", id: "2017:30", title: "Hälso- och sjukvårdslag", version: "SFS 2017:30" };
    const drafts = [term("remiss", "En begäran om vård."), term("frikort", "Ett kort.")];
    const ledger = [
      { term: "remiss", status: "ai_draft", sources: [SRC, law], checkedBy: null },
      { term: "frikort", status: "ai_draft", sources: [SRC], checkedBy: null },
    ];
    const result = applySheet({
      // The sheet was written when remiss had only the termbank source.
      rows: [
        row(2, ["1", "remiss", "En begäran om vård.", sourceCell([SRC]), "", "ja", "", ""]),
        row(3, ["2", "frikort", "Ett kort.", sourceCell([SRC]), "", "ja", "", ""]),
      ],
      role: "grundare",
      drafts,
      ledger,
      kind: "source",
      header: SOURCE_HEADER,
      today: "2026-12-09",
    });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.stale, ["remiss"]);
    assert.deepEqual(result.ledger?.[0], ledger[0]);
    assert.equal(result.ledger?.[1]?.status, "source_checked");
  });

  it("refuses the founder as a clinician reviewer, so only care staff can mark a text reviewed", () => {
    const result = applySheet({
      rows: [row(2, ["1", "pga", "På grund av.", "ja", "", ""])],
      role: "grundare",
      drafts: TERMS,
      ledger: [],
    });
    assert.deepEqual(result.errors, ["--role grundare checks sources only; a clinician sheet needs a care role"]);
    assert.equal(result.ledger, undefined);
  });

  it("refuses a source row for a word with no source to check against", () => {
    const result = applySheet({
      rows: [row(2, ["1", "pga", "På grund av.", "", "", "ja", "", ""])],
      role: "grundare",
      drafts: TERMS,
      ledger: [],
      kind: "source",
      header: SOURCE_HEADER,
      today: "2026-12-09",
    });
    assert.deepEqual(result.errors, ["Line 2 (pga): the word has no source to check against"]);
  });
});

describe("main", () => {
  const setUp = async () => {
    const dir = await mkdtemp(join(tmpdir(), "apply-"));
    const ledger = join(dir, "ledger.json");
    await writeFile(ledger, "[]\n");
    const csv = join(dir, "kortformer.csv");
    await writeSheet(["--pack", "short-forms-sv", "--out", csv, "--ledger", ledger]);
    return { dir, csv, ledger };
  };

  // Fills in the sheet sheet.mjs wrote, the way a reviewer would in Excel.
  const answer = async (csv, verdictOf) => {
    const [header, ...lines] = (await readFile(csv, "utf8")).split("\r\n").filter((line) => line !== "");
    const filled = lines.map((line) => {
      const cells = line.split(";");
      const [verdict, proposal] = verdictOf(cells[1]);
      return [...cells.slice(0, 3), verdict, proposal, ""].join(";");
    });
    await writeFile(csv, `${[header, ...filled].join("\r\n")}\r\n`);
  };

  it("writes the ledger for a sheet answered in full", async () => {
    const { csv, ledger } = await setUp();
    await answer(csv, (word) =>
      word === "Hb" ? ["ändra", "Hemoglobin, det som bär syre i blodet."] : word === "kl" ? ["fel", "Klockslaget."] : ["ja", ""],
    );
    const message = await main(["--pack", "short-forms-sv", "--csv", csv, "--role", "sjuksköterska", "--ledger", ledger]);
    const written = JSON.parse(await readFile(ledger, "utf8"));
    const drafts = await loadDrafts("short-forms-sv");
    assert.equal(written.length, drafts.length);
    assert.deepEqual(written.find((entry) => entry.term === "Hb"), reviewed("Hb", "Hemoglobin, det som bär syre i blodet."));
    assert.deepEqual(written.find((entry) => entry.term === "kl"), {
      term: "kl",
      status: "wrong",
      sources: [],
      checkedBy: "sjuksköterska",
      suggestion: "Klockslaget.",
    });
    assert.deepEqual(
      written.map((entry) => entry.term),
      drafts.map((draft) => draft.term),
    );
    assert.match(message, new RegExp(`${drafts.length - 2} ja, 1 ändra, 1 fel`));
    assert.match(message, /fel: kl/);
  });

  it("writes the rest of a sheet with a row deleted and a text changed, and names both", async () => {
    const { csv, ledger } = await setUp();
    await answer(csv, () => ["ja", ""]);
    const lines = (await readFile(csv, "utf8")).split("\r\n");
    const edited = lines
      .filter((line) => !line.includes(";pga;"))
      .map((line) => (line.split(";")[1] === "Hb" ? line.replace(/;Hb;[^;]*;/, ";Hb;En gammal text.;") : line));
    await writeFile(csv, edited.join("\r\n"));
    const message = await main(["--pack", "short-forms-sv", "--csv", csv, "--role", "sjuksköterska", "--ledger", ledger]);
    const written = JSON.parse(await readFile(ledger, "utf8"));
    const words = written.map((entry) => entry.term);
    assert.equal(words.includes("pga"), false);
    assert.equal(words.includes("Hb"), false);
    assert.equal(written.length, (await loadDrafts("short-forms-sv")).length - 2);
    assert.match(message, /stale: Hb/);
    assert.match(message, /still open: [^\n]*pga/);
    assert.match(message, /still open: [^\n]*Hb/);
  });

  it("writes nothing when one row has no answer", async () => {
    const { csv, ledger } = await setUp();
    await answer(csv, (word) => (word === "pga" ? ["", ""] : ["ja", ""]));
    await assert.rejects(main(["--pack", "short-forms-sv", "--csv", csv, "--role", "sjuksköterska", "--ledger", ledger]), /Nothing was written[\s\S]*pga/);
    assert.equal(await readFile(ledger, "utf8"), "[]\n");
  });

  it("apply: --kind source refuses health-sv", async () => {
    const { dir } = await setUp();
    await assert.rejects(
      main(["--pack", "health-sv", "--kind", "source", "--csv", join(dir, "none.csv"), "--role", "sjuksköterska"]),
      /--kind source[^\n]*care-sv/,
    );
  });
});
