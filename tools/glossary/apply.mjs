// Reads a sheet a reviewer has filled in and records the verdicts in the
// pack's ledger. "ja" keeps the text, "ändra" takes the reviewer's text,
// "fel" takes the word out until it is written anew. A row whose word or
// text no longer matches the pack is skipped and named, and words the sheet
// leaves out stay open. One bad answer, and nothing is written, because half
// a review is worse than none.
//
//   node tools/glossary/apply.mjs --pack <id> --csv <file> --role <roll> [--kind clinician|source] [--ledger <json>]
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { HEADER, headerFor, ledgerPathFor, loadDrafts, pack, readLedger, sheetRows, sourceCell } from "./sheet.mjs";

const ANSWER = "stämmer (ja/ändra/fel)";
const PROPOSAL = "ditt förslag";

/** Excel's plain "CSV" is not UTF-8, and guessing would garble å, ä and ö. */
export const decodeSheet = (bytes) => {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error('The sheet is not UTF-8. Save it as "CSV UTF-8" and try again.');
  }
  return text.replace(/^﻿/, "").normalize("NFC");
};

/** Rows of cells, with quoted fields that may hold the delimiter, quotes or line breaks. */
export const parseCsv = (text, delimiter) => {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
};

// Numbers in some locales saves with "," instead of ";".
const delimiterOf = (text) => {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  return firstLine.includes(";") || !firstLine.includes(",") ? ";" : ",";
};

/** The data rows with their line in the file, after checking the header. */
export const readSheet = (text, header = HEADER) => {
  const [foundHeader = [], ...rows] = parseCsv(text, delimiterOf(text));
  const found = foundHeader.map((cell) => cell.trim().toLowerCase());
  while (found.at(-1) === "") found.pop();
  if (found.join(";") !== header.join(";")) {
    throw new Error(`The sheet's header is not "${header.join(";")}"`);
  }
  return rows
    .map((cells, index) => ({ line: index + 2, cells: cells.map((cell) => cell.trim()) }))
    .filter(({ cells }) => cells.some((cell) => cell !== ""));
};

const cell = (header, cells, name) => {
  const index = header.indexOf(name);
  return index < 0 ? "" : (cells[index] ?? "");
};

const copySources = (sources, checkedAt) =>
  sources.map((source) => (checkedAt === undefined ? { ...source } : { ...source, checkedAt }));

const localToday = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

/**
 * The ledger after the sheet, or every problem in it. A row whose word is
 * gone, or whose "förklaring" is not the current text, is stale: a "ja" on
 * an old sheet must not mark a rewritten text as reviewed. `ledger` is
 * undefined when `errors` is not empty, so nothing is written.
 */
export const applySheet = ({ rows, role, drafts, ledger, kind = "clinician", header = HEADER, today }) => {
  const errors = [];
  const stale = [];
  const wrong = [];
  const counts = { ja: 0, ändra: 0, fel: 0 };
  const reviewer = role?.trim() ?? "";
  if (reviewer === "" || /[\r\n]/.test(reviewer)) errors.push("--role must name the reviewer's role on one line");
  else if (!pack.ROLES.includes(reviewer)) errors.push(`--role must be one of ${pack.ROLES.join(", ")}`);
  // The app says "granskad av vårdpersonal" for clinician_reviewed. The
  // founder may compare a text with its source, but is not care staff.
  else if (kind === "clinician" && reviewer === "grundare") {
    errors.push("--role grundare checks sources only; a clinician sheet needs a care role");
  }
  if (rows.length === 0) errors.push("The sheet has no rows");

  const terms = pack.applyLedger(drafts, ledger);
  const byTerm = new Map(terms.map((term) => [term.term, term]));
  const applied = new Set();
  const seen = new Set();
  const next = new Map(ledger.map((entry) => [entry.term, entry]));

  for (const { line, cells } of rows) {
    const word = cell(header, cells, "ord");
    const text = cell(header, cells, "förklaring");
    const answer = cell(header, cells, ANSWER);
    const proposal = cell(header, cells, PROPOSAL);
    const comment = cell(header, cells, "kommentar");
    const where = `Line ${line} (${word === "" ? "no word" : word})`;
    const term = byTerm.get(word);
    // A word the ledger called wrong is already gone from the current terms.
    if (term === undefined) {
      stale.push(word);
      continue;
    }
    if (seen.has(word)) {
      errors.push(`${where}: the word is in the sheet twice`);
      continue;
    }
    seen.add(word);
    if (kind === "source" && term.sources.length === 0) {
      errors.push(`${where}: the word has no source to check against`);
      continue;
    }
    const reviewed = term.status === "clinician_reviewed" || (kind === "source" && term.status === "source_checked");
    if (reviewed) {
      errors.push(`${where}: the word is already reviewed; write a new sheet`);
      continue;
    }
    if (text !== term.explain) {
      stale.push(word);
      continue;
    }
    // A "ja" dates every source of the entry, so the row must show exactly
    // the sources the entry has now.
    if (kind === "source" && cell(header, cells, "källa") !== sourceCell(term.sources)) {
      stale.push(word);
      continue;
    }

    const verdict = answer.toLowerCase();
    if (verdict === "ja") {
      if (proposal !== "") {
        errors.push(`${where}: "ja" with a text of its own; answer "ändra" to use that text`);
      } else {
        next.set(word, {
          term: word,
          status: kind === "source" ? "source_checked" : "clinician_reviewed",
          sources: copySources(term.sources, kind === "source" ? today : undefined),
          checkedBy: reviewer,
          explain: term.explain,
        });
        counts.ja += 1;
        applied.add(word);
      }
    } else if (verdict === "ändra") {
      const problems = pack.explainProblems(proposal);
      if (proposal === "") {
        errors.push(`${where}: "ändra" with no text in "${PROPOSAL}"`);
      } else if (problems.length > 0) {
        errors.push(`${where}: the new text breaks the rules: ${problems.join(", ")}`);
      } else {
        next.set(word, {
          term: word,
          status: kind === "source" ? "source_checked" : "clinician_reviewed",
          sources: copySources(term.sources, kind === "source" ? today : undefined),
          checkedBy: reviewer,
          explain: proposal,
        });
        counts.ändra += 1;
        applied.add(word);
      }
    } else if (verdict === "fel") {
      next.set(word, {
        term: word,
        status: "wrong",
        sources: copySources(term.sources),
        checkedBy: reviewer,
        ...(proposal === "" ? {} : { suggestion: proposal }),
      });
      wrong.push({ term: word, comment });
      counts.fel += 1;
      applied.add(word);
    } else if (verdict === "") {
      errors.push(`${where}: no answer in "${ANSWER}"`);
    } else {
      errors.push(`${where}: "${answer}" is not ja, ändra or fel`);
    }
  }

  const open = sheetRows(terms, { kind })
    .map((row) => row[1])
    .filter((word) => !applied.has(word));
  if (errors.length > 0) return { errors, ledger: undefined, counts, wrong, stale, open };

  // Draft order keeps the ledger's diffs small. The drafts still name words
  // the ledger called wrong, which the current terms no longer hold.
  const order = new Map(drafts.map((draft, index) => [draft.term, index]));
  const entries = [...next.values()].sort((a, b) => (order.get(a.term) ?? 0) - (order.get(b.term) ?? 0));
  return { errors, ledger: entries, counts, wrong, stale, open };
};

