import { describe, expect, it, vi } from "vitest";
import { SYSTEM_PROMPT } from "./localModel";
import { CLOUD_MAX_CHARS } from "./offer";
import { createProviderModel, type ProviderFailure } from "./providerModel";
import { PROVIDERS, type Provider } from "./providers";

type FakeFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const encoder = new TextEncoder();
const KEY = "k-123";

const berget = ((): Provider => {
  const first = PROVIDERS[0];
  if (first === undefined) {
    throw new Error("the table is empty");
  }
  return first;
})();

const event = (content: string, finish: string | null = null): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: finish }] })}\n\n`;

const sse = (parts: readonly string[], status = 200): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of parts) controller.enqueue(encoder.encode(part));
        controller.close();
      },
    }),
    { status, headers: { "Content-Type": "text/event-stream" } },
  );

const signal = (): AbortSignal => new AbortController().signal;

const urlOf = (input: RequestInfo | URL | undefined): string =>
  input instanceof Request ? input.url : String(input);

describe("explain", () => {
  it("posts to the provider's own chat endpoint with the key as a bearer", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse([event("A :: B.\n", "stop"), "data: [DONE]\n\n"]));
    await createProviderModel({ fetch }).explain(berget, KEY, "Pat med hypertoni.", signal(), () => undefined);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(urlOf(input)).toBe("https://api.berget.ai/v1/chat/completions");
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${KEY}`);
    for (const [called] of fetch.mock.calls) {
      expect(urlOf(called).startsWith("/api")).toBe(false);
      expect(urlOf(called)).not.toContain(KEY);
    }
  });

  it("sends the shared prompt and settings", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse(["data: [DONE]\n\n"]));
    await createProviderModel({ fetch }).explain(berget, KEY, "Pat med hypertoni.", signal(), () => undefined);
    const body: unknown = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({
      model: "google/gemma-4-31B-it",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: "Anteckning:\n\nPat med hypertoni." },
      ],
      temperature: 0,
      max_tokens: 2500,
      stream: true,
    });
  });

  it("streams terms as lines finish", async () => {
    const fetch = vi.fn<FakeFetch>(async () =>
      sse([event("Waran :: Ett lä"), event("kemedel.\n"), event("", "stop"), "data: [DONE]\n\n"]),
    );
    const onTerms = vi.fn();
    const result = await createProviderModel({ fetch }).explain(berget, KEY, "Waran 5 mg.", signal(), onTerms);
    const term = { word: "Waran", explain: "Ett läkemedel." };
    expect(onTerms).toHaveBeenCalledWith([term]);
    expect(result).toEqual({ ok: true, terms: [term] });
  });

  it.each<{ name: string; response: () => Response; failure: ProviderFailure }>([
    { name: "401", response: () => new Response("", { status: 401 }), failure: "key" },
    { name: "403", response: () => new Response("", { status: 403 }), failure: "key" },
    { name: "402", response: () => new Response("", { status: 402 }), failure: "credit" },
    {
      name: "429 out of quota",
      response: () => Response.json({ error: { code: "insufficient_quota" } }, { status: 429 }),
      failure: "credit",
    },
    { name: "429", response: () => Response.json({ error: { code: "rate_limit" } }, { status: 429 }), failure: "busy" },
    { name: "500", response: () => new Response("Pat med hypertoni", { status: 500 }), failure: "down" },
  ])("status codes map to calm failures: $name", async ({ response, failure }) => {
    const fetch = vi.fn<FakeFetch>(async () => response());
    const onTerms = vi.fn();
    const result = await createProviderModel({ fetch }).explain(berget, KEY, "Anteckning", signal(), onTerms);
    expect(result).toEqual({ ok: false, failure });
    expect(onTerms).not.toHaveBeenCalled();
  });

  it("is down when the network fails", async () => {
    const fetch = vi.fn<FakeFetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    const result = await createProviderModel({ fetch }).explain(berget, KEY, "Anteckning", signal(), () => undefined);
    expect(result).toEqual({ ok: false, failure: "down" });
  });

  it("a 200 with an empty or non-SSE body is down", async () => {
    const empty = vi.fn<FakeFetch>(async () => sse([]));
    const json = vi.fn<FakeFetch>(async () =>
      Response.json({ choices: [{ message: { content: "Waran :: Ett läkemedel." } }] }),
    );
    const model = (fetch: FakeFetch) => createProviderModel({ fetch });
    await expect(model(empty).explain(berget, KEY, "Waran", signal(), () => undefined)).resolves.toEqual({
      ok: false,
      failure: "down",
    });
    await expect(model(json).explain(berget, KEY, "Waran", signal(), () => undefined)).resolves.toEqual({
      ok: false,
      failure: "down",
    });
  });

  it("a text over CLOUD_MAX_CHARS is too-long and nothing is fetched", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse([]));
    const result = await createProviderModel({ fetch }).explain(
      berget,
      KEY,
      "a".repeat(CLOUD_MAX_CHARS + 1),
      signal(),
      () => undefined,
    );
    expect(result).toEqual({ ok: false, failure: "too-long" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("an abort rethrows AbortError, as cloudModel does", async () => {
    const caller = new AbortController();
    const fetch = vi.fn<FakeFetch>(async () => {
      caller.abort();
      throw new DOMException("aborted", "AbortError");
    });
    await expect(
      createProviderModel({ fetch }).explain(berget, KEY, "Anteckning", caller.signal, () => undefined),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("checkKey", () => {
  // Berget lists its models to anyone (checked 2026-12-07), so the list proves
  // nothing. A chat request with no messages is refused before any work: 401
  // for a wrong key, 400 for a right one. It carries no note.
  it("asks the chat endpoint with no messages and sends no note", async () => {
    const fetch = vi.fn<FakeFetch>(async () => Response.json({ error: { type: "invalid_request_error" } }, { status: 400 }));
    const check = await createProviderModel({ fetch }).checkKey(berget, KEY, signal());
    expect(check).toBe("works");
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(urlOf(input)).toBe("https://api.berget.ai/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ model: "google/gemma-4-31B-it", messages: [], max_tokens: 1 });
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${KEY}`);
  });

  it.each([
    { status: 200, check: "works" },
    { status: 400, check: "works" },
    { status: 402, check: "works" },
    { status: 422, check: "works" },
    { status: 401, check: "wrong" },
    { status: 403, check: "wrong" },
    { status: 429, check: "unreachable" },
    { status: 500, check: "unreachable" },
  ])("status $status is $check", async ({ status, check }) => {
    const fetch = vi.fn<FakeFetch>(async () => new Response("", { status }));
    await expect(createProviderModel({ fetch }).checkKey(berget, KEY, signal())).resolves.toBe(check);
  });

  it("a thrown network error is unreachable", async () => {
    const fetch = vi.fn<FakeFetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(createProviderModel({ fetch }).checkKey(berget, KEY, signal())).resolves.toBe("unreachable");
  });
});

const providerOf = (id: Provider["id"]): Provider => {
  const provider = PROVIDERS.find((item) => item.id === id);
  if (provider === undefined) throw new Error(`${id} is missing`);
  return provider;
};

const bodyOf = (fetch: ReturnType<typeof vi.fn<FakeFetch>>): Record<string, unknown> => {
  const body: unknown = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error("no body");
  return Object.fromEntries(Object.entries(body));
};

const claudeEvent = (data: Record<string, unknown>): string => `event: ${String(data.type)}\ndata: ${JSON.stringify(data)}\n\n`;

describe("explain with Claude", () => {
  const claude = providerOf("anthropic");

  it("posts to Anthropic's Messages endpoint with the key as x-api-key, never as a bearer", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse([claudeEvent({ type: "message_stop" })]));
    await createProviderModel({ fetch }).explain(claude, KEY, "Pat med hypertoni.", signal(), () => undefined);
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(urlOf(input)).toBe("https://api.anthropic.com/v1/messages");
    const headers = new Headers(init?.headers);
    expect(headers.get("x-api-key")).toBe(KEY);
    expect(headers.get("anthropic-version")).toBe("2026-10-21");
    expect(headers.get("anthropic-dangerous-direct-browser-access")).toBe("true");
    expect(headers.get("Authorization")).toBeNull();
  });

  // The 2026-10-21 version refuses temperature on every model; thinking counts
  // against max_tokens, so the limit leaves room for it.
  it("sends the prompt as system, the note as the only message, and no temperature", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse([claudeEvent({ type: "message_stop" })]));
    await createProviderModel({ fetch }).explain(claude, KEY, "Pat med hypertoni.", signal(), () => undefined);
    const body = bodyOf(fetch);
    expect(body).toEqual({
      model: "claude-opus-5-5",
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: "Anteckning:\n\nPat med hypertoni." }],
      max_tokens: 16000,
      output_config: { effort: "low" },
      stream: true,
    });
  });

  it("reads terms from Claude's stream and skips its thinking", async () => {
    const fetch = vi.fn<FakeFetch>(async () =>
      sse([
        claudeEvent({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Hm :: nej" } }),
        claudeEvent({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Waran :: Ett läkemedel.\n" } }),
        claudeEvent({ type: "message_delta", delta: { stop_reason: "end_turn" } }),
        claudeEvent({ type: "message_stop" }),
      ]),
    );
    const result = await createProviderModel({ fetch }).explain(claude, KEY, "Waran 5 mg.", signal(), () => undefined);
    expect(result).toEqual({ ok: true, terms: [{ word: "Waran", explain: "Ett läkemedel." }] });
  });

  it("529, Anthropic's overloaded, is busy", async () => {
    const fetch = vi.fn<FakeFetch>(async () => Response.json({ type: "error", error: { type: "overloaded_error" } }, { status: 529 }));
    await expect(createProviderModel({ fetch }).explain(claude, KEY, "Anteckning", signal(), () => undefined)).resolves.toEqual({
      ok: false,
      failure: "busy",
    });
  });

  it("checks the key with an empty Messages request that carries no note", async () => {
    const fetch = vi.fn<FakeFetch>(async () => Response.json({ type: "error", error: { type: "invalid_request_error" } }, { status: 400 }));
    await expect(createProviderModel({ fetch }).checkKey(claude, KEY, signal())).resolves.toBe("works");
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(urlOf(input)).toBe("https://api.anthropic.com/v1/messages");
    expect(new Headers(init?.headers).get("x-api-key")).toBe(KEY);
    expect(bodyOf(fetch)).toEqual({ model: "claude-opus-5-5", messages: [], max_tokens: 1 });
  });
});

describe("explain with OpenAI", () => {
  const openai = providerOf("openai");

  // A reasoning model takes no temperature and reads its limit, thinking
  // included, from max_completion_tokens.
  it("sends a reasoning model's settings, not Berget's", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse(["data: [DONE]\n\n"]));
    await createProviderModel({ fetch }).explain(openai, KEY, "Pat med hypertoni.", signal(), () => undefined);
    expect(urlOf(fetch.mock.calls[0]?.[0])).toBe("https://api.openai.com/v1/chat/completions");
    expect(bodyOf(fetch)).toEqual({
      model: "gpt-6.2-sol",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: "Anteckning:\n\nPat med hypertoni." },
      ],
      reasoning_effort: "low",
      max_completion_tokens: 16000,
      stream: true,
    });
  });

  // OpenAI answers a wrong key on the chat endpoint without CORS headers, so the
  // browser cannot read it; its model list answers a wrong key readably.
  it("checks the key with a GET of its model list", async () => {
    const fetch = vi.fn<FakeFetch>(async () => Response.json({ data: [] }));
    await expect(createProviderModel({ fetch }).checkKey(openai, KEY, signal())).resolves.toBe("works");
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(urlOf(input)).toBe("https://api.openai.com/v1/models");
    expect(init?.method).toBe("GET");
    expect(init?.body).toBeUndefined();
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${KEY}`);
  });

  it("a 401 on the model list is a wrong key", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response("", { status: 401 }));
    await expect(createProviderModel({ fetch }).checkKey(openai, KEY, signal())).resolves.toBe("wrong");
  });

  it("a reading the browser cannot read is a dead key when the key check says wrong", async () => {
    const fetch = vi.fn<FakeFetch>(async (input) => {
      if (urlOf(input).endsWith("/v1/models")) return new Response("", { status: 401 });
      throw new TypeError("Failed to fetch");
    });
    await expect(createProviderModel({ fetch }).explain(openai, KEY, "Anteckning", signal(), () => undefined)).resolves.toEqual({
      ok: false,
      failure: "key",
    });
  });

  it("a reading the browser cannot read is down when the key still works", async () => {
    const fetch = vi.fn<FakeFetch>(async (input) => {
      if (urlOf(input).endsWith("/v1/models")) return Response.json({ data: [] });
      throw new TypeError("Failed to fetch");
    });
    await expect(createProviderModel({ fetch }).explain(openai, KEY, "Anteckning", signal(), () => undefined)).resolves.toEqual({
      ok: false,
      failure: "down",
    });
  });
});

describe("explain with Mistral", () => {
  const mistral = providerOf("mistral");

  it("posts to the EU address with low reasoning and no temperature", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse(["data: [DONE]\n\n"]));
    await createProviderModel({ fetch }).explain(mistral, KEY, "Pat med hypertoni.", signal(), () => undefined);
    expect(urlOf(fetch.mock.calls[0]?.[0])).toBe("https://api.eu.mistral.ai/v1/chat/completions");
    expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe(`Bearer ${KEY}`);
    const body = bodyOf(fetch);
    expect(body.model).toBe("mistral-large-4-0");
    expect(body.reasoning_effort).toBe("low");
    expect(body.max_tokens).toBe(16000);
    expect(body).not.toHaveProperty("temperature");
  });

  it("reads terms past the thinking chunks", async () => {
    const fetch = vi.fn<FakeFetch>(async () =>
      sse([
        `data: ${JSON.stringify({ choices: [{ delta: { content: [{ type: "thinking", thinking: [{ type: "text", text: "Hm :: nej\n" }] }] } }] })}\n\n`,
        `data: ${JSON.stringify({ choices: [{ delta: { content: [{ type: "text", text: "Waran :: Ett läkemedel.\n" }] } }] })}\n\n`,
        event("", "stop"),
        "data: [DONE]\n\n",
      ]),
    );
    const result = await createProviderModel({ fetch }).explain(mistral, KEY, "Waran 5 mg.", signal(), () => undefined);
    expect(result).toEqual({ ok: true, terms: [{ word: "Waran", explain: "Ett läkemedel." }] });
  });
});
