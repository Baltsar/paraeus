import { describe, expect, it, vi } from "vitest";
import {
  CLOUD_EXPLAIN_PATH,
  INVITE_HEADER,
  cloudModel,
  createCloudModel,
  type CloudFailure,
} from "./cloudModel";

type FakeFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const encoder = new TextEncoder();

const chunked = (parts: readonly string[]): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part));
      controller.close();
    },
  });

const modelWith = (fetch: FakeFetch, invite: () => string | null = () => "invite-token") =>
  createCloudModel({ url: CLOUD_EXPLAIN_PATH, invite, fetch });

const signal = (): AbortSignal => new AbortController().signal;

describe("explain", () => {
  it("posts the note and reports a term only once its line has ended", async () => {
    const fetch = vi.fn<FakeFetch>(async () =>
      new Response(
        chunked(["Ländrygg :: Den nedre de", "len av ryggen.\nL1 :: Den"]),
      ),
    );
    const onTerms = vi.fn();
    const caller = new AbortController();
    const result = await modelWith(fetch).explain("Ont i ländryggen.", caller.signal, onTerms);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(input).toBe("/api/explain");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(new Headers(init?.headers).get(INVITE_HEADER)).toBe("invite-token");
    expect(init?.body).toBe(JSON.stringify({ text: "Ont i ländryggen." }));
    expect(init?.signal).toBe(caller.signal);

    const term = { word: "Ländrygg", explain: "Den nedre delen av ryggen." };
    expect(onTerms).toHaveBeenCalledTimes(1);
    expect(onTerms).toHaveBeenCalledWith([term]);
    expect(result).toEqual({ ok: true, terms: [term] });
  });

  it("reports every finished line so far when the next line ends", async () => {
    const fetch = vi.fn<FakeFetch>(async () =>
      new Response(chunked(["Hypertoni :: Högt blodtryck.\n", "Anamnes :: Sjukdomshistoria.\n"])),
    );
    const onTerms = vi.fn();
    const first = { word: "Hypertoni", explain: "Högt blodtryck." };
    const second = { word: "Anamnes", explain: "Sjukdomshistoria." };
    const result = await modelWith(fetch).explain("Anamnes: hypertoni.", signal(), onTerms);
    expect(onTerms).toHaveBeenNthCalledWith(1, [first]);
    expect(onTerms).toHaveBeenNthCalledWith(2, [first, second]);
    expect(result).toEqual({ ok: true, terms: [first, second] });
  });

  it.each<{ status: number; failure: CloudFailure }>([
    { status: 403, failure: "invite" },
    { status: 413, failure: "too-long" },
    { status: 429, failure: "limited" },
    { status: 503, failure: "paused" },
    { status: 500, failure: "down" },
  ])("maps status $status to $failure and returns none of the body", async ({ status, failure }) => {
    const fetch = vi.fn<FakeFetch>(async () => new Response("Hemligt svar om patienten", { status }));
    const onTerms = vi.fn();
    const result = await modelWith(fetch).explain("Anteckning", signal(), onTerms);
    expect(result).toEqual({ ok: false, failure });
    expect(onTerms).not.toHaveBeenCalled();
  });

  it("is down when fetch throws, and the result holds none of the error", async () => {
    const fetch = vi.fn<FakeFetch>(async () => {
      throw new TypeError("fetch failed: Anteckning med hypertoni");
    });
    const result = await modelWith(fetch).explain("Anteckning med hypertoni", signal(), () => undefined);
    expect(result).toEqual({ ok: false, failure: "down" });
  });

  it("is down when a 200 has no body", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response(null, { status: 200 }));
    const result = await modelWith(fetch).explain("Anteckning", signal(), () => undefined);
    expect(result).toEqual({ ok: false, failure: "down" });
  });

  it("does not call fetch when there is no invite", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response(null, { status: 200 }));
    const result = await modelWith(fetch, () => null).explain("Anteckning", signal(), () => undefined);
    expect(result).toEqual({ ok: false, failure: "invite" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects an aborted request without reporting a later line", async () => {
    const queued: (Uint8Array | null)[] = [];
    const waiting: ((chunk: Uint8Array | null) => void)[] = [];
    const push = (text: string | null): void => {
      const chunk = text === null ? null : encoder.encode(text);
      const waiter = waiting.shift();
      if (waiter !== undefined) waiter(chunk);
      else queued.push(chunk);
    };
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        const deliver = (chunk: Uint8Array | null): void => {
          if (chunk === null) controller.close();
          else controller.enqueue(chunk);
        };
        const next = queued.shift();
        if (next !== undefined) {
          deliver(next);
          return;
        }
        return new Promise<void>((resolve) => {
          waiting.push((chunk) => {
            deliver(chunk);
            resolve();
          });
        });
      },
    });
    const fetch = vi.fn<FakeFetch>(async () => new Response(stream));
    const caller = new AbortController();
    const onTerms = vi.fn(() => {
      caller.abort();
    });
    const pending = modelWith(fetch).explain("Anteckning", caller.signal, onTerms);
    push("Ländrygg :: Den nedre delen av ryggen.\n");
    push("L1 :: En kota.\n");
    await expect(pending).rejects.toThrow();
    expect(onTerms).toHaveBeenCalledTimes(1);
  });
});

describe("the shared client", () => {
  it("has no invite yet, so it never asks the network", async () => {
    await expect(cloudModel.explain("Anteckning", signal(), () => undefined)).resolves.toEqual({
      ok: false,
      failure: "invite",
    });
  });

  it("calls fetch as a plain function, which a browser's fetch requires", async () => {
    const strictFetch = vi.fn(function (this: unknown): Promise<Response> {
      if (this !== undefined && this !== globalThis) {
        return Promise.reject(new TypeError("Illegal invocation"));
      }
      return Promise.resolve(new Response(null, { status: 403 }));
    });
    await expect(modelWith(strictFetch).explain("Anteckning", signal(), () => undefined)).resolves.toEqual({
      ok: false,
      failure: "invite",
    });
  });
});
