import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../../forsta-din-journal.html", import.meta.url), "utf8");

// What a reader sees of a piece of markup: no tags, whitespace collapsed.
const visible = (fragment: string): string => fragment.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const texts = (pattern: RegExp): string[] => [...html.matchAll(pattern)].map((match) => visible(match[1] ?? ""));

type Question = { "@type": string; name: string; acceptedAnswer: { "@type": string; text: string } };
type Thing = { "@type"?: string; "@graph"?: Thing[]; mainEntity?: Question[] };

// The FAQPage, whether it stands alone or in a @graph with the page's other things.
const faqPage = (): Thing | undefined => {
  const blocks = texts(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
  const things = blocks.flatMap((block): Thing[] => {
    const parsed: Thing | Thing[] = JSON.parse(block);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.flatMap((thing) => [thing, ...(thing["@graph"] ?? [])]);
  });
  return things.find((thing) => thing["@type"] === "FAQPage");
};

describe("the one-pager", () => {
  it("has one h1, and the charset the CSP is placed after", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('<meta charset="UTF-8" />');
  });

  it("shows all eight questions, every answer open", () => {
    expect(texts(/<dt>([\s\S]*?)<\/dt>/g)).toHaveLength(8);
    expect(texts(/<dd>([\s\S]*?)<\/dd>/g)).toHaveLength(8);
  });

  it("gives search engines word for word the questions and answers a reader sees", () => {
    const questions = texts(/<dt>([\s\S]*?)<\/dt>/g);
    const answers = texts(/<dd>([\s\S]*?)<\/dd>/g);
    const page = faqPage();
    expect(page).toBeDefined();
    const entities = page?.mainEntity ?? [];
    expect(entities.map((entity) => entity.name)).toEqual(questions);
    expect(entities.map((entity) => entity.acceptedAnswer.text.replace(/\s+/g, " ").trim())).toEqual(answers);
    expect(entities.every((entity) => entity["@type"] === "Question" && entity.acceptedAnswer["@type"] === "Answer")).toBe(true);
  });

  it("runs no script of its own", () => {
    const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map((match) => match[1] ?? "");
    expect(scripts.every((attributes) => attributes.includes('type="application/ld+json"'))).toBe(true);
  });
});
