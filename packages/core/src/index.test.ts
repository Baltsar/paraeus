import { describe, expect, it } from "vitest";
import { FORMAT_VERSION } from "./index";

describe("FORMAT_VERSION", () => {
  it("is the current unstable folder format version", () => {
    expect(FORMAT_VERSION).toBe("0.3.0");
  });
});
