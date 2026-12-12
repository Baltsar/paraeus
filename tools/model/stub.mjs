#!/usr/bin/env node
// A stand-in for llama-server on 127.0.0.1:8099, for flows and for looking at the
// screen without loading a model. Every note gets the same answer: the lines of a
// file, so what the model "says" is known in advance.
//
// What it is sent is a health note, so it never logs a request body or a header,
// only the method, the path and the status.
//
// Usage: node tools/model/stub.mjs [file] [--fail] [--slow <ms>]
//   file         the answer's lines (default: the Gemma n03 fixture)
//   --fail       answer 500 to every completion; /health stays 200, as when the
//                model is loaded but breaks mid-answer
//   --slow <ms>  wait this long before each completion; /health stays quick

import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";

const HOST = "127.0.0.1";
const PORT = 8099;
const DEFAULT_FILE = fileURLToPath(
  new URL("../../packages/core/src/ai/fixtures/gemma-n03.txt", import.meta.url),
);
// The local-model build as `pnpm mvp` and the local-model flows serve it, and
// only as localhost: the same one origin tools/model/start.sh gives llama-server,
// so a flow that passes against the stub also passes against the real server.
// No other page may read the answers.
const ALLOWED_ORIGINS = new Set(["http://localhost:4174"]);
// A long note is a few kilobytes; anything far beyond that is not the app.
const MAX_BODY_BYTES = 1_000_000;
const USAGE = "Usage: node tools/model/stub.mjs [file] [--fail] [--slow <ms>]";

function parseArgs(argv) {
  const options = { file: DEFAULT_FILE, fail: false, slowMs: 0 };
  let fileGiven = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--fail") {
      options.fail = true;
    } else if (arg === "--slow") {
      const value = Number(argv[i + 1]);
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`--slow needs a whole number of milliseconds.\n${USAGE}`);
      }
      options.slowMs = value;
      i += 1;
    } else if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}\n${USAGE}`);
    } else if (fileGiven) {
      throw new Error(`Only one file can be given.\n${USAGE}`);
    } else {
      options.file = arg;
      fileGiven = true;
    }
  }
  return options;
}

function corsHeaders(origin) {
  if (typeof origin !== "string" || !ALLOWED_ORIGINS.has(origin)) {
    return { Vary: "Origin" };
  }
  return { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
}

function sendJson(response, status, headers, body) {
  if (response.destroyed) {
    return;
  }
  response.writeHead(status, { ...headers, "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

// The body is read to its end and checked for shape, never kept or printed.
function readBody(request) {
  return new Promise((resolve, reject) => {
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
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function looksLikeChat(text) {
  try {
    const body = JSON.parse(text);
    return typeof body === "object" && body !== null && Array.isArray(body.messages);
  } catch {
    return false;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function completion(content) {
  return {
    id: "chatcmpl-stub",
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: "stub",
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  };
}

/**
 * The stub's server, not yet listening. `content` is what every completion
 * says; `log` gets one line per request.
 */
export function createStub({ content, fail = false, slowMs = 0, log = console.log }) {
  return createServer(async (request, response) => {
    const cors = corsHeaders(request.headers.origin);
    let path;
    try {
      path = new URL(request.url ?? "/", `http://${HOST}:${PORT}`).pathname;
    } catch {
      // A target the parser let through but that is no URL. It is neither
      // printed nor echoed: it came from outside the app.
      response.on("finish", () => log(`${request.method} (malformed target) ${response.statusCode}`));
      sendJson(response, 400, cors, { error: { code: 400, message: "Malformed request target.", type: "invalid_request_error" } });
      return;
    }
    response.on("finish", () => log(`${request.method} ${path} ${response.statusCode}`));

    if (request.method === "OPTIONS") {
      // The app posts JSON, which makes the browser ask first.
      const allowed = "Access-Control-Allow-Origin" in cors;
      response.writeHead(204, {
        ...cors,
        ...(allowed
          ? {
              "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
              "Access-Control-Allow-Headers": "Content-Type",
              "Access-Control-Max-Age": "600",
            }
          : {}),
      });
      response.end();
      return;
    }

    if (request.method === "GET" && path === "/health") {
      sendJson(response, 200, cors, { status: "ok" });
      return;
    }

    if (request.method === "POST" && path === "/v1/chat/completions") {
      let text;
      try {
        text = await readBody(request);
      } catch {
        sendJson(response, 413, cors, { error: { code: 413, message: "Request too large.", type: "invalid_request_error" } });
        return;
      }
      if (!looksLikeChat(text)) {
        sendJson(response, 400, cors, { error: { code: 400, message: "Expected a JSON body with messages.", type: "invalid_request_error" } });
        return;
      }
      if (slowMs > 0) {
        await wait(slowMs);
      }
      if (fail) {
        sendJson(response, 500, cors, { error: { code: 500, message: "The stub was started with --fail.", type: "server_error" } });
        return;
      }
      sendJson(response, 200, cors, completion(content));
      return;
    }

    sendJson(response, 404, cors, { error: { code: 404, message: "Not found.", type: "not_found_error" } });
  });
}

function main() {
  let options;
  let content;
  try {
    options = parseArgs(process.argv.slice(2));
    content = readFileSync(options.file, "utf8");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const server = createStub({ content, fail: options.fail, slowMs: options.slowMs });

  server.on("error", (error) => {
    if (error && error.code === "EADDRINUSE") {
      console.error(`Port ${PORT} is already in use. Stop that process first (lsof -ti :${PORT}).`);
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
    process.exit(1);
  });

  server.listen(PORT, HOST, () => {
    const lines = content.split(/\r?\n/u).filter((line) => line.includes("::")).length;
    const mode = [options.fail ? "--fail" : "", options.slowMs > 0 ? `--slow ${options.slowMs}` : ""]
      .filter(Boolean)
      .join(" ");
    console.log(
      `Stub model on http://${HOST}:${PORT}, answering with ${lines} lines from ${options.file}${mode ? ` (${mode})` : ""}`,
    );
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(() => process.exit(0));
      // Open keep-alive connections would hold close() back.
      server.closeAllConnections();
    });
  }
}

// Run as a script; a test imports createStub and listens on a port of its own.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
