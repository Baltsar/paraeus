import { afterEach, describe, expect, it, vi } from "vitest";
import { BERGET_MODEL, BERGET_URL, MAX_TEXT, handleExplain, sseDeltas, type ExplainDeps } from "./explain.js";
import { INVITE_HEADER } from "./invite.js";
import { createLimiter, hashIp, type Limiter } from "./limits.js";
import { EXPLAIN_PROMPT } from "./prompt.js";

const KEY = "berget-test-key-5f2c9a7e1b3d4c6a8e0f";
const TOKEN = "stub-invite-0123456789abcdef0123456789abcdef";
const NOTE = "Pat med förmaksflimmer sedan i våras. Ordineras Waran, kontroll av PK-INR om sju dagar.";
const IP = "203.0.113.7";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

type FakeFetch = ExplainDeps["fetch"];

const event = (content: string | null, finish: string | null = null): string =>
  `data: ${JSON.stringify({
    id: "chatcmpl-1",
    object: "chat.completion.chunk",
    choices: [{ index: 0, delta: content === null ? {} : { content }, finish_reason: finish }],
  })}\n\n`;

const DONE = "data: [DONE]\n\n";

const streamOf = (parts: readonly Uint8Array[]): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });

// Cuts the bytes every `size` bytes, so events, JSON and characters are split mid-way.
const inPieces = (text: string, size: number): Uint8Array[] => {
  const bytes = encoder.encode(text);
  const pieces: Uint8Array[] = [];
  for (let start = 0; start < bytes.length; start += size) {
    pieces.push(bytes.slice(start, start + size));
  }
  return pieces;
};

const bergetAnswer = (body: ReadableStream<Uint8Array> | string, status = 200): Response =>
  new Response(body, { status, headers: { "Content-Type": status === 200 ? "text/event-stream" : "application/json" } });

const fakeFetch = (answer: () => Response | Promise<Response>) => vi.fn<FakeFetch>(async () => answer());

const ask = (body: string, token: string | null = TOKEN): Request =>
  new Request("https://paraeus.test/api/explain", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token === null ? {} : { [INVITE_HEADER]: token }),
    },
    body,
  });

const askNote = (text: string = NOTE): Request => ask(JSON.stringify({ text }));

const depsWith = (overrides: Partial<ExplainDeps> = {}): ExplainDeps => ({
  env: { BERGET_API_KEY: KEY, PARAEUS_INVITES: `${TOKEN},${"x".repeat(40)}` },
  fetch: fakeFetch(() => bergetAnswer(streamOf([encoder.encode(event("Waran :: Ett läkemedel.", "stop") + DONE)]))),
  limiter: createLimiter(30),
  now: () => 1_000_000,
  ipOf: () => IP,
  ...overrides,
});

const readChunks = async (response: Response): Promise<string[]> => {
  const body = response.body;
  if (body === null) {
    return [];
  }
  const reader = body.getReader();
  const chunks: string[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      return chunks;
    }
    chunks.push(decoder.decode(value));
  }
};

const sentBody = (fetch: ReturnType<typeof fakeFetch>): Record<string, unknown> => {
  const init = fetch.mock.calls[0]?.[1];
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sseDeltas", () => {
  it("returns the delta and done for a finished stream", () => {
    const result = sseDeltas(event("Waran :: Ett läkemedel.") + DONE);
    expect(result.deltas).toEqual(["Waran :: Ett läkemedel."]);
    expect(result.done).toBe(true);
  });

  it("keeps a partial event in rest", () => {
    const whole = event("Första");
    const partial = event("Andra").slice(0, 20);
    const result = sseDeltas(whole + partial);
    expect(result.deltas).toEqual(["Första"]);
    expect(result.done).toBe(false);
    expect(result.rest).toBe(partial);
    expect(sseDeltas(result.rest + event("Andra").slice(20)).deltas).toEqual(["Andra"]);
  });

  it("reads CRLF, data without a space, comments, a role-only chunk and empty choices", () => {
    const roleOnly = `data: ${JSON.stringify({ choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }] })}\r\n\r\n`;
    const noChoices = `data: ${JSON.stringify({ choices: [], usage: { total_tokens: 3 } })}\n\n`;
    const tight = `data:${JSON.stringify({ choices: [{ index: 0, delta: { content: "B" } }] })}\r\n\r\n`;
    const result = sseDeltas(`: keep-alive\n\n${roleOnly}${event("A")}${tight}${noChoices}data: not json\n\n`);
    expect(result.deltas).toEqual(["A", "B"]);
    expect(result.done).toBe(false);
    expect(result.rest).toBe("");
  });

  it("tells a natural stop from a cut", () => {
    expect(sseDeltas(event("A", "stop")).stopped).toBe(true);
    expect(sseDeltas(event("A", "length")).stopped).toBe(false);
    expect(sseDeltas(event("A") + DONE).stopped).toBe(false);
  });
});

