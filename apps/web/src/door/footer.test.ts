import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { copies } from "../copy";

// The door's footer says where Paraeus is going and how it is built, and stays honest
// about what is not done yet. The code is open, and the footer points to it.
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const foot = html.match(/<footer class="foot">([\s\S]*?)<\/footer>/)?.[1] ?? "";

const textOf = (markup: string): string => markup.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

const ROAD = [
  [
    "Läs in din journal från 1177. Den stannar i din webbläsare.",
    "Svåra ord förklaras ur ordlistan. Inget ord är granskat än.",
    "AI förklarar resten, bara om du säger ja.",
    "Kopiera en anteckning till din egen AI, maskerad.",
    "Använd din egen nyckel till fyra AI-tjänster.",
    "Koden är öppen. Läs den, kör den själv, bygg vidare.",
  ],
  [
    "Namn döljs innan något lämnar din webbläsare.",
    "Vården granskar orden, ett i taget.",
    "Varje förklaring visar sin källa.",
  ],
  [
    "Förklaringar på arabiska och spanska, granskade av frivilliga.",
    "Läsa EU:s gemensamma journalformat när det finns.",
  ],
];

describe("the door's footer", () => {
  it("lists the road ahead in three columns with the agreed words", () => {
    const road = foot.match(/<div class="road">([\s\S]*?)<\/div>\s*<div class="built">/)?.[1] ?? "";
    const cols = [...road.matchAll(/<div class="col">([\s\S]*?)<\/div>/g)].map((match) => match[1] ?? "");
    expect(cols.map((col) => textOf(col.match(/<p class="mono">([\s\S]*?)<\/p>/)?.[1] ?? ""))).toEqual(["Nu, går att prova", "Snart", "Senare"]);
    expect(cols.map((col) => [...col.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((item) => textOf(item[1] ?? "")))).toEqual(ROAD);
  });

  it("stamps the build sketch as work in progress", () => {
    const text = textOf(foot);
    for (const words of [
      "Stort pågående arbete",
      "Så är det byggt",
      "Journalen",
      "Ordlistan",
      "Maskeringen",
      "Din mapp",
      "Allt det här körs hos dig.",
      "Bara med ditt ja",
      "inte via oss",
      "AI-tjänst inom EU",
      "Din journal sparas aldrig hos oss. Vi sparar bara ditt svar på ”Hjälpte det här?”, om du svarar.",
    ]) {
      expect(text, words).toContain(words);
    }
  });

  // The door names no AI company: the own key goes to the service the person picks.
  it("tells people who use AI what they get, and names no AI company", () => {
    const ai = textOf(foot.match(/<div class="ai">([\s\S]*?)<\/div>/)?.[1] ?? "");
    for (const words of [
      "För dig som redan använder AI",
      "Byggd för dig som frågar AI om allt.",
      "Färdig kopia.",
      "Klistra in i ChatGPT, Claude eller vilken AI du vill.",
      "Egen AI-nyckel.",
      "aldrig via oss.",
      "Maskerad, inte anonym.",
      "Namn kan finnas kvar.",
      "Öppen källkod.",
    ]) {
      expect(ai, words).toContain(words);
    }
    expect(foot).not.toContain("Berget");
  });

  // tools/claims/check.mjs fails the repo on a line that still says the code will become open.
  it("links to the code and to what is left to build", () => {
    expect(foot).toContain('<a href="https://github.com/Baltsar/paraeus">Koden finns på GitHub.</a>');
    expect(foot).toContain('<a href="https://github.com/Baltsar/paraeus/blob/main/VISION.md">Se vad som är kvar och välj en uppgift.</a>');
    expect(textOf(foot)).toContain("Paraeus är öppen källkod.");
    expect(foot).toContain('<img src="/brand/github-mark.svg"');
    expect([...html.matchAll(/href="([^"]*github\.com[^"]*)"/g)].map((match) => match[1])).toEqual([
      "https://github.com/Baltsar/paraeus/blob/main/VISION.md",
      "https://github.com/Baltsar/paraeus",
    ]);
  });

  it("sends the waitlist to /vantelista", () => {
    expect(foot).toContain('<a href="/vantelista">Skriv upp dig.</a>');
  });

  it("names the code's licence", () => {
    expect(copies.sv.about.licenceText.startsWith("Koden: öppen källkod under AGPL-3.0.")).toBe(true);
    expect(copies.en.about.licenceText.startsWith("Code: open source under AGPL-3.0.")).toBe(true);
    expect(copies.sv.about.licenceText).not.toContain("Apache");
    expect(copies.en.about.licenceText).not.toContain("Apache");
  });
});
