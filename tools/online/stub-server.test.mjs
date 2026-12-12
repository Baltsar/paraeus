import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { createStubServer } from "./stub-server.mjs";

// Browsers tidy a target and refuse to send some, so the paths that matter are
// sent as raw bytes, the way an attacker would.
const rawRequest = (port, target) =>
  new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () => {
      socket.write(`GET ${target} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`);
    });
    let answer = "";
    socket.setEncoding("utf8");
    socket.setTimeout(2000, () => {
      socket.destroy();
      reject(new Error(`No answer to a raw GET ${target}`));
    });
    socket.on("data", (chunk) => {
      answer += chunk;
    });
    socket.on("end", () => resolve(answer));
    socket.on("error", reject);
  });

const TOKEN = "stub-invite-0123456789abcdef0123456789abcdef";
const OTHER_TOKEN = "stub-invite-fedcba9876543210fedcba9876543210";
const FIRST_LINE = "Ländrygg :: Den nedre delen av ryggen.\n";
const SECOND_LINE = "Kotkropp :: Den bärande delen av en ryggkota.\n";
const INDEX = "<!doctype html><h1>Stub</h1>";

describe("the online stub", () => {
  const logged = [];
  let root;
  let server;
  let port;

  const url = (path) => `http://127.0.0.1:${port}${path}`;
  const withToken = (method, path, body, token = TOKEN) =>
    fetch(url(path), {
      method,
      headers: { "Content-Type": "application/json", "X-Paraeus-Invite": token },
      body,
    });

  before(async () => {
    root = mkdtempSync(join(tmpdir(), "paraeus-online-stub-"));
    const dir = join(root, "public");
    mkdirSync(dir);
    writeFileSync(join(dir, "index.html"), INDEX);
    writeFileSync(join(dir, "app.js"), "console.log('stub');\n");
    // A file next to the served folder: no traversal may reach it.
    writeFileSync(join(root, "escape.txt"), "OUTSIDE\n");
    server = createStubServer({ dir, log: (line) => logged.push(line) });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    rmSync(root, { recursive: true, force: true });
  });

  it("serves the index, a script with its type, and the index for an unknown path", async () => {
    const index = await fetch(url("/"));
    assert.equal(index.status, 200);
    assert.match(index.headers.get("content-type") ?? "", /^text\/html; charset=utf-8$/);
    assert.equal(await index.text(), INDEX);

    const script = await fetch(url("/app.js"));
    assert.equal(script.status, 200);
    assert.equal(script.headers.get("content-type"), "text/javascript");
    assert.equal(await script.text(), "console.log('stub');\n");

    const unknown = await fetch(url("/nope/deep"));
    assert.equal(unknown.status, 200);
    assert.equal(await unknown.text(), INDEX);
  });

  it("refuses a path that escapes the folder", async () => {
    // The parser normalises a plain ../ segment away; an encoded separator is
    // left for the server to decode, and it must not climb out.
    const raw = await rawRequest(port, "/../../etc/passwd");
    assert.doesNotMatch(raw, /root:/);
    const encoded = await rawRequest(port, "/%2e%2e%2fescape.txt");
    assert.match(encoded, /^HTTP\/1\.1 404 /);
    assert.doesNotMatch(encoded, /OUTSIDE/);
  });

  it("answers /api/invite only for the stub token", async () => {
    assert.equal((await fetch(url("/api/invite"), { headers: { "X-Paraeus-Invite": TOKEN } })).status, 204);
    assert.equal((await fetch(url("/api/invite"))).status, 403);
    assert.equal((await fetch(url("/api/invite"), { headers: { "X-Paraeus-Invite": OTHER_TOKEN } })).status, 403);
  });

  it("answers the probe with 200, so the worker's /api/ skip can be tested", async () => {
    const probe = await fetch(url("/api/probe"));
    assert.equal(probe.status, 200);
    assert.equal(await probe.text(), "probe");
  });

  it("explains a note in two lines, refusing what is not a short JSON body", async () => {
    const noToken = await fetch(url("/api/explain"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Hypertoni" }),
    });
    assert.equal(noToken.status, 403);

    const wrongToken = await withToken("POST", "/api/explain", JSON.stringify({ text: "Hypertoni" }), OTHER_TOKEN);
    assert.equal(wrongToken.status, 403);

    const notJson = await withToken("POST", "/api/explain", "inte json");
    assert.equal(notJson.status, 400);

    const noText = await withToken("POST", "/api/explain", JSON.stringify({ note: "Hypertoni" }));
    assert.equal(noText.status, 400);

    const tooLong = await withToken("POST", "/api/explain", JSON.stringify({ text: "a".repeat(8001) }));
    assert.equal(tooLong.status, 413);

    const answer = await withToken("POST", "/api/explain", JSON.stringify({ text: "Hypertoni och ländrygg." }));
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("content-type"), "text/plain; charset=utf-8");
    assert.equal(answer.headers.get("cache-control"), "no-store");
    const text = await answer.text();
    assert.equal(text, `${FIRST_LINE}${SECOND_LINE}`);
    assert.ok(text.indexOf("Ländrygg") < text.indexOf("Kotkropp"));
  });

  it("answers 503 and the word paused in paused mode", async () => {
    const set = await fetch(url("/__stub/mode"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ explain: "paused" }),
    });
    assert.equal(set.status, 204);

    const paused = await withToken("POST", "/api/explain", JSON.stringify({ text: "Hypertoni" }));
    assert.equal(paused.status, 503);
    assert.equal(await paused.text(), "paused");

    assert.equal((await fetch(url("/__stub/reset"), { method: "POST" })).status, 204);
  });

  it(
    "keeps the two lines apart by three seconds in slow mode",
    { timeout: 15_000 },
    async () => {
      const set = await fetch(url("/__stub/mode"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ explain: "slow" }),
      });
      assert.equal(set.status, 204);

      const response = await withToken("POST", "/api/explain", JSON.stringify({ text: "Hypertoni" }));
      assert.equal(response.status, 200);
      assert.notEqual(response.body, null);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      let firstAt = 0;
      let secondAt = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        if (firstAt === 0 && text.includes("\n")) firstAt = Date.now();
        if (secondAt === 0 && text.split("\n").filter((line) => line !== "").length >= 2) secondAt = Date.now();
      }
      assert.equal(text, `${FIRST_LINE}${SECOND_LINE}`);
      assert.ok(firstAt > 0 && secondAt > 0, "both lines arrived");
      assert.ok(secondAt - firstAt >= 2500, `the second line came ${secondAt - firstAt} ms after the first`);

      assert.equal((await fetch(url("/__stub/reset"), { method: "POST" })).status, 204);
    },
  );

  it("stores a review and hands it back, and stores nothing when it fails", async () => {
    const review = { note: "påhittad", mark: "rätt" };
    assert.equal((await fetch(url("/api/review"), { method: "POST", body: JSON.stringify(review) })).status, 403);
    assert.equal((await withToken("POST", "/api/review", "inte json")).status, 400);

    const kept = await withToken("POST", "/api/review", JSON.stringify(review));
    assert.equal(kept.status, 204);
    const stored = await fetch(url("/__stub/reviews"));
    assert.equal(stored.status, 200);
    assert.deepEqual(await stored.json(), [review]);

    const set = await fetch(url("/__stub/mode"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ review: "fail" }),
    });
    assert.equal(set.status, 204);

    const failed = await withToken("POST", "/api/review", JSON.stringify({ note: "inte sparad" }));
    assert.equal(failed.status, 500);
    assert.deepEqual(await (await fetch(url("/__stub/reviews"))).json(), [review]);

    assert.equal((await fetch(url("/__stub/reset"), { method: "POST" })).status, 204);
    assert.deepEqual(await (await fetch(url("/__stub/reviews"))).json(), []);
  });

  it("stores a useful answer with only its two fields, and refuses a stranger or a bad body", async () => {
    const answer = { answer: "partly", version: "0.3.0" };
    assert.equal((await fetch(url("/api/useful"), { method: "POST", body: JSON.stringify(answer) })).status, 403);
    for (const bad of ["inte json", JSON.stringify({ ...answer, note: "påhittad" }), JSON.stringify({ ...answer, answer: "maybe" }), JSON.stringify({ answer: "yes" })]) {
      assert.equal((await withToken("POST", "/api/useful", bad)).status, 400, bad);
    }
    assert.equal((await withToken("POST", "/api/useful", JSON.stringify(answer))).status, 204);
    assert.deepEqual(await (await fetch(url("/__stub/useful"))).json(), [answer]);

    assert.equal((await fetch(url("/__stub/reset"), { method: "POST" })).status, 204);
    assert.deepEqual(await (await fetch(url("/__stub/useful"))).json(), []);
  });

  it("answers 400 for a bad mode and 404 for an unknown function", async () => {
    const bad = await fetch(url("/__stub/mode"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ explain: "hallucinate" }),
    });
    assert.equal(bad.status, 400);
    assert.equal((await fetch(url("/api/nothing"))).status, 404);
    assert.equal((await fetch(url("/__stub/nothing"))).status, 404);
  });

  it("logs only the method, the path and the status", () => {
    assert.ok(logged.length > 0);
    for (const line of logged) {
      assert.match(line, /^(GET|POST) \S+ \d{3}$/);
      assert.doesNotMatch(line, new RegExp(TOKEN));
      assert.doesNotMatch(line, /Hypertoni|påhittad|inte sparad/);
    }
  });
});
