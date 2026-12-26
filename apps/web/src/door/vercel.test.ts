import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

// The Vercel project that still serves the old holding pages. The door proxies
// them so the addresses Brevo and old mails use keep working.
const HOLDING = "https://paraeus-com.vercel.app";

const config: unknown = JSON.parse(read("../../vercel.json"));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const records = (value: unknown, key: string): Record<string, unknown>[] => {
  if (!isRecord(value) || !Array.isArray(value[key])) throw new Error(`vercel.json has no ${key}.`);
  return value[key].map((item) => {
    if (!isRecord(item)) throw new Error(`an entry in ${key} is not an object.`);
    return item;
  });
};

const rewrites = (value: unknown): { source: string; destination: string }[] =>
  records(value, "rewrites").map((item) => {
    if (typeof item.source !== "string" || typeof item.destination !== "string") {
      throw new Error("a rewrite needs a string source and destination.");
    }
    return { source: item.source, destination: item.destination };
  });

const headerRules = (value: unknown, source: string): { key: string; value: string }[] => {
  const rule = records(value, "headers").find((item) => item.source === source);
  if (rule === undefined) throw new Error(`vercel.json has no headers for ${source}.`);
  if (!Array.isArray(rule.headers)) throw new Error(`the headers for ${source} are not a list.`);
  return rule.headers.map((item) => {
    if (!isRecord(item) || typeof item.key !== "string" || typeof item.value !== "string") {
      throw new Error(`a header for ${source} needs a string key and value.`);
    }
    return { key: item.key, value: item.value };
  });
};

describe("the door's Vercel project", () => {
  it("proxies exactly the holding pages, after the one-pager and the English door", () => {
    expect(rewrites(config)).toEqual([
      { source: "/forsta-din-journal", destination: "/forsta-din-journal.html" },
      { source: "/english", destination: "/english.html" },
      { source: "/vantelista", destination: `${HOLDING}/` },
      { source: "/integritet", destination: `${HOLDING}/integritet` },
      { source: "/tack", destination: `${HOLDING}/tack` },
      // The language pages' own address ends in a slash, which ":path*" does not match.
      { source: "/en/", destination: `${HOLDING}/en/` },
      { source: "/es/", destination: `${HOLDING}/es/` },
      { source: "/ar/", destination: `${HOLDING}/ar/` },
      { source: "/en/:path*", destination: `${HOLDING}/en/:path*` },
      { source: "/es/:path*", destination: `${HOLDING}/es/:path*` },
      { source: "/ar/:path*", destination: `${HOLDING}/ar/:path*` },
      { source: "/styles.css", destination: `${HOLDING}/styles.css` },
      { source: "/form.js", destination: `${HOLDING}/form.js` },
      { source: "/body.webp", destination: `${HOLDING}/body.webp` },
      { source: "/og/:path*", destination: `${HOLDING}/og/:path*` },
      { source: "/_og/:path*", destination: `${HOLDING}/_og/:path*` },
    ]);
  });

  it("keeps the waitlist page out of search", () => {
    expect(headerRules(config, "/vantelista")).toEqual([{ key: "X-Robots-Tag", value: "noindex" }]);
  });
});
