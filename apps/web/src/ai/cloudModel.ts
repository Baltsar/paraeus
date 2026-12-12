/**
 * The browser side of an online reading. It posts one note to our own function
 * and reports each finished "ORD :: FÖRKLARING" line as it arrives. Nothing
 * from the answer is stored here, and a failure carries no response text.
 */
import { parseModelLines, type AiTerm } from "@paraeus/core";
import { currentInvite, INVITE_HEADER } from "../online/invite";
import { splitFinished } from "./stream";

export const CLOUD_EXPLAIN_PATH = "/api/explain";
export { INVITE_HEADER };

export type CloudFailure = "invite" | "paused" | "limited" | "too-long" | "down";

export type CloudResult = { ok: true; terms: AiTerm[] } | { ok: false; failure: CloudFailure };

export type CloudModel = {
  explain(text: string, signal: AbortSignal, onTerms: (soFar: AiTerm[]) => void): Promise<CloudResult>;
};

const failureForStatus = (status: number): CloudFailure | null => {
  if (status === 200) return null;
  if (status === 403) return "invite";
  if (status === 413) return "too-long";
  if (status === 429) return "limited";
  if (status === 503) return "paused";
  return "down";
};

const abortError = (): DOMException => new DOMException("aborted", "AbortError");

const isAbort = (error: unknown, signal: AbortSignal): boolean =>
  signal.aborted || (error instanceof Error && error.name === "AbortError");

// A line without a closing newline was cut off. It is not an answer, same as a
// local reply stopped mid-sentence.
export const readTerms = async (
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onTerms: (soFar: AiTerm[]) => void,
): Promise<AiTerm[]> => {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  const finished: string[] = [];

  while (true) {
    if (signal.aborted) {
      throw abortError();
    }
    const { done, value } = await reader.read();
    if (signal.aborted) {
      throw abortError();
    }
    if (done) {
      // Leftover bytes are a character split at the end of the unfinished tail.
      // That tail has no newline, so both are dropped.
      decoder.decode();
      break;
    }
    pending += decoder.decode(value, { stream: true });
    const split = splitFinished(pending);
    pending = split.rest;
    if (split.finished.length === 0) {
      continue;
    }
    finished.push(...split.finished);
    if (signal.aborted) {
      throw abortError();
    }
    onTerms(parseModelLines(finished.join("\n")));
  }

  return parseModelLines(finished.join("\n"));
};

export const createCloudModel = (options: {
  url: string;
  invite: () => string | null;
  fetch: typeof fetch;
}): CloudModel => {
  // Called as a plain function: a browser's fetch throws "Illegal invocation"
  // when it is called as a method of any object other than the window.
  const send = options.fetch;

  const explain = async (
    text: string,
    signal: AbortSignal,
    onTerms: (soFar: AiTerm[]) => void,
  ): Promise<CloudResult> => {
    // No token, no request. The note must not leave the browser.
    const token = options.invite();
    if (token === null) {
      return { ok: false, failure: "invite" };
    }

    try {
      if (signal.aborted) {
        throw abortError();
      }
      const response = await send(options.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [INVITE_HEADER]: token,
        },
        body: JSON.stringify({ text }),
        signal,
      });
      if (signal.aborted) {
        throw abortError();
      }
      // The body of an error is the note's echo. It is never read.
      const failure = failureForStatus(response.status);
      if (failure !== null) {
        return { ok: false, failure };
      }
      const body = response.body;
      if (body === null) {
        return { ok: false, failure: "down" };
      }
      const terms = await readTerms(body, signal, onTerms);
      return { ok: true, terms };
    } catch (error) {
      if (isAbort(error, signal)) {
        throw error;
      }
      return { ok: false, failure: "down" };
    }
  };

  return { explain };
};

export const cloudModel: CloudModel = createCloudModel({
  url: CLOUD_EXPLAIN_PATH,
  // Read on every request, never once at import, so a link opened later still works.
  invite: currentInvite,
  // Looked up when called, so importing this module touches no browser global.
  fetch: (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init),
});
