import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { readReviewPayload, type ReviewAnswer as ServerAnswer } from "../../api/_lib/review";
import { marksToCsv, type Mark } from "../ai/review";
import { INVITE_HEADER } from "./invite";
import { readCommit, REVIEW_ANSWERS, REVIEW_PATH, sendReview, type ReviewAnswer } from "./sendReview";

const TOKEN = "invite-0123456789abcdef0123456789abcdef";

// A made-up mark: a word and its explanation, never a note or a person.
const MARKS: readonly Mark[] = [
  { word: "ländrygg", explain: "Den nedre delen av ryggen.", source: "ai", shortForm: false, verdict: "right", changedTo: null, at: "2026-12-03T10:00:00.000Z" },
  { word: "kotkropp", explain: "Den bärande delen av en kota.", source: "glossary", shortForm: false, verdict: "changed", changedTo: "Kotans kropp; \"bäraren\".", at: "2026-12-03T10:01:00.000Z" },
];

const PAYLOAD = { answer: "maybe" as const, why: "Tydligt, men ordlistan behöver fler förkortningar.", marks: MARKS, commit: "5fe3526" };

const answering = (status: number): ReturnType<typeof vi.fn<typeof fetch>> =>
  vi.fn<typeof fetch>(async () => new Response(null, { status }));

// The one request the fake fetch saw, read back as the server would read it.
const sentRequest = (send: ReturnType<typeof vi.fn<typeof fetch>>): { url: string; init: RequestInit; body: unknown } => {
  expect(send).toHaveBeenCalledTimes(1);
  const [url, init] = send.mock.calls[0] ?? [];
  if (typeof url !== "string" || init === undefined) throw new Error("No request was sent.");
  return { url, init, body: JSON.parse(String(init.body)) as unknown };
};

describe("sendReview", () => {
  it("posts to /api/review with the invite header", async () => {
    const send = answering(204);
    await sendReview(PAYLOAD, { fetch: send, invite: () => TOKEN });
    const { url, init } = sentRequest(send);
    expect(url).toBe("/api/review");
    expect(REVIEW_PATH).toBe("/api/review");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get(INVITE_HEADER)).toBe(TOKEN);
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  });

  it("sends exactly the four keys, with the marks as the review sheet", async () => {
    const send = answering(204);
    await sendReview(PAYLOAD, { fetch: send, invite: () => TOKEN });
    const { body } = sentRequest(send);
    expect(Object.keys(body as object).sort()).toEqual(["answer", "commit", "marksCsv", "why"]);
    expect(body).toEqual({ answer: "maybe", why: PAYLOAD.why, marksCsv: marksToCsv(MARKS), commit: "5fe3526" });
    // The server's own reader takes it as it is.
    expect(readReviewPayload(body)).toEqual(body);
  });

  it("sends a null answer when none was chosen", async () => {
    const send = answering(204);
    await sendReview({ ...PAYLOAD, answer: null }, { fetch: send, invite: () => TOKEN });
    const { body } = sentRequest(send);
    expect(body).toEqual({ answer: null, why: PAYLOAD.why, marksCsv: marksToCsv(MARKS), commit: "5fe3526" });
    expect(readReviewPayload(body)).not.toBeNull();
  });

  it("says sent on 204, invite on 403 and failed on 500", async () => {
    expect(await sendReview(PAYLOAD, { fetch: answering(204), invite: () => TOKEN })).toBe("sent");
    expect(await sendReview(PAYLOAD, { fetch: answering(403), invite: () => TOKEN })).toBe("invite");
    expect(await sendReview(PAYLOAD, { fetch: answering(500), invite: () => TOKEN })).toBe("failed");
  });

  it("says failed on any other answer and when the request throws", async () => {
    for (const status of [200, 400, 413, 502, 503]) {
      expect(await sendReview(PAYLOAD, { fetch: answering(status), invite: () => TOKEN }), String(status)).toBe("failed");
    }
    const throwing = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await sendReview(PAYLOAD, { fetch: throwing, invite: () => TOKEN })).toBe("failed");
  });

  it("sends nothing and says invite when there is no invite", async () => {
    const send = answering(204);
    expect(await sendReview(PAYLOAD, { fetch: send, invite: () => null })).toBe("invite");
    expect(send).not.toHaveBeenCalled();
  });

  it("calls fetch as a plain function, as the browser's own fetch requires", async () => {
    const seen: unknown[] = [];
    const send = function (this: unknown): Promise<Response> {
      seen.push(this);
      return Promise.resolve(new Response(null, { status: 204 }));
    } as typeof fetch;
    expect(await sendReview(PAYLOAD, { fetch: send, invite: () => TOKEN })).toBe("sent");
    expect(seen).toEqual([undefined]);
  });

  it("keeps the answers in the order the copy shows them, the same union as the server's", () => {
    expect(REVIEW_ANSWERS).toEqual(["yes", "maybe", "no", "unknown"]);
    expectTypeOf<ReviewAnswer>().toEqualTypeOf<ServerAnswer>();
    for (const answer of REVIEW_ANSWERS) {
      expect(readReviewPayload({ answer, why: "", marksCsv: "", commit: "" })).not.toBeNull();
    }
  });
});

describe("readCommit", () => {
  it("reads the commit from /version.json", async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json({ version: "0.1.0", commit: "5fe3526", builtAt: "2026-12-03T10:00:00.000Z" }));
    expect(await readCommit(send)).toBe("5fe3526");
    expect(send.mock.calls[0]?.[0]).toBe("/version.json");
  });

  it("gives an empty commit when the file cannot be read", async () => {
    expect(await readCommit(answering(404))).toBe("");
    expect(await readCommit(vi.fn<typeof fetch>(async () => new Response("not json", { status: 200 })))).toBe("");
    expect(await readCommit(vi.fn<typeof fetch>(async () => Response.json({ commit: 7 })))).toBe("");
    expect(
      await readCommit(
        vi.fn<typeof fetch>(async () => {
          throw new TypeError("offline");
        }),
      ),
    ).toBe("");
  });

  it("never gives more than the server keeps", async () => {
    expect(await readCommit(vi.fn<typeof fetch>(async () => Response.json({ commit: "x".repeat(65) })))).toBe("");
  });
});
