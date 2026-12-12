import { importPasted, maskForCopy } from "@paraeus/core";
import { describe, expect, it, vi } from "vitest";
import { CLOUD_MAX_CHARS } from "../src/ai/offer";
import { pickModel } from "./pick";

type FakeFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const urlOf = (input: RequestInfo | URL | undefined): string => (input instanceof Request ? input.url : String(input));

const sse = (): Response =>
  new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: "Waran :: Ett läkemedel.\n" }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    { status: 200, headers: { "Content-Type": "text/event-stream" } },
  );

describe("mvp eval picks the provider model from the environment", () => {
  it("MVP_PROVIDER and MVP_KEY give the provider model, asked with the key", async () => {
    const fetch = vi.fn<FakeFetch>(async () => sse());
    const picked = pickModel({ MVP_PROVIDER: "berget", MVP_KEY: "k" }, fetch);
    expect(picked.name).toBe("Berget AI");
    await expect(picked.model.explain("Waran 5 mg.")).resolves.toEqual([{ word: "Waran", explain: "Ett läkemedel." }]);
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(urlOf(input)).toBe("https://api.berget.ai/v1/chat/completions");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer k");
  });

  it("no provider gives the local model", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response("", { status: 200 }));
    const picked = pickModel({}, fetch);
    expect(picked.name).toBe("the local model");
    await picked.model.isUp();
    expect(urlOf(fetch.mock.calls[0]?.[0]).startsWith("http://127.0.0.1:8099")).toBe(true);
  });

  it("a provider without a key is refused", () => {
    expect(() => pickModel({ MVP_PROVIDER: "berget" }, vi.fn<FakeFetch>())).toThrow("MVP_KEY is needed for berget");
  });

  it("a provider not in the table is refused", () => {
    expect(() => pickModel({ MVP_PROVIDER: "nobody", MVP_KEY: "k" }, vi.fn<FakeFetch>())).toThrow(
      "MVP_PROVIDER must be one of: berget",
    );
  });

  // Made up, in the shape of a copied 1177 note, with the made-up test personnummer.
  const NOTE = "Datum 3 november 2025, anteckningstyp Besöksanteckning, antecknad av Eva Lind\nPatient 19121212-1212 har värk i ländrygg.";

  it("a provider is given the masked text the app sends, the local model the note as it is", () => {
    const [document] = importPasted(NOTE, "note.txt");
    if (document === undefined) throw new Error("no document");
    const provider = pickModel({ MVP_PROVIDER: "berget", MVP_KEY: "k" }, vi.fn<FakeFetch>());
    expect(provider.input(document)).toBe(maskForCopy(document).text);
    expect(provider.input(document)).not.toContain("19121212-1212");
    expect(pickModel({}, vi.fn<FakeFetch>()).input(document)).toBe(document.text);
  });

  it("a note too long for the app's offer is not sent to a provider", () => {
    const [document] = importPasted(`${NOTE}\n${"Värk i ländrygg. ".repeat(Math.ceil(CLOUD_MAX_CHARS / 10))}`, "long.txt");
    if (document === undefined) throw new Error("no document");
    expect(pickModel({ MVP_PROVIDER: "berget", MVP_KEY: "k" }, vi.fn<FakeFetch>()).input(document)).toBeNull();
  });

  it("a busy provider is waited for instead of ending the run", async () => {
    const answers = [Response.json({ error: { code: "rate_limit" } }, { status: 429 }), sse()];
    const fetch = vi.fn<FakeFetch>(async () => answers.shift() ?? sse());
    const wait = vi.fn(async (): Promise<void> => undefined);
    const picked = pickModel({ MVP_PROVIDER: "berget", MVP_KEY: "k" }, fetch, wait);
    await expect(picked.model.explain("Waran 5 mg.")).resolves.toEqual([{ word: "Waran", explain: "Ett läkemedel." }]);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it("a provider still busy after the waits stops the run", async () => {
    const fetch = vi.fn<FakeFetch>(async () => Response.json({ error: { code: "rate_limit" } }, { status: 429 }));
    const picked = pickModel({ MVP_PROVIDER: "berget", MVP_KEY: "k" }, fetch, async () => undefined);
    await expect(picked.model.explain("Waran 5 mg.")).rejects.toThrow("Berget AI: busy");
  });

  it("a refused reading stops the run instead of counting as no words", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response("", { status: 401 }));
    const picked = pickModel({ MVP_PROVIDER: "berget", MVP_KEY: "k" }, fetch);
    await expect(picked.model.explain("Waran 5 mg.")).rejects.toThrow("Berget AI: key");
  });
});
