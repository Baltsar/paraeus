import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { readUsefulPayload, type UsefulAnswer as ServerAnswer } from "../../api/_lib/useful";
import { INVITE_HEADER } from "./invite";
import { readBuildVersion, sendUseful, USEFUL_PATH, type UsefulAnswer } from "./sendUseful";

const TOKEN = "invite-0123456789abcdef0123456789abcdef";

const answering = (status: number): ReturnType<typeof vi.fn<typeof fetch>> =>
  vi.fn<typeof fetch>(async () => new Response(null, { status }));

const depsWith = (send: typeof fetch, invite: string | null = TOKEN, version = "0.3.0") => ({
  fetch: send,
  invite: () => invite,
  version: async () => version,
});

describe("sendUseful", () => {
  it("sends nothing and says invite when there is no invite", async () => {
    const send = answering(204);
    expect(await sendUseful("yes", depsWith(send, null))).toBe("invite");
    expect(send).not.toHaveBeenCalled();
  });

  it("posts the answer and version to /api/useful with the invite header, and says sent on 204", async () => {
    const send = answering(204);
    expect(await sendUseful("partly", depsWith(send))).toBe("sent");
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] ?? [];
    expect(url).toBe("/api/useful");
    expect(USEFUL_PATH).toBe("/api/useful");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get(INVITE_HEADER)).toBe(TOKEN);
    const body: unknown = JSON.parse(String(init?.body));
    expect(body).toEqual({ answer: "partly", version: "0.3.0" });
    expect(readUsefulPayload(body)).toEqual(body);
  });

  it("cuts a long version to what the server keeps", async () => {
    const send = answering(204);
    await sendUseful("no", depsWith(send, TOKEN, "v".repeat(80)));
    const body: unknown = JSON.parse(String(send.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({ answer: "no", version: "v".repeat(64) });
    expect(readUsefulPayload(body)).not.toBeNull();
  });

  it("says failed on any other answer and when the request throws", async () => {
    for (const status of [200, 400, 403, 500, 502]) {
      expect(await sendUseful("yes", depsWith(answering(status))), String(status)).toBe("failed");
    }
    const throwing = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await sendUseful("yes", depsWith(throwing))).toBe("failed");
  });

  it("calls fetch as a plain function, as the browser's own fetch requires", async () => {
    const seen: unknown[] = [];
    const send = function (this: unknown): Promise<Response> {
      seen.push(this);
      return Promise.resolve(new Response(null, { status: 204 }));
    } as typeof fetch;
    expect(await sendUseful("yes", depsWith(send))).toBe("sent");
    expect(seen).toEqual([undefined]);
  });

  it("keeps the same union as the server's", () => {
    expectTypeOf<UsefulAnswer>().toEqualTypeOf<ServerAnswer>();
  });
});

describe("readBuildVersion", () => {
  it("reads the version and the commit from /version.json", async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json({ version: "0.1.0", commit: "5fe3526", builtAt: "2026-12-07T10:00:00.000Z" }));
    expect(await readBuildVersion(send)).toBe("0.1.0+5fe3526");
    expect(send).toHaveBeenCalledWith("/version.json");
  });

  it("keeps the version alone when there is no commit", async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json({ version: "0.1.0" }));
    expect(await readBuildVersion(send)).toBe("0.1.0");
  });

  it("says nothing when the file is missing, odd or unreachable", async () => {
    expect(await readBuildVersion(vi.fn<typeof fetch>(async () => new Response(null, { status: 404 })))).toBe("");
    expect(await readBuildVersion(vi.fn<typeof fetch>(async () => Response.json(["0.1.0"])))).toBe("");
    expect(await readBuildVersion(vi.fn<typeof fetch>(async () => Promise.reject(new Error("offline"))))).toBe("");
  });
});
