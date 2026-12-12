import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const START = fileURLToPath(new URL("./start.sh", import.meta.url));
const CHECKING = "Checking the model file (5 GB, a few seconds) …";
const LISTENING = "-nP -iTCP:8099 -sTCP:LISTEN -t";

// The stand-in for lsof writes down how it was asked. It names a listener on
// 8099 only when LISTENER is set; asked any other way, it names a pid, as a
// browser's client socket to the port would make the real lsof do.
const LSOF = `#!/bin/sh
printf '%s\\n' "$*" >> "$LSOF_LOG"
if [ "$*" = "${LISTENING}" ]; then
  if [ -n "$LISTENER" ]; then echo "$LISTENER"; exit 0; fi
  exit 1
fi
echo 999
exit 0
`;

// A copy of start.sh beside a models.json of its own, with a made-up model file
// and stand-ins for llama-server and lsof, so it runs on any machine and never
// touches port 8099.
const setUp = async ({ sha256, relative = false } = {}) => {
  const dir = await mkdtemp(join(tmpdir(), "start-"));
  const model = join(dir, "model.gguf");
  await writeFile(model, "not a model");
  const measured = sha256 ?? createHash("sha256").update("not a model").digest("hex");
  const file = relative ? "model.gguf" : model;
  const models = { "gemma-4-e4b": { file, sha256: measured, args: ["--reasoning", "off"] } };
  await writeFile(join(dir, "models.json"), JSON.stringify(models));
  await copyFile(START, join(dir, "start.sh"));
  const bin = join(dir, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "llama-server"), "#!/bin/sh\necho llama-server started\nexit 0\n");
  await writeFile(join(bin, "lsof"), LSOF);
  await chmod(join(bin, "llama-server"), 0o755);
  await chmod(join(bin, "lsof"), 0o755);
  return { dir, bin, model, lsofLog: join(dir, "lsof.log") };
};

const run = ({ dir, bin, lsofLog }, args, env = {}) =>
  spawnSync("bash", [join(dir, "start.sh"), ...args], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}`, LSOF_LOG: lsofLog, LISTENER: "", ...env },
  });

const lsofCalls = async (lsofLog) => (existsSync(lsofLog) ? (await readFile(lsofLog, "utf8")).split("\n").filter(Boolean) : []);

describe("start.sh --print", () => {
  it("keeps the server to the loopback address and to this app's page", async () => {
    const setup = await setUp();
    const result = run(setup, ["--print"]);
    assert.equal(result.status, 0, result.stderr);
    const [checking, heading, command] = result.stdout.split("\n");
    assert.equal(checking, CHECKING);
    assert.equal(heading, "Running:");
    // The line is printed shell-quoted (a comma may come out as "\,"), so the
    // shell reads it back into words.
    const words = spawnSync("bash", ["-c", `for word in ${command}; do printf '%s\\n' "$word"; done`], {
      encoding: "utf8",
    }).stdout.split("\n");
    assert.deepEqual(words.slice(0, -1), [
      ...["llama-server", "-m", setup.model, "--host", "127.0.0.1", "--port", "8099", "-c", "8192", "-ngl", "99", "--no-webui"],
      ...["--cors-origins", "http://localhost:4174", "--no-slots"],
      ...["--reasoning", "off"],
    ]);
  });

  it("does not look at the port, even while a server listens there", async () => {
    const setup = await setUp();
    const result = run(setup, ["--print"], { LISTENER: "4242" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(await lsofCalls(setup.lsofLog), []);
    assert.doesNotMatch(result.stdout, /llama-server started/);
  });
});

describe("start.sh model folder", () => {
  it("finds a relative model file in the folder PARAEUS_MODELS names", async () => {
    const setup = await setUp({ relative: true });
    const result = run(setup, ["--print"], { PARAEUS_MODELS: setup.dir });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`-m ${setup.model.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} `));
  });

  it("asks for PARAEUS_MODELS when a relative model file has no folder", async () => {
    const setup = await setUp({ relative: true });
    const result = run(setup, ["--print"], { PARAEUS_MODELS: "" });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Set PARAEUS_MODELS to the folder that holds the model files/);
  });
});

describe("start.sh", () => {
  it("says it is checking the model file before it hashes it", async () => {
    const setup = await setUp({ sha256: "0".repeat(64) });
    const result = run(setup, []);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, `${CHECKING}\n`);
    assert.match(result.stderr, /Checksum mismatch/);
  });

  it("starts while a browser only holds a client socket to the port", async () => {
    const setup = await setUp();
    const result = run(setup, []);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /llama-server started/);
    assert.deepEqual(await lsofCalls(setup.lsofLog), [LISTENING]);
  });

  it("refuses to start while a server listens on the port, and names it", async () => {
    const setup = await setUp();
    const result = run(setup, [], { LISTENER: "4242" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Port 8099 is already in use/);
    assert.match(result.stderr, /pid 4242/);
    assert.doesNotMatch(result.stdout, /llama-server started/);
    assert.deepEqual(new Set(await lsofCalls(setup.lsofLog)), new Set([LISTENING]));
  });
});
