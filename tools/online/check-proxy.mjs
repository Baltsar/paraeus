#!/usr/bin/env node
// Checks that the door's deployment answers every page it promises: the door
// itself, the holding pages it proxies, and the same-site files those pages
// ask for. It never prints a body or a header: only the path and the status of
// a failure are printed, so a run is safe to paste anywhere.
//
// Usage: node tools/online/check-proxy.mjs --base <origin>
//   --base  the deployed origin to check, for example https://paraeus.com

import { pathToFileURL } from "node:url";

// The door's own pages and the files its scene starts from.
export const DOOR_PATHS = ["/", "/english", "/forsta-din-journal", "/door/hero-l-1440.webp", "/door/plate.avif", "/door/body.bin"];

// The old holding pages, served by their own project and proxied here.
export const PROXIED_PAGES = ["/vantelista", "/integritet", "/tack", "/en/", "/es/", "/ar/"];

const USAGE = "Usage: node tools/online/check-proxy.mjs --base <origin>";

// A same-site target, as the holding pages write it. Protocol-relative targets
// start with // and are skipped: they are another host's file.
const SAME_SITE = /(?<![\w:-])(?:src|href)="(\/[^"]*)"/g;

// A request that never got an answer carries no status; 0 marks it so the line
// still names the path.
const NO_ANSWER = 0;

const sameSitePaths = (html) =>
  [...html.matchAll(SAME_SITE)]
    .map((match) => match[1] ?? "")
    .filter((path) => path.startsWith("/") && !path.startsWith("//"));

const visit = async (path, base, withBody) => {
  try {
    const response = await fetch(new URL(path, base));
    const body = withBody && response.status === 200 ? await response.text() : "";
    return { status: response.status, body };
  } catch {
    return { status: NO_ANSWER, body: "" };
  }
};

/**
 * Fetches the door's pages and the proxied holding pages, then every same-site
 * path those pages link to. Each answer must be 200.
 */
export async function checkProxy(base) {
  const failures = [];
  const seen = new Set();
  const queue = [...DOOR_PATHS, ...PROXIED_PAGES];
  const pages = new Set(PROXIED_PAGES);
  let checked = 0;

  for (let index = 0; index < queue.length; index += 1) {
    const path = queue[index];
    if (path === undefined || seen.has(path)) continue;
    seen.add(path);
    const { status, body } = await visit(path, base, pages.has(path));
    checked += 1;
    if (status !== 200) {
      failures.push({ path, status });
      continue;
    }
    if (pages.has(path)) queue.push(...sameSitePaths(body));
  }

  return { checked, failures };
}

function parseBase(argv) {
  let base = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--base") {
      const value = argv[i + 1];
      if (value === undefined || value === "") throw new Error(`--base needs an origin.\n${USAGE}`);
      base = value;
      i += 1;
    } else if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}\n${USAGE}`);
    }
  }
  if (base === null) throw new Error(`--base is required.\n${USAGE}`);
  const url = new URL(base);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`--base must be an http or https origin.\n${USAGE}`);
  }
  return base;
}

async function main() {
  let base;
  try {
    base = parseBase(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const { checked, failures } = await checkProxy(base);
  if (failures.length === 0) {
    console.log(`ok ${checked} paths`);
    return;
  }
  for (const failure of failures) console.log(`${failure.path} ${failure.status}`);
  process.exit(1);
}

// Run as a script; a test imports checkProxy and points it at a server of its own.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
