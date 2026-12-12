// Writes the words a pack still has to review to a sheet that Excel and
// Numbers open as it is: UTF-8 with a BOM, ";" between columns.
//
//   node tools/glossary/sheet.mjs --pack <id> [--kind clinician|source] [--out review/<id>.csv] [--ledger <json>]
//
// --kind source is only for care-sv. A clinician sheet lists every word that
// is not clinician_reviewed. A source sheet lists words that still need a
// source check. The health-sv clinician sheet counts made-up notes.
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const NOTES_DIR = resolve(ROOT, "tools/glossary/notes");
const CARE_WORDS = resolve(ROOT, "tools/knowledge/care-words.json");

// The export name is not a mechanical spelling of the id: short forms export
// `shortFormDrafts`, not `shortFormsSvDrafts`.
const DRAFT_EXPORT = {
  "health-sv": "healthSvDrafts",
  "short-forms-sv": "shortFormDrafts",
  "care-sv": "careSvDrafts",
};

export const HEADER = ["nr", "ord", "förklaring", "stämmer (ja/ändra/fel)", "ditt förslag", "kommentar"];

export const HEALTH_HEADER = [
  "nr",
  "ord",
  "förklaring",
  "finns i (av 240 påhittade anteckningar)",
  "stämmer (ja/ändra/fel)",
  "ditt förslag",
  "kommentar",
];

export const SOURCE_HEADER = [
  "nr",
  "ord",
  "förklaring",
  "källa",
  "källans text",
  "stämmer (ja/ändra/fel)",
  "ditt förslag",
  "kommentar",
];

/** The header constant for this pack and kind. Source wins over the pack. */
export const headerFor = (packId, kind) => {
  if (kind === "source") return SOURCE_HEADER;
  if (packId === "health-sv" && kind === "clinician") return HEALTH_HEADER;
  return HEADER;
};

const ledgerModule = await import(pathToFileURL(resolve(ROOT, "packages/core/src/packs/ledger.ts")).href);

// Node strips the types, so the merge and the rules have one source. The pack
// file itself is not loaded: its value imports have no extension, which plain
// Node cannot resolve.
export const pack = {
  explainProblems: ledgerModule.explainProblems,
  applyLedger: ledgerModule.applyLedger,
  ledgerEntries: ledgerModule.ledgerEntries,
  ROLES: ledgerModule.ROLES,
};

export const ledgerPathFor = (id) => resolve(ROOT, "packages/core/src/packs", `${id}.ledger.json`);

export const readLedger = async (path) => pack.ledgerEntries(JSON.parse(await readFile(path, "utf8")));

/** The drafts export for a pack id. An unknown id or a missing file names the id. */
export const loadDrafts = async (id) => {
  const name = DRAFT_EXPORT[id];
  if (name === undefined) throw new Error(`Unknown pack "${id}"`);
  const path = resolve(ROOT, "packages/core/src/packs", `${id}.drafts.ts`);
  let loaded;
  try {
    loaded = await import(pathToFileURL(path).href);
  } catch (error) {
    const code = error?.code;
    if (code === "ERR_MODULE_NOT_FOUND" || code === "ENOENT") throw new Error(`No drafts file for pack "${id}"`);
    throw error;
  }
  const drafts = loaded[name];
  if (!Array.isArray(drafts)) throw new Error(`Pack "${id}" has no ${name} export`);
  return drafts;
};

export const csvField = (value) => (/[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

export const toCsv = (rows, header = HEADER) =>
  `﻿${[header, ...rows].map((row) => row.map(csvField).join(";")).join("\r\n")}\r\n`;

/**
 * How many texts hold the term or an alias, once per text. The match is a
 * case-insensitive substring, so an alias inside a longer word counts.
 */
export const countNotes = (terms, texts) => {
  const lowered = texts.map((text) => text.toLowerCase());
  const counts = new Map();
  for (const term of terms) {
    const needles = [term.term, ...(term.aliases ?? [])].map((word) => word.toLowerCase()).filter((word) => word !== "");
    let count = 0;
    for (const text of lowered) {
      if (needles.some((needle) => text.includes(needle))) count += 1;
    }
    counts.set(term.term, count);
  }
  return counts;
};

const clinicianRows = (terms, counts) => {
  const rows = terms.flatMap((term, index) => {
    if (term.status === "clinician_reviewed") return [];
    const nr = String(index + 1);
    if (counts === undefined) return [[nr, term.term, term.explain, "", "", ""]];
    return [[nr, term.term, term.explain, String(counts.get(term.term) ?? 0), "", "", ""]];
  });
  if (counts === undefined) return rows;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const difference = Number(b.row[3]) - Number(a.row[3]);
      return difference === 0 ? a.index - b.index : difference;
    })
    .map(({ row }) => row);
};

