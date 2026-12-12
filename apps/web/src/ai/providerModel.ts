/**
 * The browser side of a reading with the person's own key. The note goes from
 * this browser straight to the provider, never through Paraeus. The key is sent
 * only to its own provider's origin: as a bearer, or as Anthropic's x-api-key.
 * Nothing from the answer is stored, and a failure carries no response text.
 */
import type { AiTerm } from "@paraeus/core";
import { finishedLines } from "../../api/_lib/sse";
import { readTerms } from "./cloudModel";
import { SYSTEM_PROMPT } from "./localModel";
import { CLOUD_MAX_CHARS } from "./offer";
import type { Provider } from "./providers";

export type ProviderFailure = "key" | "credit" | "busy" | "too-long" | "down";
export type ProviderResult = { ok: true; terms: AiTerm[] } | { ok: false; failure: ProviderFailure };
export type KeyCheck = "works" | "wrong" | "unreachable";

export type ProviderModel = {
  checkKey(provider: Provider, key: string, signal: AbortSignal): Promise<KeyCheck>;
  explain(
    provider: Provider,
    key: string,
    text: string,
    signal: AbortSignal,
    onTerms: (soFar: AiTerm[]) => void,
  ): Promise<ProviderResult>;
};

// The Messages API version that refuses temperature, top_p and top_k on every
// model. Sent by raw fetch: the app takes no SDK.
const ANTHROPIC_VERSION = "2026-10-21";

// The key goes where its service reads it. Anthropic lets a browser call it
// only with its direct-access header, and answers a wrong key readably then.
const headersFor = (provider: Provider, key: string, stream: boolean): Record<string, string> => {
  const accept: Record<string, string> = stream ? { Accept: "text/event-stream" } : {};
  return provider.api === "messages"
    ? {
        "Content-Type": "application/json",
        ...accept,
        "x-api-key": key,
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-dangerous-direct-browser-access": "true",
      }
    : { "Content-Type": "application/json", ...accept, Authorization: `Bearer ${key}` };
};

const readingBody = (provider: Provider, text: string): string => {
  const note = `Anteckning:\n\n${text}`;
  const request =
    provider.api === "messages"
      ? { model: provider.model, system: SYSTEM_PROMPT, messages: [{ role: "user", content: note }] }
      : {
          model: provider.model,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: note },
          ],
        };
  return JSON.stringify({ ...request, ...provider.settings, stream: true });
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isAbort = (error: unknown, signal: AbortSignal): boolean =>
  signal.aborted || (error instanceof Error && error.name === "AbortError");

// A 429 is either "too many right now" or "out of money". Only the error's code
// or type is read, and only to tell the two apart; the rest is never looked at.
const quotaRanOut = async (response: Response): Promise<boolean> => {
  try {
    const body: unknown = await response.json();
    const error = isRecord(body) ? body.error : undefined;
    if (!isRecord(error)) {
      return false;
    }
    return error.code === "insufficient_quota" || error.type === "insufficient_quota";
  } catch {
    return false;
  }
};

const failureFor = async (response: Response): Promise<ProviderFailure> => {
  if (response.status === 401 || response.status === 403) {
    await response.body?.cancel().catch(() => undefined);
    return "key";
  }
  if (response.status === 402) {
    await response.body?.cancel().catch(() => undefined);
    return "credit";
  }
  if (response.status === 429) {
    return (await quotaRanOut(response)) ? "credit" : "busy";
  }
  // Anthropic's "overloaded".
  if (response.status === 529) {
    await response.body?.cancel().catch(() => undefined);
    return "busy";
  }
  await response.body?.cancel().catch(() => undefined);
  return "down";
};

// Counts what arrives, so an empty answer is told apart from one with no hard words.
const counted = (body: ReadableStream<Uint8Array>): { stream: ReadableStream<Uint8Array>; bytes: () => number } => {
  let bytes = 0;
  const stream = body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller): void {
        bytes += chunk.byteLength;
        controller.enqueue(chunk);
      },
    }),
  );
  return { stream, bytes: () => bytes };
};

export const createProviderModel = (options: { fetch: typeof fetch }): ProviderModel => {
  // Called as a plain function: a browser's fetch throws "Illegal invocation"
  // when it is called as a method of any object other than the window.
  const send = options.fetch;

  // A request with no messages: the service checks the key first and then
  // refuses the empty request before doing any work. It carries no note. (A
  // model list proves nothing at Berget, which shows its list to anyone; at
  // OpenAI it needs the key, and a browser can read its refusal there.)
  const checkKey = async (provider: Provider, key: string, signal: AbortSignal): Promise<KeyCheck> => {
    try {
      const response =
        provider.checkPath === null
          ? await send(`${provider.origin}${provider.chatPath}`, {
              method: "POST",
              headers: headersFor(provider, key, false),
              body: JSON.stringify({ model: provider.model, messages: [], max_tokens: 1 }),
              signal,
            })
          : await send(`${provider.origin}${provider.checkPath}`, {
              method: "GET",
              headers: { Authorization: `Bearer ${key}` },
              signal,
            });
      await response.body?.cancel().catch(() => undefined);
      if (response.status === 401 || response.status === 403) return "wrong";
      // Past the key check: refused as empty, or out of money, means the key is right.
      if (response.status === 200 || response.status === 400 || response.status === 402 || response.status === 422) return "works";
      return "unreachable";
    } catch (error) {
      if (isAbort(error, signal)) {
        throw error;
      }
      return "unreachable";
    }
  };

  // A request the browser could not read at all. OpenAI refuses a dead key on
  // its chat endpoint without CORS headers, which looks the same as a broken
  // network; the key check can tell the two apart.
  const unreadable = async (provider: Provider, key: string, signal: AbortSignal): Promise<ProviderFailure> =>
    (await checkKey(provider, key, signal)) === "wrong" ? "key" : "down";

  const explain = async (
    provider: Provider,
    key: string,
    text: string,
    signal: AbortSignal,
    onTerms: (soFar: AiTerm[]) => void,
  ): Promise<ProviderResult> => {
    if (text.length > CLOUD_MAX_CHARS) {
      return { ok: false, failure: "too-long" };
    }
    let response: Response;
    try {
      response = await send(`${provider.origin}${provider.chatPath}`, {
        method: "POST",
        headers: headersFor(provider, key, true),
        body: readingBody(provider, text),
        signal,
      });
    } catch (error) {
      if (isAbort(error, signal)) {
        throw error;
      }
      return { ok: false, failure: await unreadable(provider, key, signal) };
    }
    try {
      if (response.status !== 200) {
        return { ok: false, failure: await failureFor(response) };
      }
      const type = response.headers.get("Content-Type") ?? "";
      if (response.body === null || !type.includes("text/event-stream")) {
        await response.body?.cancel().catch(() => undefined);
        return { ok: false, failure: "down" };
      }
      const body = counted(response.body);
      const terms = await readTerms(finishedLines(body.stream), signal, onTerms);
      if (body.bytes() === 0) {
        return { ok: false, failure: "down" };
      }
      return { ok: true, terms };
    } catch (error) {
      if (isAbort(error, signal)) {
        throw error;
      }
      return { ok: false, failure: "down" };
    }
  };

  return { checkKey, explain };
};

export const providerModel: ProviderModel = createProviderModel({
  // Looked up when called, so importing this module touches no browser global.
  fetch: (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init),
});