describe("handleExplain refuses", () => {
  it("403 without the invite header, before the body is read and without calling Berget", async () => {
    const deps = depsWith();
    const request = ask(JSON.stringify({ text: NOTE }), null);
    const response = await handleExplain(request, deps);
    expect(response.status).toBe(403);
    expect(request.bodyUsed).toBe(false);
    expect(deps.fetch).not.toHaveBeenCalled();
  });

  it("403 for an unlisted token and when no invite is set", async () => {
    const deps = depsWith();
    const unlisted = ask(JSON.stringify({ text: NOTE }), "y".repeat(40));
    expect((await handleExplain(unlisted, deps)).status).toBe(403);
    expect(unlisted.bodyUsed).toBe(false);
    const noInvites = depsWith({ env: { BERGET_API_KEY: KEY } });
    expect((await handleExplain(askNote(), noInvites)).status).toBe(403);
    expect(deps.fetch).not.toHaveBeenCalled();
    expect(noInvites.fetch).not.toHaveBeenCalled();
  });

  it("413 for a note over MAX_TEXT, without calling Berget", async () => {
    expect(MAX_TEXT).toBe(8000);
    const deps = depsWith();
    const response = await handleExplain(askNote("a".repeat(8001)), deps);
    expect(response.status).toBe(413);
    expect(deps.fetch).not.toHaveBeenCalled();
  });

  it("takes a note of exactly MAX_TEXT", async () => {
    const deps = depsWith();
    const response = await handleExplain(askNote("a".repeat(8000)), deps);
    expect(response.status).toBe(200);
    expect(deps.fetch).toHaveBeenCalledTimes(1);
  });

  it("400 for a body that is not JSON or not { text }", async () => {
    const bodies = [
      "not json",
      "",
      "null",
      "[]",
      JSON.stringify({}),
      JSON.stringify({ text: 12 }),
      JSON.stringify({ text: "   \n " }),
      JSON.stringify({ text: NOTE, extra: true }),
    ];
    for (const body of bodies) {
      const deps = depsWith();
      const response = await handleExplain(ask(body), deps);
      expect(response.status, body).toBe(400);
      expect(deps.fetch).not.toHaveBeenCalled();
    }
  });

  it("429 when the limiter refuses, keyed by the hashed address", async () => {
    const allow = vi.fn<Limiter["allow"]>(() => false);
    const deps = depsWith({ limiter: { allow } });
    const response = await handleExplain(askNote(), deps);
    expect(response.status).toBe(429);
    expect(deps.fetch).not.toHaveBeenCalled();
    expect(allow).toHaveBeenCalledWith(hashIp(IP), 1_000_000);
    expect(allow.mock.calls[0]?.[0]).not.toContain(IP);
  });

  it("503 paused without a key, without calling Berget", async () => {
    const deps = depsWith({ env: { PARAEUS_INVITES: TOKEN } });
    const response = await handleExplain(askNote(), deps);
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("paused");
    expect(deps.fetch).not.toHaveBeenCalled();
  });

  it("503 paused when Berget answers 402 or 429", async () => {
    for (const status of [402, 429]) {
      const deps = depsWith({ fetch: fakeFetch(() => bergetAnswer('{"error":"limit"}', status)) });
      const response = await handleExplain(askNote(), deps);
      expect(response.status).toBe(503);
      expect(await response.text()).toBe("paused");
    }
  });

  it("502 when Berget answers 500 or 401, or cannot be reached", async () => {
    for (const status of [500, 401]) {
      const deps = depsWith({ fetch: fakeFetch(() => bergetAnswer('{"error":"boom"}', status)) });
      expect((await handleExplain(askNote(), deps)).status).toBe(502);
    }
    const unreachable = depsWith({
      fetch: vi.fn<FakeFetch>(async () => {
        throw new TypeError("fetch failed");
      }),
    });
    expect((await handleExplain(askNote(), unreachable)).status).toBe(502);
  });
});

