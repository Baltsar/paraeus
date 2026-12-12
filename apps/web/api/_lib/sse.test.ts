import { describe, expect, it, vi } from "vitest";
import { finishedLines } from "./sse.js";

const event = (content: string, finish: string | null = null): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: finish }] })}\n\n`;
const DONE = "data: [DONE]\n\n";

const streamOf = (chunks: string[], failAfter = false): ReadableStream<Uint8Array> => {
  const encoder = new TextEncoder();
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller): void {
      if (index < chunks.length) {
        controller.enqueue(encoder.encode(chunks[index] ?? ""));
        index += 1;
        return;
      }
      if (failAfter) {
        controller.error(new Error("connection reset"));
        return;
      }
      controller.close();
    },
  });
};

const readAll = async (stream: ReadableStream<Uint8Array>): Promise<string> =>
  new Response(stream).text().catch(() => "");

describe("finishedLines", () => {
  it("keeps a last line without a newline when the model said stop", async () => {
    const out = await readAll(finishedLines(streamOf([event("A :: B", "stop") + DONE])));
    expect(out).toBe("A :: B\n");
  });

  it("drops a last line without a newline after max_tokens", async () => {
    const out = await readAll(finishedLines(streamOf([event("A :: B", "length") + DONE])));
    expect(out).toBe("");
  });

  it("calls onBroken when the upstream errors and keeps the lines already sent", async () => {
    const onBroken = vi.fn();
    const out = await readAll(finishedLines(streamOf([event("Waran :: Ett läkemedel.\nHalv")], true), onBroken));
    expect(onBroken).toHaveBeenCalledTimes(1);
    expect(out).toBe("Waran :: Ett läkemedel.\n");
  });
});

// Anthropic's Messages stream: named events, the answer in text_delta, thinking
// in its own block, end_turn when the model ended on its own, message_stop last.
const claude = (data: Record<string, unknown>): string => `event: ${String(data.type)}\ndata: ${JSON.stringify(data)}\n\n`;
const claudeText = (text: string): string => claude({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text } });
const claudeEnd = (reason: string): string => claude({ type: "message_delta", delta: { stop_reason: reason }, usage: { output_tokens: 9 } });
const CLAUDE_STOP = claude({ type: "message_stop" });

describe("finishedLines with Claude's stream", () => {
  it("lets out only the answer's text, not its thinking", async () => {
    const out = await readAll(
      finishedLines(
        streamOf([
          claude({ type: "message_start", message: { id: "m", content: [] } }),
          claude({ type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } }),
          claude({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Hypertoni :: tänker" } }),
          claude({ type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "abc" } }),
          claude({ type: "content_block_stop", index: 0 }),
          claude({ type: "ping" }),
          claudeText("Waran :: Ett lä"),
          claudeText("kemedel.\nEKG :: Hjärtats"),
          claudeText(" signaler."),
          claudeEnd("end_turn"),
          CLAUDE_STOP,
        ]),
      ),
    );
    expect(out).toBe("Waran :: Ett läkemedel.\nEKG :: Hjärtats signaler.\n");
  });

  it("drops a last line without a newline when the answer hit max_tokens", async () => {
    const out = await readAll(finishedLines(streamOf([claudeText("Waran :: Ett läkemedel.\nEKG :: Hjär"), claudeEnd("max_tokens"), CLAUDE_STOP])));
    expect(out).toBe("Waran :: Ett läkemedel.\n");
  });

  it("drops a last line when the stream ends with an error event", async () => {
    const out = await readAll(
      finishedLines(streamOf([claudeText("Waran :: Ett läkemedel.\nEKG :: Hjär"), claude({ type: "error", error: { type: "overloaded_error" } })])),
    );
    expect(out).toBe("Waran :: Ett läkemedel.\n");
  });
});

// Mistral's reasoning models send content as a list while they think, then a
// list with the last thinking and the first text, then plain strings.
const mistral = (content: unknown, finish: string | null = null): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: finish }] })}\n\n`;

describe("finishedLines with Mistral's reasoning stream", () => {
  it("skips the thinking chunks and keeps the text", async () => {
    const out = await readAll(
      finishedLines(
        streamOf([
          mistral([{ type: "thinking", thinking: [{ type: "text", text: "Ordet Hypertoni :: betyder" }] }]),
          mistral([
            { type: "thinking", thinking: [{ type: "text", text: " något." }] },
            { type: "text", text: "Waran :: Ett lä" },
          ]),
          mistral("kemedel.\n"),
          mistral("EKG :: Hjärtats signaler.", "stop"),
          DONE,
        ]),
      ),
    );
    expect(out).toBe("Waran :: Ett läkemedel.\nEKG :: Hjärtats signaler.\n");
  });
});
