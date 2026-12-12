import { afterEach, describe, expect, it } from "vitest";
import { copies, reviewSourceName } from "../copy";
import { PROVIDERS, type Provider } from "./providers";
import { totals, type Mark } from "./review";
import { clearReadings, keepReading, placeReading, readingBy, recallReading, type Reading } from "./reading";

const reading: Reading = { placed: [], answers: 3, by: null };

describe("kept readings", () => {
  afterEach(() => clearReadings());

  it("recalls a reading by document until it is cleared", () => {
    keepReading("doc-1", reading);
    expect(recallReading("doc-1")).toBe(reading);
    expect(recallReading("doc-2")).toBeUndefined();
    clearReadings();
    expect(recallReading("doc-1")).toBeUndefined();
  });
});

describe("placeReading", () => {
  it("drops a judging explanation and still counts the answer", () => {
    const reading = placeReading("EKG taget idag.", [{ word: "EKG", explain: "Ofarligt och normalt." }]);
    expect(reading.placed).toEqual([]);
    expect(reading.answers).toBe(1);
  });

  it("places a neutral explanation where the word stands in the note", () => {
    const reading = placeReading("Patienten har hypertoni.", [{ word: "hypertoni", explain: "Högt blodtryck." }]);
    expect(reading.answers).toBe(1);
    expect(reading.placed.map((item) => item.text)).toEqual(["hypertoni"]);
    expect(reading.placed[0]?.explain).toBe("Högt blodtryck.");
  });
});

describe("readingBy", () => {
  const berget = ((): Provider => {
    const first = PROVIDERS[0];
    if (first === undefined) throw new Error("the table is empty");
    return first;
  })();
  const other: Provider = {
    ...berget,
    id: "mistral",
    name: "Mistral AI",
    shortName: "Mistral",
    measured: { wrongPer100: 7, date: "2026-12-09" },
    testedEarlier: false,
  };

  // The label goes with the words: a later change of route does not rename them.
  it("names the service the reading went to, with its own measurement", () => {
    expect(readingBy({ kind: "own", provider: other, key: "k" })).toEqual({ name: "Mistral AI", shortName: "Mistral", wrongPer100: 7, testedEarlier: false });
    expect(readingBy({ kind: "test" })).toEqual({ name: "Berget AI", shortName: "Berget", wrongPer100: null, testedEarlier: true });
    expect(readingBy({ kind: "local" })).toBeNull();
  });

  it("a placed reading keeps who wrote it", () => {
    const by = readingBy({ kind: "own", provider: other, key: "k" });
    expect(placeReading("EKG taget idag.", [{ word: "EKG", explain: "Hjärtats elektriska signaler." }], by).by).toEqual(by);
  });
});

describe("the review table's AI label", () => {
  // The table once called every online AI "AI i Sverige". With services outside
  // Sweden, each row names the service that wrote the explanation.
  it("names each service, so marks from two services never share a row", () => {
    const marks: Mark[] = [
      { word: "EKG", explain: "Hjärtats signaler.", source: "ai", service: "Berget", shortForm: true, verdict: "right", changedTo: null, at: "2026-12-11T09:00:00.000Z" },
      { word: "EKG", explain: "Hjärtkurva.", source: "ai", service: "Claude", shortForm: true, verdict: "wrong", changedTo: null, at: "2026-12-11T09:01:00.000Z" },
    ];
    const rows = totals(marks);
    expect(rows.map((row) => reviewSourceName(copies.sv.review, row.kind, true, row.service ?? null))).toEqual(["AI · Berget", "AI · Claude"]);
    expect(rows.map((row) => [row.right, row.wrong])).toEqual([
      [1, 0],
      [0, 1],
    ]);
  });
});
