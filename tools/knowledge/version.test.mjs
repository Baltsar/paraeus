import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { bump } from "./version.mjs";

const VERSIONS = fileURLToPath(new URL("../../packages/core/src/packs/versions.json", import.meta.url));
const SCRIPT = fileURLToPath(new URL("./version.mjs", import.meta.url));

test("bump raises the patch number by default", () => {
  assert.equal(bump("0.4.0", "patch"), "0.4.1");
  assert.equal(bump("1.2.9", "patch"), "1.2.10");
});

test("bump raises the minor number and resets the patch", () => {
  assert.equal(bump("0.4.3", "minor"), "0.5.0");
});

test("bump refuses a version that is not three numbers", () => {
  assert.throws(() => bump("0.4", "patch"));
  assert.throws(() => bump("0.4.0", "major"));
});

test("version.mjs changes nothing when no hash changed", () => {
  const before = readFileSync(VERSIONS, "utf8");
  for (const pack of ["health-sv", "short-forms-sv"]) execFileSync(process.execPath, [SCRIPT, "--pack", pack]);
  assert.equal(readFileSync(VERSIONS, "utf8"), before);
});

test("version.mjs refuses a pack it does not know", () => {
  assert.throws(() => execFileSync(process.execPath, [SCRIPT, "--pack", "no-such-pack"], { stdio: "pipe" }));
});
