#!/usr/bin/env node
// A stand-in for the three Vercel functions of the invite-only online build,
// plus a small static server for the build its tests load. It never reaches a
// model and never logs a body or a header: the bodies are health notes, even
// when made up, so only the method, the path and the status are printed.
//
// Usage: node tools/online/stub-server.mjs --dir <folder> --port <port>
//   --dir   the built app to serve, relative to the current directory
//   --port  the port to listen on, on 127.0.0.1 only

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const HOST = "127.0.0.1";
// The token the app sends in the X-Paraeus-Invite header, known to the tests.
const STUB_INVITE = "stub-invite-0123456789abcdef0123456789abcdef";
const INVITE_HEADER = "x-paraeus-invite";
// More text than this is not a note the review build sends.
const MAX_TEXT = 8000;
// A note is a few kilobytes; anything far beyond that is not the app.
const MAX_BODY_BYTES = 1_000_000;
// The first line arrives at once; the second one is what an online model takes
// its time over, and slow mode holds it back long enough to leave the screen.
const NORMAL_PAUSE_MS = 50;
const SLOW_PAUSE_MS = 3000;
const FIRST_LINE = "Ländrygg :: Den nedre delen av ryggen.\n";
const SECOND_LINE = "Kotkropp :: Den bärande delen av en ryggkota.\n";
const USAGE = "Usage: node tools/online/stub-server.mjs --dir <folder> --port <port>";

const CONTENT_TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript"],
  [".css", "text/css"],
  [".json", "application/json"],
  [".webmanifest", "application/manifest+json"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".woff2", "font/woff2"],
  [".glb", "model/gltf-binary"],
  [".txt", "text/plain; charset=utf-8"],
  [".xml", "application/xml"],
  [".webp", "image/webp"],
  [".jpg", "image/jpeg"],
]);

const contentTypeFor = (file) => CONTENT_TYPES.get(extname(file).toLowerCase()) ?? "application/octet-stream";

const EXPLAIN_MODES = new Set(["ok", "slow", "paused"]);
const REVIEW_MODES = new Set(["ok", "fail"]);

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

