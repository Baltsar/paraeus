// The eval imports this module under Node types alone, so it brings the typing of
// import.meta.env with it.
/// <reference types="vite/client" />
/**
 * The only code that talks to a language model on this computer. It sends a
 * note to llama-server on the loopback address and nothing else, and only in a
 * build made with PARAEUS_BUILD=local, whose CSP lets this one address through.
 */
import { parseModelLines, type AiTerm } from "@paraeus/core";
import { buildKind } from "../build";

export const LOCAL_MODEL_URL = "http://127.0.0.1:8099";

export type LocalModel = {
  isUp(signal?: AbortSignal): Promise<boolean>;
  explain(text: string, signal?: AbortSignal): Promise<AiTerm[]>;
};

const HEALTH_TIMEOUT_MS = 1000;
const TEMPERATURE = 0;
const MAX_TOKENS = 2500;

// Measured with Gemma on 2026-12-01. A changed word changes what the model says,
// so this stays verbatim until a new measurement replaces it.
export const SYSTEM_PROMPT = [
  "Du förklarar svåra ord i en svensk journalanteckning för en vuxen utan medicinsk utbildning.",
  "Skriv en rad per ord, i exakt detta format och inget annat:",
  "ORD :: FÖRKLARING",
  "Regler:",
  "- ORD är ett enda ord, en förkortning eller en fras på högst tre ord, kopierat exakt ur texten. Ta aldrig med siffror, värden eller hela meningar.",
  "- Ta med varje ord som personen troligen inte förstår: medicinska ord, läkemedel, förkortningar, prover, undersökningar. Var fullständig.",
  "- FÖRKLARING är EN mening på högst 160 tecken om vad ordet betyder i allmänhet. Inte vad det betyder för just den här patienten.",
  "- Skriv aldrig om något är normalt, farligt, ofarligt, allvarligt eller en risk. Ge inga råd.",
  "- Hitta inte på. Om du inte är säker på vad ordet betyder, hoppa över det.",
].join("\n");

const NOT_BUILT = "This build has no local model. Build it with PARAEUS_BUILD=local.";

type ChatAnswer = { content: string; truncated: boolean };

// The answer is read field by field, because a server on the loopback address is
// still outside the app and may send anything.
const readAnswer = (body: unknown): ChatAnswer | null => {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const choices = (body as { choices?: unknown }).choices;
  const first: unknown = Array.isArray(choices) ? choices[0] : undefined;
  if (typeof first !== "object" || first === null) {
    return null;
  }
  const { message, finish_reason: finishReason } = first as { message?: unknown; finish_reason?: unknown };
  if (typeof message !== "object" || message === null) {
    return null;
  }
  const content = (message as { content?: unknown }).content;
  return typeof content === "string" ? { content, truncated: finishReason === "length" } : null;
};

// A model stopped by max_tokens may end mid-explanation; only lines it finished are kept.
const finishedLines = ({ content, truncated }: ChatAnswer): string =>
  truncated ? content.slice(0, Math.max(0, content.lastIndexOf("\n"))) : content;

export const createLocalModel = (options: { url: string; enabled: boolean; fetch: typeof fetch }): LocalModel => {
  const base = options.url.replace(/\/+$/u, "");
  // Called as a plain function: a browser's fetch throws "Illegal invocation"
  // when it is called as a method of any object other than the window.
  const send = options.fetch;

  const isUp = async (signal?: AbortSignal): Promise<boolean> => {
    if (!options.enabled) {
      throw new Error(NOT_BUILT);
    }
    if (signal?.aborted) {
      return false;
    }
    // An own timer rather than AbortSignal.timeout: it is cleared the moment the
    // answer is in, it can be combined with the caller's signal, and tests can drive it.
    const controller = new AbortController();
    const stop = (): void => controller.abort();
    const timer = setTimeout(stop, HEALTH_TIMEOUT_MS);
    signal?.addEventListener("abort", stop, { once: true });
    try {
      const response = await send(`${base}/health`, { method: "GET", signal: controller.signal });
      // llama-server answers 503 while it is still loading the model.
      return response.status === 200;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
    }
  };

  const explain = async (text: string, signal?: AbortSignal): Promise<AiTerm[]> => {
    if (!options.enabled) {
      throw new Error(NOT_BUILT);
    }
    const response = await send(`${base}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Anteckning:\n\n${text}` },
        ],
        temperature: TEMPERATURE,
        max_tokens: MAX_TOKENS,
      }),
      signal,
    });
    // No message below quotes the server: what it sends back is made from the note.
    if (response.status !== 200) {
      throw new Error(`The local model answered with status ${response.status}.`);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }
      // A JSON parse error quotes the start of the text, so it is replaced.
      throw new Error("The local model's answer is not JSON.");
    }
    const chat = readAnswer(body);
    if (chat === null) {
      throw new Error("The local model's answer has no message text.");
    }
    return parseModelLines(finishedLines(chat));
  };

  return { isUp, explain };
};

// Only the local build may talk to a model on this computer.
export const localModelBuilt: boolean = buildKind === "local";

export const localModel: LocalModel = createLocalModel({
  url: LOCAL_MODEL_URL,
  enabled: localModelBuilt,
  // Looked up when called, so importing this module touches no browser global.
  fetch: (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init),
});
