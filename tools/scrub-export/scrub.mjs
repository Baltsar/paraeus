#!/usr/bin/env node
// Step 0: turn a 1177 export into a structure-only copy that is safe to share.
//
// Why: the import code needs to know the real shape of an export (fields,
// note counts, section headings, line breaks, date formats) before the
// folder format is frozen, but nobody building Paraeus should ever see a
// real journal. This keeps the shape and destroys the content:
// - every letter becomes x or X, every digit becomes 0, so lengths, casing
//   patterns, punctuation and date formats survive but no word or number does;
// - field names and array lengths are kept;
// - inside body fields only, a fixed list of generic section headings is kept
//   at the start of a line, because sentence and section splitting depend on
//   them. Titles, authors and facilities are always scrubbed, since they
//   reveal care history.
//
// Works with the JSON from VictorStaflin/1177-journal-exporter and
// hisham-stack/1177-export. No dependencies; runs on Node 18 or later.
//
// Usage: node scrub.mjs --out <structure.scrubbed.json> <export.json> [more.json ...]

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** Generic Swedish note headings. Structural labels only, never personal. */
export const HEADINGS = [
  "Kontaktorsak",
  "Sökorsak",
  "Remissorsak",
  "Frågeställning",
  "Anamnes",
  "Aktuellt",
  "Status",
  "Undersökning",
  "Bedömning",
  "Diagnos",
  "Åtgärd",
  "Behandling",
  "Ordination",
  "Läkemedel",
  "Planering",
  "Svar",
  "Utlåtande",
  "Sammanfattning",
];

/** Fields that hold note text; only these keep headings. */
const BODY_KEYS = new Set(["body", "content_md", "content", "text", "markdown"]);

// Optional Markdown or list prefix, then a heading that is a whole word.
const HEADING_LINE = new RegExp(
  `^(\\s*[#*\\->]*\\s*)(${HEADINGS.join("|")})(?![\\p{L}\\p{N}])(.*)$`,
  "iu",
);

/**
 * @param {string} text
 * @returns {string}
 */
export function scrubChars(text) {
  // One pass, so an X written for an upper-case letter is not lowered again.
  return text.replace(/[\p{L}\p{Nd}]/gu, (ch) => (/\p{Nd}/u.test(ch) ? "0" : /\p{Lu}/u.test(ch) ? "X" : "x"));
}

/**
 * @param {string} text
 * @param {boolean} keepHeadings
 * @returns {string}
 */
export function scrubText(text, keepHeadings) {
  if (!keepHeadings) return scrubChars(text);
  return text
    .split("\n")
    .map((line) => {
      const match = HEADING_LINE.exec(line);
      if (match === null) return scrubChars(line);
      const [, prefix, heading, rest] = match;
      return `${prefix}${heading}${scrubChars(rest)}`;
    })
    .join("\n");
}

/**
 * @param {unknown} value
 * @param {string} key the field name the value sits under ("" at the top)
 * @returns {unknown}
 */
export function scrubValue(value, key) {
  if (typeof value === "string") return scrubText(value, BODY_KEYS.has(key));
  if (typeof value === "number") return 0;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, key));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubValue(v, k)]));
  }
  return value;
}

/**
 * Counts that describe an export without any of its text.
 * @param {unknown[]} inputs parsed export files
 */
export function summarize(inputs) {
  /** @type {Record<string, number>} */
  const fields = {};
  /** @type {Record<string, number>} */
  const headings = {};
  /** @type {number[]} */
  const bodyChars = [];
  /** @type {number[]} */
  const bodyLines = [];
  let notes = 0;

  for (const input of inputs) {
    const items = Array.isArray(input) ? input : [input];
    for (const item of items) {
      notes += 1;
      if (item === null || typeof item !== "object" || Array.isArray(item)) continue;
      for (const [key, value] of Object.entries(item)) {
        fields[key] = (fields[key] ?? 0) + 1;
        if (!BODY_KEYS.has(key) || typeof value !== "string") continue;
        bodyChars.push(value.length);
        bodyLines.push(value.split("\n").length);
        for (const line of value.split("\n")) {
          const match = HEADING_LINE.exec(line);
          if (match === null) continue;
          const name = HEADINGS.find((h) => h.toLowerCase() === match[2].toLowerCase()) ?? match[2];
          headings[name] = (headings[name] ?? 0) + 1;
        }
      }
    }
  }
  return { notes, fields, headings, bodyChars: spread(bodyChars), bodyLines: spread(bodyLines) };
}

/**
 * @param {number[]} values
 * @returns {{ min: number, median: number, max: number } | null}
 */
function spread(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return { min: sorted[0], median: sorted[Math.floor(sorted.length / 2)], max: sorted[sorted.length - 1] };
}

/** @param {string[]} argv */
function main(argv) {
  const outIndex = argv.indexOf("--out");
  const out = outIndex === -1 ? undefined : argv[outIndex + 1];
  const inputs = argv.filter((arg, i) => arg !== "--out" && i !== outIndex + 1);
  if (out === undefined || inputs.length === 0) {
    throw new Error("Usage: node scrub.mjs --out <structure.scrubbed.json> <export.json> [more.json ...]");
  }
  const outPath = resolve(out);
  if (inputs.some((input) => resolve(input) === outPath)) {
    throw new Error("--out must not be one of the input files.");
  }
  if (existsSync(outPath)) {
    throw new Error(`${outPath} already exists. Pick a new name; nothing is overwritten.`);
  }
  if (!outPath.endsWith(".scrubbed.json")) {
    throw new Error("--out must end in .scrubbed.json, so .gitignore keeps it out of any repository.");
  }

  const parsed = inputs.map((input) => /** @type {unknown} */ (JSON.parse(readFileSync(input, "utf8"))));
  const summary = summarize(parsed);
  const result = {
    tool: "paraeus scrub-export",
    version: 1,
    // File names can contain a person's name, so only the extension is kept.
    files: inputs.map((input, i) => ({ file: i + 1, type: extname(input) })),
    summary,
    data: parsed.map((input) => scrubValue(input, "")),
  };
  writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" });
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\nWrote ${outPath}\nOpen it and check it before you share it.\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}
