import { describe, expect, it } from "vitest";
import { clientIp, createLimiter, hashIp } from "./limits.js";

const HOUR_MS = 3_600_000;

describe("createLimiter", () => {
  it("allows 30 calls in an hour, refuses the 31st, and allows again after 3600 s", () => {
    const limiter = createLimiter(30);
    const start = 1_000_000;
    for (let call = 0; call < 30; call += 1) {
      expect(limiter.allow("someone", start + call * 1000)).toBe(true);
    }
    expect(limiter.allow("someone", start + 30_000)).toBe(false);
    // The first call leaves the window exactly one hour after it was made.
    expect(limiter.allow("someone", start + HOUR_MS - 1)).toBe(false);
    expect(limiter.allow("someone", start + HOUR_MS)).toBe(true);
  });

  it("does not count a refused call", () => {
    const limiter = createLimiter(2);
    expect(limiter.allow("someone", 0)).toBe(true);
    expect(limiter.allow("someone", 10)).toBe(true);
    for (let call = 0; call < 50; call += 1) {
      expect(limiter.allow("someone", 20 + call)).toBe(false);
    }
    expect(limiter.allow("someone", HOUR_MS)).toBe(true);
    expect(limiter.allow("someone", HOUR_MS + 10)).toBe(true);
    expect(limiter.allow("someone", HOUR_MS + 20)).toBe(false);
  });

  it("counts each key on its own", () => {
    const limiter = createLimiter(1);
    expect(limiter.allow("one", 0)).toBe(true);
    expect(limiter.allow("one", 1)).toBe(false);
    expect(limiter.allow("two", 1)).toBe(true);
  });
});

describe("hashIp", () => {
  it("never returns the address itself", () => {
    expect(hashIp("1.2.3.4")).not.toBe("1.2.3.4");
    expect(hashIp("1.2.3.4")).not.toContain("1.2.3.4");
  });

  it("is a sha256 hex digest, the same for the same address and different for another", () => {
    expect(hashIp("1.2.3.4")).toMatch(/^[0-9a-f]{64}$/u);
    expect(hashIp("1.2.3.4")).toBe(hashIp("1.2.3.4"));
    expect(hashIp("1.2.3.4")).not.toBe(hashIp("1.2.3.5"));
  });
});

describe("clientIp", () => {
  const withHeaders = (headers: Record<string, string>): Request =>
    new Request("https://paraeus.test/api/explain", { headers });

  it("reads x-real-ip first", () => {
    expect(clientIp(withHeaders({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }))).toBe("1.2.3.4");
  });

  it("then the first entry of x-forwarded-for", () => {
    expect(clientIp(withHeaders({ "x-forwarded-for": " 5.6.7.8 , 9.9.9.9" }))).toBe("5.6.7.8");
  });

  it("then unknown", () => {
    expect(clientIp(withHeaders({}))).toBe("unknown");
    expect(clientIp(withHeaders({ "x-real-ip": " ", "x-forwarded-for": "" }))).toBe("unknown");
  });
});
