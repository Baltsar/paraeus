// Rewrites a pack's recorded hashes, and its version when a hash changed.
//
//   node tools/knowledge/version.mjs --pack <id> [--bump patch|minor]
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const PACKS = fileURLToPath(new URL("../../packages/core/src/packs/", import.meta.url));
const VERSIONS = fileURLToPath(new URL("../../packages/core/src/packs/versions.json", import.meta.url));

/** The next version. `kind` is "patch" or "minor"; anything else throws, as does a version that is not three numbers. */
export const bump = (version, kind) => {
  if (kind !== "patch" && kind !== "minor") throw new Error(`Cannot bump by "${String(kind)}"`);
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (match === null) throw new Error(`Version "${String(version)}" is not three numbers`);
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
};

const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

export const main = (args) => {
  const { values } = parseArgs({ args, options: { pack: { type: "string" }, bump: { type: "string" } } });
  if (values.pack === undefined) throw new Error("Usage: version.mjs --pack <id> [--bump patch|minor]");
  const kind = values.bump ?? "patch";
  if (kind !== "patch" && kind !== "minor") throw new Error(`Cannot bump by "${kind}"`);
  const draftsPath = fileURLToPath(new URL(`./${values.pack}.drafts.ts`, pathToFileURL(PACKS)));
  const ledgerPath = fileURLToPath(new URL(`./${values.pack}.ledger.json`, pathToFileURL(PACKS)));
  if (!existsSync(draftsPath)) throw new Error(`No drafts file for pack "${values.pack}"`);
  const drafts = sha256(draftsPath);
  const ledger = sha256(ledgerPath);
  const versions = existsSync(VERSIONS) ? JSON.parse(readFileSync(VERSIONS, "utf8")) : {};
  const current = versions[values.pack];
  if (current !== undefined && current.drafts === drafts && current.ledger === ledger) return;
  const version = current === undefined ? "0.1.0" : bump(current.version, kind);
  versions[values.pack] = { version, drafts, ledger };
  writeFileSync(VERSIONS, `${JSON.stringify(versions, null, 2)}\n`);
};

const isDirect = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirect) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
