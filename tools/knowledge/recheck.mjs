// Marks checked glossary words whose source has changed since the check.
//
//   node tools/knowledge/recheck.mjs [--today YYYY-MM-DD] [--dry-run]
//                                    [--packs <dir>] [--snapshots <dir>]
//
// A termbank source is compared with the newest snapshot; a law or agency
// page is compared with its age. A changed entry keeps its text and gets
// status "needs_recheck" with the reason.
import { spawnSync } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DEFAULT_PACKS = resolve(ROOT, "packages/core/src/packs");
const DEFAULT_SNAPSHOTS = resolve(ROOT, "tools/knowledge/termbank");
const VERSION = fileURLToPath(new URL("./version.mjs", import.meta.url));

const ledgerModule = await import(pathToFileURL(resolve(ROOT, "packages/core/src/packs/ledger.ts")).href);
const { ledgerEntries } = ledgerModule;
const RECHECK_AFTER_DAYS = ledgerModule.RECHECK_AFTER_DAYS;

const DAY = 86_400_000;

/** A whole day as a number, so two dates can be subtracted without timezones. */
const dayNumber = (date) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) throw new Error(`"${date}" is not a YYYY-MM-DD date`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY;
};

const localDate = (now) => {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

/** Releases compare number by number, so 4.10.0 is newer than 4.4.0. */
const compareReleases = (left, right) => {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
};

const newestSnapshot = (snapshots) =>
  snapshots.reduce((newest, snapshot) => (newest === null || compareReleases(snapshot.release, newest.release) > 0 ? snapshot : newest), null);

/** Why a termbank source no longer matches the newest snapshot, or null. */
const termbankChange = (source, snapshots, newest) => {
  if (newest === null) return null;
  // Checked against the newest release already, or against one no snapshot
  // holds: either way there is nothing to compare with.
  if (source.version === newest.release) return null;
  const old = snapshots.find((snapshot) => snapshot.release === source.version);
  if (old === undefined) return null;
  const before = old.terms.find((term) => term.id === source.id);
  if (before === undefined) return null;
  const after = newest.terms.find((term) => term.id === source.id);
  if (after === undefined) return `termbanken tog bort "${before.term}" i ${newest.release}`;
  if (after.term !== before.term || after.definition !== before.definition) {
    return `termbanken ändrade "${before.term}" i ${newest.release}`;
  }
  return null;
};

const reasonFor = (source, snapshots, newest, today) => {
  if (source.kind === "termbank") return termbankChange(source, snapshots, newest);
  if (dayNumber(today) - dayNumber(source.checkedAt) > RECHECK_AFTER_DAYS) {
    return `${source.title} kontrollerades senast ${source.checkedAt}`;
  }
  return null;
};

export const recheck = (ledger, snapshots, today) => {
  const newest = newestSnapshot(snapshots);
  const changes = [];
  const next = ledger.map((entry) => {
    if (entry.status !== "source_checked" && entry.status !== "clinician_reviewed") return entry;
    const reasons = [];
    for (const source of entry.sources) {
      if (source.checkedAt === null) continue;
      const reason = reasonFor(source, snapshots, newest, today);
      if (reason !== null) reasons.push(reason);
    }
    if (reasons.length === 0) return entry;
    const recheckReason = reasons.join("; ");
    changes.push({ term: entry.term, reason: recheckReason });
    return { ...entry, status: "needs_recheck", recheckReason };
  });
  return { ledger: next, changes };
};

const jsonFiles = async (dir, suffix) => {
  const names = await readdir(dir);
  return names.filter((name) => name.endsWith(suffix)).sort();
};

const readSnapshots = async (dir) => {
  const snapshots = [];
  for (const name of await jsonFiles(dir, ".json")) {
    const snapshot = JSON.parse(await readFile(resolve(dir, name), "utf8"));
    snapshots.push({ release: snapshot.release, terms: snapshot.terms });
  }
  return snapshots;
};

export const main = async (args) => {
  const { values } = parseArgs({
    args,
    options: {
      today: { type: "string" },
      "dry-run": { type: "boolean" },
      packs: { type: "string" },
      snapshots: { type: "string" },
    },
  });
  const today = values.today ?? localDate(new Date());
  const packsDir = values.packs === undefined ? DEFAULT_PACKS : resolve(values.packs);
  const snapshotsDir = values.snapshots === undefined ? DEFAULT_SNAPSHOTS : resolve(values.snapshots);
  const snapshots = await readSnapshots(snapshotsDir);

  const lines = [];
  for (const name of await jsonFiles(packsDir, ".ledger.json")) {
    const id = name.slice(0, -".ledger.json".length);
    const path = resolve(packsDir, name);
    const ledger = ledgerEntries(JSON.parse(await readFile(path, "utf8")));
    const result = recheck(ledger, snapshots, today);
    if (result.changes.length === 0) continue;
    for (const change of result.changes) lines.push(`${id}: ${change.term}: ${change.reason}`);
    if (values["dry-run"]) continue;
    await writeFile(path, `${JSON.stringify(result.ledger, null, 2)}\n`, "utf8");
    if (values.packs === undefined) {
      const run = spawnSync(process.execPath, [VERSION, "--pack", id], { stdio: "inherit" });
      if (run.status !== 0) throw new Error(`version.mjs failed for pack "${id}"`);
    }
  }
  return lines;
};

const isDirect = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirect) {
  try {
    for (const line of await main(process.argv.slice(2))) console.log(line);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