describe("handleExplain answers", () => {
  it("sends Berget the key, the model, the settings, the prompt and the note", async () => {
    const fetch = fakeFetch(() => bergetAnswer(streamOf([encoder.encode(event("Waran :: Ett läkemedel.", "stop") + DONE)])));
    await handleExplain(askNote(), depsWith({ fetch }));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe(BERGET_URL);
    expect(BERGET_URL).toBe("https://api.berget.ai/v1/chat/completions");
    const init = fetch.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe(`Bearer ${KEY}`);
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(sentBody(fetch)).toEqual({
      model: "google/gemma-4-31B-it",
      messages: [
        { role: "system", content: EXPLAIN_PROMPT },
        { role: "user", content: `Anteckning:\n\n${NOTE}` },
      ],
      temperature: 0,
      max_tokens: 2500,
      stream: true,
    });
    expect(BERGET_MODEL).toBe("google/gemma-4-31B-it");
  });

  it("streams plain text that no cache keeps", async () => {
    const response = await handleExplain(askNote(), depsWith());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("Waran :: Ett läkemedel.\n");
  });

  it("forwards only finished lines when deltas and bytes split them", async () => {
    const upstream =
      event(null) +
      event("Förmaks") +
      event("flimmer :: Hjärtat slår") +
      event(" oregelbundet.\nWaran :: Ett läkemedel") +
      event(" som gör att blodet ") +
      event("levrar sig långsammare.\r\n\nPK-INR :: Ett blodprov") +
      event(" som visar hur snabbt blodet levrar sig.", "stop") +
      DONE;
    const deps = depsWith({ fetch: fakeFetch(() => bergetAnswer(streamOf(inPieces(upstream, 7)))) });
    const chunks = await readChunks(await handleExplain(askNote(), deps));
    for (const chunk of chunks) {
      expect(chunk.endsWith("\n"), chunk).toBe(true);
    }
    expect(chunks.join("")).toBe(
      [
        "Förmaksflimmer :: Hjärtat slår oregelbundet.",
        "Waran :: Ett läkemedel som gör att blodet levrar sig långsammare.",
        "PK-INR :: Ett blodprov som visar hur snabbt blodet levrar sig.",
        "",
      ].join("\n"),
    );
  });

  it("keeps a character whose bytes arrive in two chunks", async () => {
    const bytes = encoder.encode(event("Förmaksflimmer :: Hjärtat slår oregelbundet.\n") + DONE);
    const split = bytes.indexOf(0xc3) + 1;
    const deps = depsWith({
      fetch: fakeFetch(() => bergetAnswer(streamOf([bytes.slice(0, split), bytes.slice(split)]))),
    });
    const response = await handleExplain(askNote(), deps);
    expect(await response.text()).toBe("Förmaksflimmer :: Hjärtat slår oregelbundet.\n");
  });

  it("drops the last line when the model was cut off or never said it stopped", async () => {
    for (const ending of [event(" som g", "length") + DONE, event(" som g") + DONE, event(" som g")]) {
      const upstream = event("Waran :: Ett läkemedel.\nPK-INR :: Ett blodprov") + ending;
      const deps = depsWith({ fetch: fakeFetch(() => bergetAnswer(streamOf(inPieces(upstream, 11)))) });
      const response = await handleExplain(askNote(), deps);
      expect(await response.text()).toBe("Waran :: Ett läkemedel.\n");
    }
  });

  it("closes with the finished lines when Berget breaks off mid-stream", async () => {
    let sent = false;
    const breaking = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (!sent) {
          sent = true;
          controller.enqueue(encoder.encode(event("Waran :: Ett läkemedel.\nPK-INR :: Ett")));
          return;
        }
        controller.error(new TypeError("terminated"));
      },
    });
    const deps = depsWith({ fetch: fakeFetch(() => bergetAnswer(breaking)) });
    const response = await handleExplain(askNote(), deps);
    expect(await response.text()).toBe("Waran :: Ett läkemedel.\n");
  });

  it("stops reading Berget when the reader goes away", async () => {
    let cancelled = false;
    let sent = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (!sent) {
          sent = true;
          controller.enqueue(encoder.encode(event("Waran :: Ett läkemedel.\n")));
        }
        // Nothing more comes until the stream is cancelled.
        return new Promise<void>(() => undefined);
      },
      cancel() {
        cancelled = true;
      },
    });
    const deps = depsWith({ fetch: fakeFetch(() => bergetAnswer(endless)) });
    const response = await handleExplain(askNote(), deps);
    const body = response.body;
    expect(body).not.toBeNull();
    const reader = (body as ReadableStream<Uint8Array>).getReader();
    const first = await reader.read();
    expect(decoder.decode(first.value)).toBe("Waran :: Ett läkemedel.\n");
    await reader.cancel();
    expect(cancelled).toBe(true);
  });
});

