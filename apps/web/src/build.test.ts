import { describe, expect, it } from "vitest";
import { buildKind, buildKindFrom, cloudBuild, reviewBuild } from "./build";

describe("buildKindFrom", () => {
  it("knows the two special builds", () => {
    expect(buildKindFrom("online")).toBe("online");
    expect(buildKindFrom("local")).toBe("local");
  });

  it("treats anything else as the normal build", () => {
    expect(buildKindFrom(undefined)).toBe("normal");
    expect(buildKindFrom("")).toBe("normal");
    expect(buildKindFrom("1")).toBe("normal");
    expect(buildKindFrom("ONLINE")).toBe("normal");
  });
});

describe("the build the tests run as", () => {
  it("is the normal build, with no review tools and no cloud", () => {
    expect(buildKind).toBe("normal");
    expect(reviewBuild).toBe(false);
    expect(cloudBuild).toBe(false);
  });
});
