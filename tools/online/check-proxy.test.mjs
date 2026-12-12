import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, describe, it } from "node:test";
import { checkProxy, DOOR_PATHS, PROXIED_PAGES } from "./check-proxy.mjs";

describe("the proxy check", () => {
  let server;
  let base;
  let missingStatus = 404;

  // A holding page that asks for one file that exists, one that may be
  // missing, and one on another host that the check must not follow.
  const HOLDING = '<!doctype html><link rel="stylesheet" href="/a.css"><img src="/missing.png"><a href="//cdn.example/x">x</a>';

  before(async () => {
    server = createServer((request, response) => {
      const { pathname } = new URL(request.url ?? "/", "http://127.0.0.1");
      if (pathname === "/vantelista") {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(HOLDING);
        return;
      }
      if (pathname === "/missing.png") {
        response.writeHead(missingStatus);
        response.end();
        return;
      }
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("ok");
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it("names every path it checked and the one linked file that is missing", async () => {
    const result = await checkProxy(base);
    assert.deepEqual(result.failures, [{ path: "/missing.png", status: 404 }]);
    assert.equal(result.checked, DOOR_PATHS.length + PROXIED_PAGES.length + 2);
  });

  it("has no failures once the linked file answers", async () => {
    missingStatus = 200;
    const result = await checkProxy(base);
    assert.deepEqual(result.failures, []);
  });
});