/**
 * Every source of an entry, as the source sheet shows it. A "ja" dates them
 * all, so the sheet must show them all, and apply.mjs compares this cell to
 * skip a row whose sources changed after the sheet was written.
 */
export const sourceCell = (sources) => sources.map((source) => `${source.title} ${source.version} (${source.url})`).join(" | ");

const sourceRows = (terms, sourceTexts) =>
  terms.flatMap((term, index) => {
    if (term.status !== "ai_draft" && term.status !== "needs_recheck") return [];
    if (term.sources === undefined || term.sources.length === 0) return [];
    return [
      [
        String(index + 1),
        term.term,
        term.explain,
        sourceCell(term.sources),
        sourceTexts?.get(term.term) ?? "",
        "",
        "",
        "",
      ],
    ];
  });

/** `nr` is the term's 1-based place in `terms`, not its place on the sheet. */
export const sheetRows = (terms, { kind = "clinician", counts, sourceTexts } = {}) =>
  kind === "source" ? sourceRows(terms, sourceTexts) : clinicianRows(terms, counts);

// The texts stay in memory for the count only. Nothing here prints a note.
const noteTexts = async () => {
  const names = await readdir(NOTES_DIR);
  const texts = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const notes = JSON.parse(await readFile(resolve(NOTES_DIR, name), "utf8"));
    if (!Array.isArray(notes)) throw new Error(`Notes file ${name} is not a list`);
    for (const note of notes) {
      if (note === null || typeof note !== "object" || typeof note.text !== "string") {
        throw new Error(`Notes file ${name} has an entry without text`);
      }
      texts.push(note.text);
    }
  }
  return texts;
};

/** Word → definition. A missing file is an empty map, so a source sheet can still be written. */
const careSourceTexts = async () => {
  let raw;
  try {
    raw = JSON.parse(await readFile(CARE_WORDS, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return new Map();
    throw error;
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("care-words.json is not an object of words");
  const texts = new Map();
  for (const [word, entry] of Object.entries(raw)) {
    if (entry === null || typeof entry !== "object" || typeof entry.definition !== "string") continue;
    texts.set(word, entry.definition);
  }
  return texts;
};

const requireKind = (kind) => {
  if (kind !== "clinician" && kind !== "source") throw new Error("--kind must be clinician or source");
};

/** Source sheets exist only for care-sv. The message names both, for the refusal test. */
const requireSourcePack = (kind, id) => {
  if (kind === "source" && id !== "care-sv") throw new Error("--kind source is only for care-sv");
};

export const main = async (args) => {
  const { values } = parseArgs({
    args,
    options: {
      pack: { type: "string" },
      kind: { type: "string" },
      out: { type: "string" },
      ledger: { type: "string" },
    },
  });
  if (values.pack === undefined) {
    throw new Error("Usage: sheet.mjs --pack <id> [--kind clinician|source] [--out <file>] [--ledger <json>]");
  }
  const kind = values.kind ?? "clinician";
  requireKind(kind);
  requireSourcePack(kind, values.pack);
  const drafts = await loadDrafts(values.pack);
  const terms = pack.applyLedger(drafts, await readLedger(values.ledger ?? ledgerPathFor(values.pack)));
  const counts = values.pack === "health-sv" && kind === "clinician" ? countNotes(terms, await noteTexts()) : undefined;
  const sourceTexts = kind === "source" ? await careSourceTexts() : undefined;
  const rows = sheetRows(terms, { kind, counts, sourceTexts });
  const out = values.out ?? resolve(ROOT, "review", `${values.pack}.csv`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, toCsv(rows, headerFor(values.pack, kind)), "utf8");
  return `Wrote ${rows.length} of ${terms.length} words to ${out}`;
};

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (message) => console.log(message),
    (error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    },
  );
}
