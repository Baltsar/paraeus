import { describe, expect, it } from "vitest";
import { isRecord, readJson, reply } from "./http.js";

const post = (body: string): Request => new Request("https://paraeus.test/api/explain", { method: "POST", body });

describe("reply", () => {
  it("is plain text that no cache keeps and no browser sniffs", async () => {
    const response = reply(503, "paused");
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("paused");
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("readJson", () => {
  it("reads JSON and returns undefined for a body that is not JSON", async () => {
    expect(await readJson(post('{"text":"a"}'))).toEqual({ text: "a" });
    expect(await readJson(post("Pat med förmaksflimmer"))).toBeUndefined();
    expect(await readJson(post(""))).toBeUndefined();
  });
});

describe("isRecord", () => {
  it("is true for a plain object only", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord(null)).toBe(false);
    expect(isRecord([])).toBe(false);
    expect(isRecord("text")).toBe(false);
  });
});