function parseArgs(argv) {
  const options = { dir: null, port: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dir") {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`--dir needs a folder.\n${USAGE}`);
      options.dir = value;
      i += 1;
    } else if (arg === "--port") {
      const value = Number(argv[i + 1]);
      if (!Number.isInteger(value) || value < 1 || value > 65535) {
        throw new Error(`--port needs a whole number between 1 and 65535.\n${USAGE}`);
      }
      options.port = value;
      i += 1;
    } else if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}\n${USAGE}`);
    }
  }
  if (options.dir === null) throw new Error(`--dir is required.\n${USAGE}`);
  if (options.port === null) throw new Error(`--port is required.\n${USAGE}`);
  return options;
}

function send(response, status, headers, body = "") {
  if (response.destroyed || response.writableEnded) return;
  response.writeHead(status, headers);
  response.end(body);
}

const sendStatus = (response, status) => send(response, status, {});

const sendText = (response, status, body, headers = {}) =>
  send(response, status, { "Content-Type": "text/plain; charset=utf-8", ...headers }, body);

const sendJson = (response, status, body) =>
  send(response, status, { "Content-Type": "application/json; charset=utf-8" }, JSON.stringify(body));

// The body is read to its end and parsed, never kept or printed.
function readBody(request) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("too large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolveBody(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

// JSON.parse never returns undefined, so that is the one safe "not JSON" mark.
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

const hasInvite = (request) => request.headers[INVITE_HEADER] === STUB_INVITE;

function withSlowMode(response, modes) {
  if (modes.explain === "paused") {
    sendText(response, 503, "paused");
    return;
  }
  response.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  if (!response.destroyed) response.write(FIRST_LINE);
  return wait(modes.explain === "slow" ? SLOW_PAUSE_MS : NORMAL_PAUSE_MS).then(() => {
    if (!response.destroyed && !response.writableEnded) response.end(SECOND_LINE);
  });
}

// The file a path names inside the folder, or null when it would name one
// outside it. The decoded target is resolved, so no percent-encoding or dot
// segment can climb over the root.
function fileFor(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const target = resolve(root, `.${decoded}`);
  if (target !== root && !target.startsWith(root + sep)) return null;
  return target;
}

// The same two fields, three answers and length as api/_lib/useful.ts.
const USEFUL_ANSWERS = new Set(["yes", "partly", "no"]);
function isUsefulPayload(body) {
  if (!isObject(body)) return false;
  const keys = Object.keys(body);
  return (
    keys.length === 2 &&
    keys.includes("answer") &&
    keys.includes("version") &&
    USEFUL_ANSWERS.has(body.answer) &&
    typeof body.version === "string" &&
    body.version.length <= 64
  );
}

/**
 * The stub's server, not yet listening. `dir` is the built app to serve; `log`
 * gets one line per request.
 */
export function createStubServer({ dir, log = console.log }) {
  const root = resolve(dir);
  const index = resolve(root, "index.html");
  const reviews = [];
  const usefuls = [];
  const modes = { explain: "ok", review: "ok" };

  const serveStatic = async (response, pathname) => {
    const target = fileFor(root, pathname);
    if (target === null) {
      sendStatus(response, 404);
      return;
    }
    // An address without an extension is a page of its own when <path>.html exists,
    // as Vercel's rewrite makes /forsta-din-journal; anything else falls back to the app.
    const page = target !== root && extname(target) === "" ? `${target}.html` : null;
    const fallback = async () => ({ path: index, bytes: await readFile(index).catch(() => null) });
    const file = await readFile(target).then(
      (bytes) => ({ path: target, bytes }),
      async () =>
        page === null
          ? fallback()
          : readFile(page).then(
              (bytes) => ({ path: page, bytes }),
              () => fallback(),
            ),
    );
    if (file.bytes === null) {
      sendStatus(response, 404);
      return;
    }
    send(response, 200, { "Content-Type": contentTypeFor(file.path) }, file.bytes);
  };

  const handleApi = async (request, response, pathname) => {
    if (pathname === "/api/invite" && request.method === "GET") {
      sendStatus(response, hasInvite(request) ? 204 : 403);
      return;
    }

    // Only in the stub: the real functions have no GET that answers 200, and the
    // service worker caches only 200s, so this is the one answer that would land
    // in its cache if the worker ever stopped leaving /api/ alone.
    if (pathname === "/api/probe" && request.method === "GET") {
      send(response, 200, { "Content-Type": "text/plain; charset=utf-8" }, Buffer.from("probe"));
      return;
    }

    if (pathname === "/api/explain" && request.method === "POST") {
      // Decided before the body is read: a stranger's note is never touched.
      if (!hasInvite(request)) {
        sendStatus(response, 403);
        return;
      }
      let raw;
      try {
        raw = await readBody(request);
      } catch {
        sendText(response, 413, "too long");
        return;
      }
      const body = parseJson(raw);
      if (!isObject(body) || typeof body.text !== "string") {
        sendText(response, 400, "bad request");
        return;
      }
      if (body.text.length > MAX_TEXT) {
        sendText(response, 413, "too long");
        return;
      }
      await withSlowMode(response, modes);
      return;
    }

    if (pathname === "/api/review" && request.method === "POST") {
      if (!hasInvite(request)) {
        sendStatus(response, 403);
        return;
      }
      if (modes.review === "fail") {
        sendStatus(response, 500);
        return;
      }
      let raw;
      try {
        raw = await readBody(request);
      } catch {
        sendText(response, 400, "bad request");
        return;
      }
      const body = parseJson(raw);
      if (body === undefined) {
        sendText(response, 400, "bad request");
        return;
      }
      reviews.push(body);
      sendStatus(response, 204);
      return;
    }

    if (pathname === "/api/useful" && request.method === "POST") {
      // Decided before the body is read, as the real function does.
      if (!hasInvite(request)) {
        sendStatus(response, 403);
        return;
      }
      let raw;
      try {
        raw = await readBody(request);
      } catch {
        sendText(response, 400, "bad request");
        return;
      }
      const body = parseJson(raw);
      if (!isUsefulPayload(body)) {
        sendText(response, 400, "bad request");
        return;
      }
      usefuls.push({ answer: body.answer, version: body.version });
      sendStatus(response, 204);
      return;
    }

    sendStatus(response, 404);
  };

  const handleStub = async (request, response, pathname) => {
    if (pathname === "/__stub/mode" && request.method === "POST") {
      let body;
      try {
        body = parseJson(await readBody(request));
      } catch {
        sendStatus(response, 400);
        return;
      }
      if (!isObject(body)) {
        sendStatus(response, 400);
        return;
      }
      // Both keys are checked before either is written, so a bad value leaves
      // the modes as they were.
      if ("explain" in body && !EXPLAIN_MODES.has(body.explain)) {
        sendStatus(response, 400);
        return;
      }
      if ("review" in body && !REVIEW_MODES.has(body.review)) {
        sendStatus(response, 400);
        return;
      }
      if ("explain" in body) modes.explain = body.explain;
      if ("review" in body) modes.review = body.review;
      sendStatus(response, 204);
      return;
    }

    if (pathname === "/__stub/reviews" && request.method === "GET") {
      sendJson(response, 200, reviews);
      return;
    }

    if (pathname === "/__stub/useful" && request.method === "GET") {
      sendJson(response, 200, usefuls);
      return;
    }

    if (pathname === "/__stub/reset" && request.method === "POST") {
      reviews.length = 0;
      usefuls.length = 0;
      modes.explain = "ok";
      modes.review = "ok";
      sendStatus(response, 204);
      return;
    }

    sendStatus(response, 404);
  };

  return createServer(async (request, response) => {
    let pathname;
    try {
      pathname = new URL(request.url ?? "/", `http://${HOST}`).pathname;
    } catch {
      // A target the parser let through but that is no URL. It is neither
      // printed nor echoed: it came from outside the app.
      response.on("finish", () => log(`${request.method} (malformed target) ${response.statusCode}`));
      sendStatus(response, 404);
      return;
    }
    response.on("finish", () => log(`${request.method} ${pathname} ${response.statusCode}`));

    // An uncaught throw here would kill the process the app is using. It is
    // answered as a server error and nothing of it is printed.
    try {
      if (pathname === "/api" || pathname.startsWith("/api/")) {
        await handleApi(request, response, pathname);
        return;
      }
      if (pathname === "/__stub" || pathname.startsWith("/__stub/")) {
        await handleStub(request, response, pathname);
        return;
      }
      if (request.method !== "GET") {
        sendStatus(response, 404);
        return;
      }
      await serveStatic(response, pathname);
    } catch {
      if (!response.headersSent) sendStatus(response, 500);
      else if (!response.writableEnded) response.end();
    }
  });
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const server = createStubServer({ dir: options.dir });

  server.on("error", (error) => {
    if (error && error.code === "EADDRINUSE") {
      console.error(`Port ${options.port} is already in use. Stop that process first (lsof -ti :${options.port}).`);
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
    process.exit(1);
  });

  server.listen(options.port, HOST, () => {
    console.log(`Online stub on http://${HOST}:${options.port} serving ${resolve(options.dir)}`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(() => process.exit(0));
      // Open keep-alive connections would hold close() back.
      server.closeAllConnections();
    });
  }
}

// Run as a script; a test imports createStubServer and listens on a port of its own.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
