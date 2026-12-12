#!/usr/bin/env node
// Copies the twelve notes of set M into the reviewer's shelf. Set M is made up
// by models; only each note's id, type and text are kept, never the words and
// findings the evaluation scores against.
//
// Usage: node tools/online/shelf.mjs [--check] --from <notes.json>
//   --check  write nothing; exit 1 when the shelf differs from set M
//   --from   set M's notes.json (required; the test sets live outside this repository)

import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SHELF = fileURLToPath(new URL("../../apps/web/src/review/shelf.json", import.meta.url));
const USAGE = "Usage: node tools/online/shelf.mjs [--check] --from <notes.json>";

function parseArgs(argv) {
  const options = { check: false, from: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") {
      options.check = true;
    } else if (arg === "--from") {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`--from needs a file.\n${USAGE}`);
      options.from = resolve(value);
      i += 1;
    } else if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}\n${USAGE}`);
    }
  }
  return options;
}

const isText = (value) => typeof value === "string" && value.trim() !== "";

// The three fields, in this order, and nothing else of a note.
function shelfFrom(notes) {
  if (!Array.isArray(notes) || notes.length === 0) throw new Error("Set M has no notes.");
  return notes.map((note, at) => {
    if (typeof note !== "object" || note === null || !isText(note.id) || !isText(note.type) || !isText(note.text)) {
      throw new Error(`Note ${at + 1} of set M lacks an id, a type or a text.`);
    }
    return { id: note.id, type: note.type, text: note.text };
  });
}

const serialised = (shelf) => `${JSON.stringify(shelf, null, 2)}\n`;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.from === null) throw new Error(`--from is required.\n${USAGE}`);
  const expected = serialised(shelfFrom(JSON.parse(await readFile(options.from, "utf8"))));

  if (!options.check) {
    await writeFile(SHELF, expected, "utf8");
    console.log(`Wrote ${SHELF}`);
    return;
  }

  const current = await readFile(SHELF, "utf8").catch(() => null);
  if (current === null) {
    console.error(`${SHELF} is missing. Run node tools/online/shelf.mjs to write it.`);
    process.exit(1);
  }
  if (current !== expected) {
    console.error(`${SHELF} differs from set M. Run node tools/online/shelf.mjs to write it again.`);
    process.exit(1);
  }
  console.log("The shelf matches set M.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
