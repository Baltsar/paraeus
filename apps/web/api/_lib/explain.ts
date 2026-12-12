/**
 * POST /api/explain: one note in, finished "ORD :: FÖRKLARING" lines out. The
 * note goes to Berget AI in Sweden and nowhere else. Nothing from the note or
 * the answer is stored or logged; a failure is logged as a status code only.
 */
import { isRecord, readJson, reply } from "./http.js";
import { hasInvite } from "./invite.js";
import { hashIp, type Limiter } from "./limits.js";
import { EXPLAIN_PROMPT } from "./prompt.js";
import { finishedLines } from "./sse.js";

export { sseDeltas, type SseRead } from "./sse.js";

export const MAX_TEXT = 8000;
export const EXPLAIN_PER_HOUR = 30;
export const BERGET_URL = "https://api.berget.ai/v1/chat/completions";
// The id Berget lists at GET /v1/models (checked 2026-12-03); none of its
// aliases is this name without the "google/" prefix.
export const BERGET_MODEL = "google/gemma-4-31B-it";

// The same settings as the model on the reviewer's own computer.
const TEMPERATURE = 0;
const MAX_TOKENS = 2500;

export type ExplainDeps = {
  env: Record<string, string | undefined>;
  fetch: typeof fetch;
  limiter: Limiter;
  now: () => number;
  ipOf: (request: Request) => string;
};

const logFailure = (what: string, status: number): void => {
  console.error(`explain: ${what} ${status}`);
};

const readText = async (request: Request): Promise<string | null> => {
  const body = await readJson(request);
  if (!isRecord(body)) {
    return null;
  }
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== "text") {
    return null;
  }
  const text = body.text;
  return typeof text === "string" && text.trim() !== "" ? text : null;
};

const explain = async (request: Request, deps: ExplainDeps): Promise<Response> => {
  // Decided before the body is read: without an invite the note is never looked at.
  if (!hasInvite(request, deps.env)) {
    return reply(403);
  }
  const text = await readText(request);
  if (text === null) {
    return reply(400);
  }
  if (text.length > MAX_TEXT) {
    return reply(413);
  }
  // Checked after the body, so a refused request does not use up a slot.
  if (!deps.limiter.allow(hashIp(deps.ipOf(request)), deps.now())) {
    return reply(429);
  }
  const key = deps.env.BERGET_API_KEY?.trim() ?? "";
  if (key === "") {
    return reply(503, "paused");
  }

  // Called as a plain function, never as a method of deps.
  const send = deps.fetch;
  let upstream: Response;
  try {
    upstream = await send(BERGET_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: BERGET_MODEL,
        messages: [
          { role: "system", content: EXPLAIN_PROMPT },
          { role: "user", content: `Anteckning:\n\n${text}` },
        ],
        temperature: TEMPERATURE,
        max_tokens: MAX_TOKENS,
        stream: true,
      }),
    });
  } catch {
    // The error may name the request; only our own status is logged.
    logFailure("Berget could not be reached, answered", 502);
    return reply(502);
  }

  if (upstream.status !== 200 || upstream.body === null) {
    // Berget's error text may quote the note, so it is never read.
    await upstream.body?.cancel().catch(() => undefined);
    logFailure("Berget answered", upstream.status);
    // 402 and 429 mean the spending limit set at Berget is reached: the day's cap.
    if (upstream.status === 402 || upstream.status === 429) {
      return reply(503, "paused");
    }
    return reply(502);
  }

  return new Response(
    finishedLines(upstream.body, () => logFailure("Berget broke off after", 200)),
    {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
};

export const handleExplain = async (request: Request, deps: ExplainDeps): Promise<Response> => {
  try {
    return await explain(request, deps);
  } catch {
    // An uncaught error would be logged by the platform with its message.
    logFailure("failed, answered", 500);
    return reply(500);
  }
};