describe("handleExplain keeps secrets", () => {
  const scenarios = (): Array<{ name: string; deps: ExplainDeps; request: Request }> => [
    { name: "success", deps: depsWith(), request: askNote() },
    {
      name: "Berget echoes the key and the note",
      deps: depsWith({ fetch: fakeFetch(() => bergetAnswer(`{"error":"bad key ${KEY}","input":"${NOTE}"}`, 500)) }),
      request: askNote(),
    },
    {
      name: "Berget is paused",
      deps: depsWith({ fetch: fakeFetch(() => bergetAnswer(`{"error":"${KEY}"}`, 429)) }),
      request: askNote(),
    },
    {
      name: "Berget cannot be reached",
      deps: depsWith({
        fetch: vi.fn<FakeFetch>(async () => {
          throw new TypeError(`fetch failed for ${NOTE}`);
        }),
      }),
      request: askNote(),
    },
    {
      name: "Berget breaks off",
      deps: depsWith({
        fetch: fakeFetch(
          () =>
            new Response(
              new ReadableStream<Uint8Array>({
                start(controller) {
                  controller.enqueue(encoder.encode(event(`${NOTE}\n`)));
                  controller.error(new TypeError(`terminated ${NOTE}`));
                },
              }),
            ),
        ),
      }),
      request: askNote(),
    },
    // A JSON parse error quotes the start of its input when the input is not JSON at all.
    { name: "body is the bare note", deps: depsWith(), request: ask(NOTE) },
    { name: "body is broken JSON", deps: depsWith(), request: ask(`{"text": ${NOTE}}`) },
    { name: "note is too long", deps: depsWith(), request: askNote(NOTE.repeat(200)) },
    { name: "invite is wrong", deps: depsWith(), request: ask(JSON.stringify({ text: NOTE }), "z".repeat(40)) },
  ];

  it("puts the key in no response body or header", async () => {
    for (const { name, deps, request } of scenarios()) {
      const response = await handleExplain(request, deps);
      for (const [header, value] of response.headers) {
        expect(`${header}: ${value}`, name).not.toContain(KEY);
      }
      expect(await response.text(), name).not.toContain(KEY);
    }
  });

  it("logs no part of the note and not the key", async () => {
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const spies = methods.map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    for (const { deps, request } of scenarios()) {
      const response = await handleExplain(request, deps);
      await response.text();
    }
    const logged = spies.flatMap((spy) => spy.mock.calls.map((args) => args.map((arg) => String(arg)).join(" ")));
    // Every stretch of six characters of the note is looked for, so even a word
    // or a fragment of it in a log fails the test.
    const pieces = new Set<string>();
    for (let start = 0; start + 6 <= NOTE.length; start += 1) {
      pieces.add(NOTE.slice(start, start + 6));
    }
    for (const line of logged) {
      expect(line).not.toContain(KEY);
      for (const piece of pieces) {
        expect(line, `log line carries "${piece}"`).not.toContain(piece);
      }
    }
    // Failures are logged, as status codes, so the test above saw real lines.
    expect(logged.length).toBeGreaterThan(0);
  });
});
