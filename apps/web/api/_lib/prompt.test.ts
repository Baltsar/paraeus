import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT } from "../../src/ai/localModel";
import { EXPLAIN_PROMPT } from "./prompt.js";

describe("EXPLAIN_PROMPT", () => {
  it("is the local model's system prompt, word for word", () => {
    expect(EXPLAIN_PROMPT).toBe(SYSTEM_PROMPT);
  });
});
