import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "./check.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

test("the repo makes no untrue claim", async () => {
  assert.equal(await main(["--root", repoRoot]), 0);
});
