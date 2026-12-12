import { describe, expect, it } from "vitest";
import { copies } from "../copy";
import {
  REGION_ORDER,
  assignColumns,
  byAnatomy,
  isBackPlace,
  isRegion,
  placesOf,
  regionForPlace,
  type Place,
} from "./places";

// Every place a body view can draw, in no particular order.
const ALL_PLACES: Place[] = ["head", "neck", "chest", "spine-thoracic", "arm-right", "arm-left", "abdomen", "pelvis", "spine-lumbar", "hip-right", "hip-left", "leg-right", "leg-left"];

describe("REGION_ORDER", () => {
  it("goes from head to legs, with the person's right side before the left", () => {
    expect(REGION_ORDER).toEqual([
      "head",
      "neck",
      "chest",
      "spine-thoracic",
      "arm-right",
      "arm",
      "arm-left",
      "abdomen",
      "pelvis",
      "spine-lumbar",
      "hip-right",
      "hip",
      "hip-left",
      "leg-right",
      "leg",
      "leg-left",
    ]);
  });

  it("holds exactly the regions the copy knows", () => {
    expect([...REGION_ORDER].sort()).toEqual(Object.keys(copies.sv.regions).sort());
    expect([...REGION_ORDER].sort()).toEqual(Object.keys(copies.en.regions).sort());
  });

  it("names the neck and the pelvis in both languages", () => {
    expect([copies.sv.regions.neck, copies.en.regions.neck]).toEqual(["Halsen", "Neck"]);
    expect([copies.sv.regions.pelvis, copies.en.regions.pelvis]).toEqual(["Underlivet", "Pelvis"]);
  });
});

describe("isRegion", () => {
  it("accepts a region and rejects unknown values", () => {
    expect(isRegion("leg")).toBe(true);
    expect(isRegion("okand")).toBe(false);
    expect(isRegion("")).toBe(false);
  });

  it("does not fall back to object prototype names", () => {
    expect(isRegion("toString")).toBe(false);
  });
});

describe("byAnatomy", () => {
  it("sorts known regions anatomically and unknown ones last by value", () => {
    expect(["zzz", "leg", "aaa", "head", "leg-right"].sort(byAnatomy)).toEqual(["head", "leg-right", "leg", "aaa", "zzz"]);
    expect(["spine-lumbar", "pelvis", "abdomen", "chest", "neck", "head"].sort(byAnatomy)).toEqual(["head", "neck", "chest", "abdomen", "pelvis", "spine-lumbar"]);
  });
});

describe("placesOf", () => {
  it("splits a whole limb into its two sides, left first", () => {
    expect(placesOf("hip")).toEqual(["hip-left", "hip-right"]);
    expect(placesOf("arm")).toEqual(["arm-left", "arm-right"]);
    expect(placesOf("leg")).toEqual(["leg-left", "leg-right"]);
  });

  it("returns a side or a single place as itself", () => {
    expect(placesOf("hip-left")).toEqual(["hip-left"]);
    expect(placesOf("head")).toEqual(["head"]);
    expect(ALL_PLACES.map(placesOf)).toEqual(ALL_PLACES.map((place) => [place]));
  });

  it("returns nothing for an unknown region", () => {
    expect(placesOf("okand")).toEqual([]);
    expect(placesOf("toString")).toEqual([]);
  });
});

describe("isBackPlace", () => {
  it("is true for the two spine places only", () => {
    expect(ALL_PLACES.filter(isBackPlace)).toEqual(["spine-thoracic", "spine-lumbar"]);
  });
});

describe("regionForPlace", () => {
  it("prefers the exact region when it is mentioned", () => {
    expect(regionForPlace("hip-left", ["hip", "hip-left"])).toBe("hip-left");
  });

  it("falls back to the side-less region of a side", () => {
    expect(regionForPlace("hip-left", ["hip"])).toBe("hip");
  });

  it("never guesses another side", () => {
    expect(regionForPlace("hip-left", ["hip-right"])).toBe(null);
  });

  it("matches a place without a side directly", () => {
    expect(regionForPlace("head", ["head"])).toBe("head");
  });
});

describe("assignColumns", () => {
  it("sends right-side places left, left-side places right, and balances the rest", () => {
    expect(assignColumns(["head", "spine-lumbar", "hip-left", "leg-right", "leg"])).toEqual(["left", "right", "right", "left", "left"]);
  });

  it("returns nothing for no regions", () => {
    expect(assignColumns([])).toEqual([]);
  });
});
