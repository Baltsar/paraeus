import { afterEach, describe, expect, it, vi } from "vitest";
import { INVITE_HEADER } from "./invite.js";
import { handleUseful, readUsefulPayload, type UsefulDeps } from "./useful.js";

const TOKEN = "stub-invite-0123456789abcdef0123456789abcdef";
const IP = "203.0.113.7";

const valid = { answer: "yes", version: "0.3.0" } as const;

const ask = (body: string, token: string | null = TOKEN): Request =>
  new Request("https://paraeus.test/api/useful", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": IP,
      "x-forwarded-for": IP,
      "User-Agent": "reader-browser/1.0",
      ...(token === null ? {} : { [INVITE_HEADER]: token }),
    },
    body,
  });

type Store = UsefulDeps["store"];

const depsWith = (overrides: Partial<UsefulDeps> = {}): UsefulDeps => ({
  env: { PARAEUS_INVITES: TOKEN },
  store: vi.fn<Store>(async () => undefined),
  now: () => Date.UTC(2026, 11, 7, 18, 0, 0),
  random: () => "r4nd0m",
  ...overrides,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("readUsefulPayload", () => {
  it("passes each of the three answers with a version", () => {
    for (const answer of ["yes", "partly", "no"] as const) {
      expect(readUsefulPayload({ answer, version: "0.3.0" })).toEqual({ answer, version: "0.3.0" });
    }
    expect(readUsefulPayload({ answer: "no", version: "" })).toEqual({ answer: "no", version: "" });
  });

  it("refuses an answer outside the three", () => {
    expect(readUsefulPayload({ ...valid, answer: "maybe" })).toBeNull();
    expect(readUsefulPayload({ ...valid, answer: null })).toBeNull();
    expect(readUsefulPayload({ ...valid, answer: 1 })).toBeNull();
  });

  it("refuses a version over 64 characters or of another type", () => {
    expect(readUsefulPayload({ ...valid, version: "a".repeat(64) })).not.toBeNull();
    expect(readUsefulPayload({ ...valid, version: "a".repeat(65) })).toBeNull();
    expect(readUsefulPayload({ ...valid, version: 3 })).toBeNull();
  });

  it("refuses an extra key, a missing key and a body that is not an object", () => {
    expect(readUsefulPayload({ ...valid, note: "Förmaksflimmer" })).toBeNull();
    expect(readUsefulPayload(JSON.parse(`{"answer":"yes","version":"0.3.0","__proto__":{}}`))).toBeNull();
    expect(readUsefulPayload({ answer: "yes" })).toBeNull();
    expect(readUsefulPayload({ version: "0.3.0" })).toBeNull();
    expect(readUsefulPayload(null)).toBeNull();
    expect(readUsefulPayload([valid])).toBeNull();
    expect(readUsefulPayload("yes")).toBeNull();
  });
});

describe("handleUseful", () => {
  it("403 without the invite header, before the body is read and without storing", async () => {
    const deps = depsWith();
    const request = ask(JSON.stringify(valid), null);
    const response = await handleUseful(request, deps);
    expect(response.status).toBe(403);
    expect(request.bodyUsed).toBe(false);
    expect(deps.store).not.toHaveBeenCalled();
  });

  it("400 for a bad body, without storing", async () => {
    const bodies = [
      "not json",
      JSON.stringify({ ...valid, extra: 1 }),
      JSON.stringify({ answer: "yes" }),
      JSON.stringify({ ...valid, answer: "maybe" }),
      JSON.stringify({ ...valid, version: "a".repeat(65) }),
    ];
    for (const body of bodies) {
      const deps = depsWith();
      const response = await handleUseful(ask(body), deps);
      expect(response.status, body).toBe(400);
      expect(deps.store).not.toHaveBeenCalled();
    }
  });

  it("204 after storing exactly the answer and version once, under a dated name", async () => {
    const store = vi.fn<Store>(async () => undefined);
    const response = await handleUseful(ask(JSON.stringify(valid)), depsWith({ store }));
    expect(response.status).toBe(204);
    expect(store).toHaveBeenCalledTimes(1);
    const [name, json] = store.mock.calls[0] ?? ["", ""];
    expect(name).toBe("useful/2026-12-07T18:00:00.000Z-r4nd0m.json");
    expect(json).toBe(`{"answer":"yes","version":"0.3.0"}`);
    for (const secret of [IP, TOKEN, "reader-browser"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("502 when the store fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const deps = depsWith({
      store: vi.fn<Store>(async () => {
        throw new Error("could not write");
      }),
    });
    const response = await handleUseful(ask(JSON.stringify(valid)), deps);
    expect(response.status).toBe(502);
  });
});
