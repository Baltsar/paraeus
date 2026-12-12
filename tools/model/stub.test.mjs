import assert from "node:assert/strict";
import { connect } from "node:net";
import { after, before, describe, it } from "node:test";
import { createStub } from "./stub.mjs";

// Sends one request as raw bytes, since fetch would tidy a malformed target and
// will not set an Origin of its own choosing.
const rawRequest = (port, target, { method = "GET", origin } = {}) =>
  new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () => {
      const originLine = origin === undefined ? "" : `Origin: ${origin}\r\n`;
      socket.write(`${method} ${target} HTTP/1.1\r\nHost: 127.0.0.1\r\n${originLine}Connection: close\r\n\r\n`);
    });
    let answer = "";
    socket.setEncoding("utf8");
    socket.setTimeout(2000, () => {
      socket.destroy();
      reject(new Error(`No answer to GET ${target === "/health" ? target : "the malformed target"}`));
    });
    socket.on("data", (chunk) => {
      answer += chunk;
    });
    socket.on("end", () => resolve(answer));
    socket.on("error", reject);
  });

describe("the stub model", () => {
  const logged = [];
  const errors = [];
  const consoleError = console.error;
  let server;
  let port;

  before(async () => {
    console.error = (...args) => errors.push(args.join(" "));
    server = createStub({ content: "Hypertoni :: Högt blodtryck\n", log: (line) => logged.push(line) });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;
  });

  after(async () => {
    console.error = consoleError;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it("answers a malformed request target with 400, keeps running and prints nothing of it", async () => {
    // The HTTP parser lets this target through, and new URL() throws on it.
    const answer = await rawRequest(port, "//hypertoni[");
    assert.match(answer, /^HTTP\/1\.1 400 /);
    assert.match(await rawRequest(port, "/health"), /^HTTP\/1\.1 200 /);
    const printed = [...logged, ...errors].join("\n");
    assert.doesNotMatch(printed, /hypertoni/i);
    assert.deepEqual(logged, ["GET (malformed target) 400", "GET /health 200"]);
  });

  // The same one origin as the real server: the app as `pnpm mvp` and the
  // local-model flows serve it.
  it("lets only the app on localhost:4174 read its answers", async () => {
    const allowOrigin = (answer) => /^Access-Control-Allow-Origin: (.*)\r$/im.exec(answer)?.[1] ?? null;
    for (const origin of ["http://localhost:4174"]) {
      const preflight = await rawRequest(port, "/v1/chat/completions", { method: "OPTIONS", origin });
      assert.match(preflight, /^HTTP\/1\.1 204 /);
      assert.equal(allowOrigin(preflight), origin);
      assert.match(preflight, /^Access-Control-Allow-Methods: GET, POST, OPTIONS\r$/im);
      assert.equal(allowOrigin(await rawRequest(port, "/health", { origin })), origin);
    }
    for (const origin of [
      "http://127.0.0.1:4174",
      "http://localhost:4173",
      "http://127.0.0.1:4173",
      "http://localhost:5173",
      "http://localhost:41740",
      "http://example.com",
    ]) {
      const preflight = await rawRequest(port, "/v1/chat/completions", { method: "OPTIONS", origin });
      assert.equal(allowOrigin(preflight), null);
      assert.doesNotMatch(preflight, /Access-Control-Allow-Methods/i);
      assert.equal(allowOrigin(await rawRequest(port, "/health", { origin })), null);
    }
  });
});
