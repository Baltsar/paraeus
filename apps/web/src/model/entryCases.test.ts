import { healthSv, importAll } from "@paraeus/core";
import { describe, expect, it } from "vitest";
import demoExport from "../demo/demo-export.json";
import { buildFiles, loadIndex, type AppIndex } from "./appIndex";
import { HERO_CASE } from "../entry/heroCase";
import { entryCases } from "./entryCases";

const demoIndex = (): AppIndex => {
  const { documents } = importAll([{ connector: "victor-json", json: demoExport, file: "demo-export.json" }], []);
  const loaded = loadIndex(buildFiles(documents, [healthSv], []), [healthSv]);
  if (!loaded.ok) throw new Error(loaded.message);
  return loaded.index;
};

describe("the cases on the first screen", () => {
  it("are what the engine answers about the made-up record", () => {
    expect(entryCases(demoIndex(), [healthSv], ["spine-lumbar", "hip-left"])).toEqual([
      {
        region: "spine-lumbar",
        date: "2025-05-06",
        title: "Röntgensvar",
        parts: [
          { kind: "plain", text: "DT ländrygg: Lätt sänkt höjd av L1 kotkropp, " },
          { kind: "careful", text: "misstänkt" },
          { kind: "plain", text: " osteoporotisk " },
          { kind: "term", text: "kompressionsfraktur" },
          { kind: "plain", text: "." },
        ],
        term: "kompressionsfraktur",
        explain: "Ett benbrott där en ryggkota har tryckts ihop och blivit lägre.",
        reviewed: false,
        question: "Är det bekräftat, uteslutet eller fortfarande osäkert?",
      },
      {
        region: "hip-left",
        date: "2025-02-12",
        title: "Röntgensvar",
        parts: [
          { kind: "plain", text: "Rtg vänster höft: Måttlig " },
          { kind: "term", text: "coxartros" },
          { kind: "plain", text: ", oförändrad jämfört med föregående undersökning 2023-05." },
        ],
        term: "coxartros",
        explain: "Förslitning i höftleden (artros). Brosket i leden har blivit tunnare, så höften kan bli stel och göra ont. Vanligt med stigande ålder.",
        reviewed: false,
        question: "Behöver det följas upp igen, och i så fall när?",
      },
    ]);
  });

  it("include the one the first screen shows, word for word", () => {
    expect(entryCases(demoIndex(), [healthSv], [HERO_CASE.region])).toEqual([HERO_CASE]);
  });

  it("never change the record's own sentence", () => {
    const index = demoIndex();
    const sentences = new Set([...index.sentencesByDoc.values()].flat().map(({ text }) => text));
    for (const { parts } of entryCases(index, [healthSv], ["spine-lumbar", "hip-left"])) {
      expect(sentences.has(parts.map(({ text }) => text).join(""))).toBe(true);
    }
  });

  it("leave out a place that has no explanation or no question", () => {
    expect(entryCases(demoIndex(), [healthSv], ["head", "leg-right", "leg"])).toEqual([]);
  });

  it("leave out a place the record does not mention", () => {
    expect(entryCases(demoIndex(), [healthSv], ["chest"])).toEqual([]);
  });

  it("have nothing to explain without a glossary", () => {
    expect(entryCases(demoIndex(), [], ["spine-lumbar"])).toEqual([]);
  });
});
