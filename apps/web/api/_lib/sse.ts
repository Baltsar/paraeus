/**
 * Reads a provider's chat stream and lets out only finished
 * "ORD :: FÖRKLARING" lines. It reads OpenAI-style chat chunks, which Berget
 * and Mistral send too, and Anthropic's Messages events. Pure: no Node imports,
 * so the browser shares it with the function (the online build's own key path
 * calls providers directly).
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// `stopped` is true once the stream says the model ended on its own
// (finish_reason "stop", or Anthropic's stop_reason "end_turn"). Only then is a
// last line without a newline whole.
export type SseRead = { deltas: string[]; done: boolean; rest: string; stopped: boolean };

const EVENT_END = /\r?\n\r?\n/u;
const LINE_END = /\r?\n/u;

// What one event adds: text of the answer, whether the model ended on its own,
// whether the stream is over.
type EventRead = { content: string; stopped: boolean; done: boolean };

// A reasoning model at Mistral sends content as a list while it thinks. Only
// "text" chunks are the answer; a "thinking" chunk is never let out.
const textOf = (content: unknown): string => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((chunk) => (isRecord(chunk) && chunk.type === "text" && typeof chunk.text === "string" ? chunk.text : "")).join("");
};

const chatEvent = (choices: unknown[]): EventRead | null => {
  const first: unknown = choices[0];
  if (!isRecord(first)) {
    return null;
  }
  return {
    content: isRecord(first.delta) ? textOf(first.delta.content) : "",
    stopped: first.finish_reason === "stop",
    done: false,
  };
};

// Anthropic: the answer arrives as text_delta. Thinking comes in its own block,
// as thinking_delta, and is never let out. message_stop ends the stream.
const messagesEvent = (event: Record<string, unknown>): EventRead | null => {
  const delta = isRecord(event.delta) ? event.delta : null;
  if (event.type === "content_block_delta") {
    const text = delta !== null && delta.type === "text_delta" && typeof delta.text === "string" ? delta.text : "";
    return { content: text, stopped: false, done: false };
  }
  if (event.type === "message_delta") {
    return { content: "", stopped: delta !== null && delta.stop_reason === "end_turn", done: false };
  }
  if (event.type === "message_stop") {
    return { content: "", stopped: false, done: true };
  }
  return null;
};

// Read field by field: the provider is outside the app and may send anything.
const readEvent = (data: string): EventRead | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }
  if (Array.isArray(parsed.choices)) {
    return chatEvent(parsed.choices);
  }
  return typeof parsed.type === "string" ? messagesEvent(parsed) : null;
};

// Reads the finished server-sent events in `buffer`: each event is `data:`
// lines ended by a blank line (an `event:` line is not needed and not read).
// The stream ends with `data: [DONE]` or Anthropic's message_stop. An event
// still on its way is returned in `rest`.
export const sseDeltas = (buffer: string): SseRead => {
  const events = buffer.split(EVENT_END);
  const rest = events.pop() ?? "";
  const deltas: string[] = [];
  let stopped = false;
  for (const event of events) {
    const data = event
      .split(LINE_END)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice("data:".length).replace(/^ /u, ""))
      .join("\n");
    if (data === "") {
      continue;
    }
    if (data === "[DONE]") {
      return { deltas, done: true, rest: "", stopped };
    }
    const read = readEvent(data);
    if (read === null) {
      continue;
    }
    if (read.content !== "") {
      deltas.push(read.content);
    }
    if (read.stopped) {
      stopped = true;
    }
    if (read.done) {
      return { deltas, done: true, rest: "", stopped };
    }
  }
  return { deltas, done: false, rest, stopped };
};

// Re-chunks the provider's deltas into lines and lets a line out only once it has
// ended. A last line without a newline goes out only if the model said it
// stopped on its own; after max_tokens or a broken stream it is cut and dropped,
// as the local model does.
export const finishedLines = (
  upstream: ReadableStream<Uint8Array>,
  onBroken: () => void = () => undefined,
): ReadableStream<Uint8Array> => {
  const reader = upstream.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let events = "";
  let pending = "";
  let stopped = false;
  let over = false;

  const end = (controller: ReadableStreamDefaultController<Uint8Array>, keepLast: boolean): void => {
    over = true;
    if (keepLast && pending.trim() !== "") {
      controller.enqueue(encoder.encode(`${pending}\n`));
    }
    pending = "";
    controller.close();
    // Whatever the provider might still send after [DONE] is not read.
    reader.cancel().catch(() => undefined);
  };

  return new ReadableStream<Uint8Array>({
    // Reads until at least one line can go out or the answer is over, so that
    // every pull makes progress.
    async pull(controller): Promise<void> {
      while (!over) {
        const next = await reader.read().then(
          (result) => result,
          () => null,
        );
        if (over) {
          return;
        }
        if (next === null) {
          // The lines already sent are whole; the reader keeps them.
          onBroken();
          end(controller, false);
          return;
        }
        if (next.done) {
          end(controller, stopped);
          return;
        }
        events += decoder.decode(next.value, { stream: true });
        const read = sseDeltas(events);
        events = read.rest;
        stopped = stopped || read.stopped;
        pending += read.deltas.join("");
        const lines = pending.split(LINE_END);
        pending = lines.pop() ?? "";
        const out = lines.filter((line) => line.trim() !== "");
        if (out.length > 0) {
          controller.enqueue(encoder.encode(out.map((line) => `${line}\n`).join("")));
        }
        if (read.done) {
          end(controller, stopped);
          return;
        }
        if (out.length > 0) {
          return;
        }
      }
    },
    // A reader who leaves stops the request to the provider, so no tokens are spent
    // on an answer nobody reads.
    async cancel(): Promise<void> {
      over = true;
      await reader.cancel().catch(() => undefined);
    },
  });
};