const runVersion = (id) =>
  new Promise((resolve, reject) => {
    const script = fileURLToPath(new URL("../knowledge/version.mjs", import.meta.url));
    execFile(process.execPath, [script, "--pack", id], (error, _stdout, stderr) => {
      if (error !== null) {
        const detail = stderr.trim();
        reject(new Error(detail === "" ? error.message : detail));
        return;
      }
      resolve();
    });
  });

export const main = async (args) => {
  const { values } = parseArgs({
    args,
    options: {
      pack: { type: "string" },
      csv: { type: "string" },
      role: { type: "string" },
      kind: { type: "string" },
      ledger: { type: "string" },
    },
  });
  if (values.pack === undefined) {
    throw new Error("Usage: apply.mjs --pack <id> --csv <file> --role <roll> [--kind clinician|source] [--ledger <json>]");
  }
  const kind = values.kind ?? "clinician";
  if (kind !== "clinician" && kind !== "source") throw new Error("--kind must be clinician or source");
  // Before any read: a source sheet for another pack must not touch its ledger.
  if (kind === "source" && values.pack !== "care-sv") throw new Error("--kind source is only for care-sv");
  if (values.csv === undefined) {
    throw new Error("Usage: apply.mjs --pack <id> --csv <file> --role <roll> [--kind clinician|source] [--ledger <json>]");
  }
  const ledgerPath = values.ledger ?? ledgerPathFor(values.pack);
  const header = headerFor(values.pack, kind);
  const drafts = await loadDrafts(values.pack);
  const rows = readSheet(decodeSheet(await readFile(values.csv)), header);
  const result = applySheet({
    rows,
    role: values.role,
    drafts,
    ledger: await readLedger(ledgerPath),
    kind,
    header,
    today: localToday(),
  });
  if (result.errors.length > 0) {
    throw new Error(`Nothing was written. Fix the sheet:\n${result.errors.map((error) => `  ${error}`).join("\n")}`);
  }
  pack.applyLedger(drafts, result.ledger);
  await writeFile(ledgerPath, `${JSON.stringify(result.ledger, null, 2)}\n`, "utf8");
  // A passed --ledger is a copy. Only the pack's own file moves the version.
  if (values.ledger === undefined) await runVersion(values.pack);
  const { ja, ändra, fel } = result.counts;
  const lines = [`Reviewed by ${values.role.trim()}: ${ja} ja, ${ändra} ändra, ${fel} fel. Wrote ${ledgerPath}`];
  for (const { term, comment } of result.wrong) lines.push(`  fel: ${term}${comment === "" ? "" : ` (${comment})`}`);
  if (result.stale.length > 0) lines.push(`stale: ${result.stale.join(", ")}`);
  if (result.open.length > 0) lines.push(`still open: ${result.open.join(", ")}`);
  return lines.join("\n");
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
