import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOOR_ORIGIN } from "./origin";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const indexHtml = read("../../index.html");
const onepagerHtml = read("../../forsta-din-journal.html");
const robots = read("../../public/robots.txt");
const sitemap = read("../../public/sitemap.xml");
const llms = read("../../public/llms.txt");

const DESCRIPTION = "Paraeus förklarar svåra ord i din journal på vanlig svenska och visar dem på kroppen.";
const LEAD = `${DESCRIPTION} Du klistrar in texten. Den läses i din webbläsare.`;
const GUARD = "Paraeus förklarar orden. Inte din hälsa. Det gör vården.";
const STORY = `${DOOR_ORIGIN}/`;
const ONE_PAGER = `${DOOR_ORIGIN}/forsta-din-journal`;

// Tag checks for the story use only the head block the online build keeps. Tags
// outside it would ship in the app builds that strip the door.
const doorHead = (html: string): string => {
  const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
  const block = head.match(/<!-- door -->([\s\S]*?)<!-- \/door -->/)?.[1];
  if (block === undefined) throw new Error("index.html has no door block in <head>.");
  return block;
};

const pages = [
  { name: "/", html: doorHead(indexHtml), canonical: STORY },
  { name: "/forsta-din-journal", html: onepagerHtml, canonical: ONE_PAGER },
] as const;

const PARAUS_URL = /https:\/\/paraeus[^\s"'<>)]*/g;

const titleOf = (html: string): string => {
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  if (title === undefined) throw new Error("missing title");
  return title;
};

const tags = (html: string, name: string): string[] =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((match) => match[0]);

const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

const canonicals = (html: string): string[] =>
  tags(html, "link")
    .filter((tag) => attr(tag, "rel") === "canonical")
    .map((tag) => attr(tag, "href") ?? "");

const meta = (html: string, key: "name" | "property", value: string): string | undefined => {
  const tag = tags(html, "meta").find((item) => attr(item, key) === value);
  return tag === undefined ? undefined : attr(tag, "content");
};

type LdNode = {
  "@type"?: string | string[];
  "@graph"?: LdNode[];
  isAccessibleForFree?: boolean;
  inLanguage?: string;
  offers?: { "@type"?: string; price?: string; priceCurrency?: string };
  applicationCategory?: string;
  name?: string;
  description?: string;
  url?: string;
  operatingSystem?: string;
};

const ldNodes = (html: string): LdNode[] =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((match) => {
    const parsed: LdNode | LdNode[] = JSON.parse(match[1] ?? "");
    return Array.isArray(parsed) ? parsed : [parsed];
  });

const withGraph = (nodes: readonly LdNode[]): LdNode[] => nodes.flatMap((node) => [node, ...withGraph(node["@graph"] ?? [])]);

const typesIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(typesIn);
  if (typeof value !== "object" || value === null) return [];
  const record = value as Record<string, unknown>;
  const raw = record["@type"];
  const own = typeof raw === "string" ? [raw] : Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  return [...own, ...Object.values(record).flatMap(typesIn)];
};

describe("search and answer engines", () => {
  it("builds every public Paraeus URL from the one origin", () => {
    for (const file of [indexHtml, onepagerHtml, robots, sitemap, llms]) {
      const urls = file.match(PARAUS_URL) ?? [];
      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) expect(url.startsWith(DOOR_ORIGIN), url).toBe(true);
    }
  });

  it("points each page at one canonical, and the sitemap lists them and the three languages", () => {
    expect(canonicals(pages[0].html)).toEqual([STORY]);
    expect(canonicals(pages[1].html)).toEqual([ONE_PAGER]);
    const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1] ?? "");
    expect(locs).toEqual([STORY, ONE_PAGER, `${DOOR_ORIGIN}/en/`, `${DOOR_ORIGIN}/es/`, `${DOOR_ORIGIN}/ar/`]);
    expect(sitemap).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
  });

  it("describes each page for link previews with the shared image", () => {
    for (const page of pages) {
      expect(meta(page.html, "name", "description"), page.name).toBe(DESCRIPTION);
      expect(meta(page.html, "property", "og:title"), page.name).toBe(titleOf(page.html));
      expect(meta(page.html, "property", "og:description"), page.name).toBe(DESCRIPTION);
      expect(meta(page.html, "property", "og:url"), page.name).toBe(page.canonical);
      expect(meta(page.html, "property", "og:image"), page.name).toBe(`${DOOR_ORIGIN}/door/og.png`);
      expect(meta(page.html, "property", "og:image:width"), page.name).toBe("1200");
      expect(meta(page.html, "property", "og:image:height"), page.name).toBe("630");
      expect(meta(page.html, "property", "og:locale"), page.name).toBe("sv_SE");
      expect(meta(page.html, "property", "og:type"), page.name).toBe("website");
      expect(meta(page.html, "name", "twitter:card"), page.name).toBe("summary_large_image");
    }
  });

  it("publishes a free Swedish reference app and no health schema", () => {
    for (const page of pages) {
      const apps = withGraph(ldNodes(page.html)).filter((node) => node["@type"] === "WebApplication");
      expect(apps, page.name).toHaveLength(1);
      const app = apps[0];
      expect(app?.name).toBe("Paraeus");
      expect(app?.description).toBe(DESCRIPTION);
      expect(app?.url).toBe(page.canonical);
      expect(app?.inLanguage).toBe("sv");
      expect(app?.isAccessibleForFree).toBe(true);
      expect(app?.operatingSystem).toBe("Web");
      expect(app?.applicationCategory).toBe("ReferenceApplication");
      expect(app?.offers).toEqual({ "@type": "Offer", price: "0", priceCurrency: "SEK" });
    }
    for (const html of [indexHtml, onepagerHtml]) {
      for (const type of typesIn(ldNodes(html))) {
        expect(type.includes("Medical") || type.includes("Health"), type).toBe(false);
      }
    }
  });

  it("lets every crawler read the site", () => {
    const lines = robots.replace(/\n$/, "").split("\n");
    expect(lines).toEqual(["User-agent: *", "Allow: /", `Sitemap: ${DOOR_ORIGIN}/sitemap.xml`]);
    expect(lines.some((line) => /^Disallow:\s*\S/.test(line))).toBe(false);
  });

  it("tells answer engines what the pages already say", () => {
    expect(llms.startsWith("# Paraeus\n")).toBe(true);
    const summary = llms.split("\n").find((line) => line.startsWith("> "));
    expect(summary).toContain(LEAD);
    expect(summary).toContain(GUARD);
    expect(llms).toContain("## Sidor");
    expect(llms).toContain(`[Berättelsen](${STORY}):`);
    expect(llms).toContain(`[Förstå din journal från 1177](${ONE_PAGER}):`);
    const kod = llms.split("## Kod")[1] ?? "";
    expect(kod).toContain("https://github.com/Baltsar/paraeus");
  });
});
