import { afterEach, describe, expect, it, vi } from "vitest";
import { INVITE_HEADER } from "./invite.js";
import { handleReview, readReviewPayload, type ReviewDeps, type ReviewPayload } from "./review.js";

const TOKEN = "stub-invite-0123456789abcdef0123456789abcdef";
const IP = "203.0.113.7";

const valid: ReviewPayload = {
  answer: "maybe",
  why: "Förklaringarna hjälper, men orden på kroppen behöver vara större.",
  marksCsv: "word,mark\nförmaksflimmer,right\n",
  commit: "a6f99ed",
};

const ask = (body: string, token: string | null = TOKEN): Request =>
  new Request("https://paraeus.test/api/review", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": IP,
      "x-forwarded-for": IP,
      "User-Agent": "reviewer-browser/1.0",
      ...(token === null ? {} : { [INVITE_HEADER]: token }),
    },
    body,
  });

type Store = ReviewDeps["store"];

const depsWith = (overrides: Partial<ReviewDeps> = {}): ReviewDeps => ({
  env: { PARAEUS_INVITES: TOKEN },
  store: vi.fn<Store>(async () => undefined),
  now: () => Date.UTC(2026, 11, 3, 9, 30, 0),
  random: () => "r4nd0m",
  ...overrides,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("readReviewPayload", () => {
  it("passes a valid payload, and one without an answer", () => {
    expect(readReviewPayload(valid)).toEqual(valid);
    expect(readReviewPayload({ ...valid, answer: null })).toEqual({ ...valid, answer: null });
    for (const answer of ["yes", "maybe", "no", "unknown"] as const) {
      expect(readReviewPayload({ ...valid, answer })?.answer).toBe(answer);
    }
  });

  it("refuses an answer outside the four", () => {
    expect(readReviewPayload({ ...valid, answer: "kanske" })).toBeNull();
    expect(readReviewPayload({ ...valid, answer: 1 })).toBeNull();
  });

  it("refuses text over its limit", () => {
    expect(readReviewPayload({ ...valid, why: "a".repeat(2000) })).not.toBeNull();
    expect(readReviewPayload({ ...valid, why: "a".repeat(2001) })).toBeNull();
    expect(readReviewPayload({ ...valid, marksCsv: "a".repeat(1_000_000) })).not.toBeNull();
    expect(readReviewPayload({ ...valid, marksCsv: "a".repeat(1_000_001) })).toBeNull();
    expect(readReviewPayload({ ...valid, commit: "a".repeat(64) })).not.toBeNull();
    expect(readReviewPayload({ ...valid, commit: "a".repeat(65) })).toBeNull();
  });

  it("refuses a fifth key, a missing key, a wrong type and a body that is not an object", () => {
    expect(readReviewPayload({ ...valid, ip: IP })).toBeNull();
    expect(readReviewPayload(JSON.parse(`{"answer":"yes","why":"","marksCsv":"","commit":"","__proto__":{}}`))).toBeNull();
    expect(readReviewPayload({ answer: valid.answer, why: valid.why, marksCsv: valid.marksCsv })).toBeNull();
    expect(readReviewPayload({ ...valid, why: 3 })).toBeNull();
    expect(readReviewPayload({ ...valid, marksCsv: null })).toBeNull();
    expect(readReviewPayload(null)).toBeNull();
    expect(readReviewPayload([valid])).toBeNull();
    expect(readReviewPayload("text")).toBeNull();
  });
});

describe("handleReview", () => {
  it("403 without the invite header, before the body is read and without storing", async () => {
    const deps = depsWith();
    const request = ask(JSON.stringify(valid), null);
    const response = await handleReview(request, deps);
    expect(response.status).toBe(403);
    expect(request.bodyUsed).toBe(false);
    expect(deps.store).not.toHaveBeenCalled();
  });

  it("400 for a bad body, without storing", async () => {
    for (const body of ["not json", JSON.stringify({ ...valid, answer: "kanske" }), JSON.stringify({ ...valid, ip: IP })]) {
      const deps = depsWith();
      const response = await handleReview(ask(body), deps);
      expect(response.status, body).toBe(400);
      expect(deps.store).not.toHaveBeenCalled();
    }
  });

  it("204 after storing the four fields once, under a dated name, with no address or header", async () => {
    const store = vi.fn<Store>(async () => undefined);
    const response = await handleReview(ask(JSON.stringify(valid)), depsWith({ store }));
    expect(response.status).toBe(204);
    expect(store).toHaveBeenCalledTimes(1);
    const [name, json] = store.mock.calls[0] ?? ["", ""];
    expect(name).toBe("reviews/2026-12-03T09:30:00.000Z-r4nd0m.json");
    expect(JSON.parse(json)).toEqual(valid);
    for (const secret of [IP, TOKEN, "reviewer-browser"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("502 when the store fails, and logs nothing from the answer", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const deps = depsWith({
      store: vi.fn<Store>(async () => {
        throw new Error(`could not write ${valid.why}`);
      }),
    });
    const response = await handleReview(ask(JSON.stringify(valid)), deps);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(valid.why);
    const logged = spies.flatMap((spy) => spy.mock.calls.map((args) => args.map((arg) => String(arg)).join(" ")));
    for (const line of logged) {
      expect(line).not.toContain("Förklaringarna");
      expect(line).not.toContain("förmaksflimmer");
    }
  });
});
