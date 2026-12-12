import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { HEADER, HEALTH_HEADER, SOURCE_HEADER, countNotes, csvField, headerFor, loadDrafts, main, sheetRows, toCsv } from "./sheet.mjs";

const term = (word, explain, status = "ai_draft", sources = []) => ({
  term: word,
  aliases: [],
  explain,
  status,
  sources,
  checkedBy: status === "clinician_reviewed" ? "sjuksköterska" : null,
});

const SRC = {
  kind: "termbank",
  id: "15517138816526",
  title: "Socialstyrelsens termbank",
  version: "4.3.6",
  url: "https://www.socialstyrelsen.se/",
  checkedAt: null,
};

const emptyLedger = async () => {
  const dir = await mkdtemp(join(tmpdir(), "sheet-"));
  const ledger = join(dir, "ledger.json");
  await writeFile(ledger, "[]\n");
  return { dir, ledger };
};

const dataLines = async (file) =>
  (await readFile(file, "utf8"))
    .split("\r\n")
    .filter((line) => line !== "")
    .slice(1);

describe("sheet.mjs", () => {
  it("writes a BOM, the header and CRLF lines with ';' between columns", () => {
    const csv = toCsv([["1", "pga", "På grund av.", "", "", ""]]);
    assert.ok(csv.startsWith("﻿nr;ord;förklaring;stämmer (ja/ändra/fel);ditt förslag;kommentar\r\n"));
    assert.ok(csv.endsWith("1;pga;På grund av.;;;\r\n"));
    assert.ok(toCsv([], SOURCE_HEADER).startsWith(`﻿${SOURCE_HEADER.join(";")}\r\n`));
  });

  it("quotes a field that holds ';', a quote or a line break", () => {
    assert.equal(csvField("a;b"), '"a;b"');
    assert.equal(csvField('sa "hej"'), '"sa ""hej"""');
    assert.equal(csvField("en\nrad"), '"en\nrad"');
    assert.equal(csvField("Klockan."), "Klockan.");
  });

  it("has one header per pack and kind", () => {
    assert.deepEqual(HEADER, ["nr", "ord", "förklaring", "stämmer (ja/ändra/fel)", "ditt förslag", "kommentar"]);
    assert.deepEqual(HEALTH_HEADER, [
      "nr",
      "ord",
      "förklaring",
      "finns i (av 240 påhittade anteckningar)",
      "stämmer (ja/ändra/fel)",
      "ditt förslag",
      "kommentar",
    ]);
    assert.deepEqual(SOURCE_HEADER, ["nr", "ord", "förklaring", "källa", "källans text", "stämmer (ja/ändra/fel)", "ditt förslag", "kommentar"]);
    assert.equal(headerFor("short-forms-sv", "clinician"), HEADER);
    assert.equal(headerFor("health-sv", "clinician"), HEALTH_HEADER);
    assert.equal(headerFor("care-sv", "source"), SOURCE_HEADER);
  });

  it("lists only unreviewed terms, numbered by their place in the pack", () => {
    const rows = sheetRows([term("pga", "På grund av."), term("Hb", "Blodvärdet.", "clinician_reviewed"), term("kl", "Klockan.")]);
    assert.deepEqual(rows, [
      ["1", "pga", "På grund av.", "", "", ""],
      ["3", "kl", "Klockan.", "", "", ""],
    ]);
  });

  it("counts the notes that hold a word or an alias, once per note and in any case", () => {
    const hb = { ...term("Hb", "Blodvärdet."), aliases: ["hemoglobin"] };
    const counts = countNotes([hb, term("kl", "Klockan.")], ["Hb var lågt.", "HB igen, och Hb.", "Hemoglobinet steg.", "Inget här."]);
    assert.equal(counts.get("Hb"), 3);
    assert.equal(counts.get("kl"), 0);
  });

  it("sheet: health-sv rows are sorted by how many notes hold the word", () => {
    const counts = new Map([
      ["pga", 1],
      ["Hb", 9],
      ["kl", 1],
      ["DT", 4],
    ]);
    const rows = sheetRows([term("pga", "På grund av."), term("Hb", "Blodvärdet."), term("kl", "Klockan."), term("DT", "Datortomografi.")], { counts });
    assert.deepEqual(rows, [
      ["2", "Hb", "Blodvärdet.", "9", "", "", ""],
      ["4", "DT", "Datortomografi.", "4", "", "", ""],
      ["1", "pga", "På grund av.", "1", "", "", ""],
      ["3", "kl", "Klockan.", "1", "", "", ""],
    ]);
  });

  it("lists for a source sheet the drafts that have a source, with every source's name and link, and the text", () => {
    const rows = sheetRows(
      [
        term("remiss", "En begäran om vård.", "ai_draft", [SRC, { ...SRC, kind: "law", title: "Hälso- och sjukvårdslag", version: "2017:30" }]),
        term("vårdplan", "En plan för vården.", "source_checked", [{ ...SRC, checkedAt: "2026-12-01" }]),
        term("epikris", "En sammanfattning av vården."),
        term("frikort", "Ett kort som gör vården avgiftsfri.", "needs_recheck", [SRC]),
      ],
      { kind: "source", sourceTexts: new Map([["remiss", "begäran om en åtgärd"]]) },
    );
    assert.deepEqual(rows, [
      [
        "1",
        "remiss",
        "En begäran om vård.",
        "Socialstyrelsens termbank 4.3.6 (https://www.socialstyrelsen.se/) | Hälso- och sjukvårdslag 2017:30 (https://www.socialstyrelsen.se/)",
        "begäran om en åtgärd",
        "",
        "",
        "",
      ],
      ["4", "frikort", "Ett kort som gör vården avgiftsfri.", "Socialstyrelsens termbank 4.3.6 (https://www.socialstyrelsen.se/)", "", "", "", ""],
    ]);
  });

  it("writes every unreviewed short form of the real pack to the given file", async () => {
    const { dir, ledger } = await emptyLedger();
    const out = join(dir, "kortformer.csv");
    const drafts = await loadDrafts("short-forms-sv");
    const message = await main(["--pack", "short-forms-sv", "--out", out, "--ledger", ledger]);
    const lines = (await readFile(out, "utf8")).split("\r\n").filter((line) => line !== "");
    assert.equal(lines[0], `﻿${HEADER.join(";")}`);
    assert.equal(lines.length - 1, drafts.length);
    assert.match(message, new RegExp(`Wrote ${drafts.length} of ${drafts.length}`));
  });

  it("writes the health-sv sheet with the note counts, highest first", async () => {
    const { dir, ledger } = await emptyLedger();
    const out = join(dir, "ordlista.csv");
    await main(["--pack", "health-sv", "--out", out, "--ledger", ledger]);
    const [header] = (await readFile(out, "utf8")).split("\r\n");
    assert.equal(header, `﻿${HEALTH_HEADER.join(";")}`);
    const counts = (await dataLines(out)).map((line) => Number(line.split(";")[3]));
    assert.equal(counts.length, (await loadDrafts("health-sv")).length);
    assert.ok(counts[0] > 0);
    assert.ok(counts.every((count, index) => index === 0 || count <= counts[index - 1]));
  });

  it("leaves out a short form the ledger called wrong, which waits for a new draft", async () => {
    const { dir, ledger } = await emptyLedger();
    await writeFile(
      ledger,
      `${JSON.stringify([{ term: "kl", status: "wrong", sources: [], checkedBy: "sjuksköterska", suggestion: "Klockslaget." }])}\n`,
    );
    const out = join(dir, "kortformer.csv");
    await main(["--pack", "short-forms-sv", "--out", out, "--ledger", ledger]);
    const words = (await dataLines(out)).map((line) => line.split(";")[1]);
    assert.equal(words.length, (await loadDrafts("short-forms-sv")).length - 1);
    assert.equal(words.includes("kl"), false);
  });

  it("refuses a ledger of another shape, an unknown pack and a source sheet for another pack than care-sv", async () => {
    const { dir, ledger } = await emptyLedger();
    await writeFile(ledger, `${JSON.stringify([{ term: "kl", status: "maybe" }])}\n`);
    await assert.rejects(main(["--pack", "short-forms-sv", "--out", join(dir, "out.csv"), "--ledger", ledger]), /status/);
    await assert.rejects(main(["--pack", "no-such-pack", "--out", join(dir, "out.csv")]), /no-such-pack/);
    await assert.rejects(main(["--pack", "health-sv", "--kind", "source", "--out", join(dir, "out.csv")]), /care-sv/);
  });
});
