import { careSv, healthSv, shortFormsSv } from "@paraeus/core";
import { describe, expect, it } from "vitest";
import { packsFor } from "./app";

describe("packsFor", () => {
  it("ships the health and care words, and adds the unreviewed short forms only to the local test build", () => {
    expect(packsFor(true)).toEqual([healthSv, careSv, shortFormsSv]);
    expect(packsFor(false)).toEqual([healthSv, careSv]);
  });
});
