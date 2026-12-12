import { describe, expect, it } from "vitest";
import { extractNumbers, findDrift } from "./drift";

// Unit tests carried over from the hackathon repo. Tests that needed its
// journal fixtures and row builder stay there.

describe("extractNumbers", () => {
  it("reads dates as their year and decimal commas as points", () => {
    expect(extractNumbers("undersökning 2024-05, dos 2,5 mg")).toEqual(["2024", "2.5"]);
  });
});

describe("findDrift", () => {
  it("passes a faithful rewrite", () => {
    expect(findDrift("Ingen fraktur.", "Höften är inte bruten.", "sv")).toEqual([]);
  });

  it("flags a hedge that disappeared", () => {
    const drift = findDrift(
      "Lätt sänkt höjd av L1 kotkropp, misstänkt osteoporotisk kompressionsfraktur.",
      "En kota (L1) har tryckts ihop på grund av benskörhet.",
      "sv",
    );
    expect(drift).toEqual([{ kind: "hedge", change: "lost", terms: ["misstänkt"] }]);
  });

  it("does not count a hedge phrase as a negation", () => {
    expect(findDrift("Färsk fraktur kan ej uteslutas.", "Det går inte att säga säkert om det är ett färskt brott.", "sv")).toEqual([]);
    expect(findDrift("Färsk fraktur kan ej uteslutas.", "It is not possible to say for sure whether it is a fresh fracture.", "en")).toEqual([]);
  });

  it("does not read the month May as a hedge", () => {
    expect(findDrift("Undersökning 2024-05.", "The X-ray in May 2024.", "en")).toEqual([]);
  });

  it("flags a lost negation", () => {
    expect(findDrift("Ingen fraktur.", "Höften är bruten.", "sv")).toEqual([{ kind: "negation", change: "lost", terms: ["ingen"] }]);
  });

  it("flags a changed and an added number", () => {
    expect(findDrift("Går ca 8 m inomhus.", "You walk about 10 metres indoors.", "en")).toEqual([
      { kind: "number", change: "lost", terms: ["8"] },
      { kind: "number", change: "added", terms: ["10"] },
    ]);
  });

  it("flags a swapped side across languages", () => {
    expect(findDrift("Smärta i vänster höft.", "Your right hip hurts.", "en")).toEqual([
      { kind: "side", change: "changed", source: ["vänster"], plain: ["höger"] },
    ]);
  });

  it("flags a lost comparison with an earlier exam", () => {
    expect(findDrift("Måttlig coxartros, oförändrad jämfört med föregående undersökning.", "Måttlig artros.", "sv")).toEqual([
      { kind: "time", change: "lost", terms: ["oförändrad", "jämfört med", "föregående"] },
    ]);
  });
});

describe("findDrift with an English source", () => {
  it("checks English against English for the PLABA evaluation", () => {
    expect(findDrift("No recurrence was seen.", "The cancer came back.", "en", "en")).toEqual([
      { kind: "negation", change: "lost", terms: ["no"] },
    ]);
    expect(findDrift("Pain may increase after 6 weeks.", "Pain may get worse after 6 weeks.", "en", "en")).toEqual([]);
  });
});

describe("inflected sides", () => {
  it("reads vänstra and högra as sides", () => {
    expect(findDrift("Vänster knä svullet.", "Ditt vänstra knä är svullet.", "sv")).toEqual([]);
    expect(findDrift("Höger handled svullen.", "Din vänstra handled är svullen.", "sv")).toEqual([
      { kind: "side", change: "changed", source: ["höger"], plain: ["vänster"] },
    ]);
  });
});
