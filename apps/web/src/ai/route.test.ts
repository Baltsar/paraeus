import { describe, expect, it, vi } from "vitest";
import { EMPTY_SETTINGS } from "../storage/settingsStore";
import { askOnArrival, cleanKey, keyForAnotherService, nextSheet, takeAskOnArrival } from "./route";

describe("nextSheet", () => {
  it("no route asks for a choice", () => {
    expect(nextSheet(EMPTY_SETTINGS, "t")).toBe("choice");
  });

  it("the test route without an invite asks again", () => {
    expect(nextSheet({ route: { kind: "test" }, keys: {} }, null)).toBe("choice");
  });

  it("an own route without its key asks again", () => {
    expect(nextSheet({ route: { kind: "own", provider: "berget" }, keys: {} }, "t")).toBe("choice");
  });

  // Every id is in the table today, so the table is shown here without OpenAI,
  // as it would be after OpenAI left it.
  it("an own route for a provider no longer in the table asks again", async () => {
    vi.resetModules();
    vi.doMock("./providers", async (importOriginal) => {
      const real = await importOriginal<typeof import("./providers")>();
      const left = real.PROVIDERS.filter((provider) => provider.id !== "openai");
      return { ...real, PROVIDERS: left, providerById: (id: string) => left.find((provider) => provider.id === id) };
    });
    const { nextSheet: withoutOpenAi } = await import("./route");
    expect(withoutOpenAi({ route: { kind: "own", provider: "openai" }, keys: { openai: "k" } }, "t")).toBe("choice");
    vi.doUnmock("./providers");
    vi.resetModules();
  });

  it("a ready route goes straight to the yes", () => {
    expect(nextSheet({ route: { kind: "own", provider: "berget" }, keys: { berget: "k" } }, null)).toBe("consent");
    expect(nextSheet({ route: { kind: "test" }, keys: {} }, "t")).toBe("consent");
  });
});

describe("cleanKey", () => {
  it("trims around and refuses inside", () => {
    expect(cleanKey("  sk-a1\n")).toBe("sk-a1");
    expect(cleanKey("sk a1")).toBeNull();
    expect(cleanKey("  ")).toBeNull();
  });
});

describe("ask on arrival", () => {
  it("fires once for that note", () => {
    askOnArrival("aaaaaaaaaaaaaaaa");
    expect(takeAskOnArrival("bbbbbbbbbbbbbbbb")).toBe(false);
    expect(takeAskOnArrival("aaaaaaaaaaaaaaaa")).toBe(true);
    expect(takeAskOnArrival("aaaaaaaaaaaaaaaa")).toBe(false);
  });
});

describe("keyForAnotherService", () => {
  it("a key that is plainly another service's is not sent to Berget", () => {
    for (const key of ["sk-proj-abc123", "sk-abc123", "sk-ant-api03-abc", "sk-or-v1-abc", "AIzaSyAbc", "gsk_abc", "xai-abc"]) {
      expect(keyForAnotherService(key, "berget")).toBe(true);
    }
  });

  it("Berget's own keys and keys with no known prefix are tried", () => {
    expect(keyForAnotherService("sk_ber_abc123", "berget")).toBe(false);
    expect(keyForAnotherService("k-test", "berget")).toBe(false);
  });

  it("a key is not foreign to the service that issued it", () => {
    expect(keyForAnotherService("sk-proj-abc123", "openai")).toBe(false);
    expect(keyForAnotherService("sk-ant-api03-abc", "anthropic")).toBe(false);
  });

  it("an OpenAI key is never sent to Claude or Mistral, and a Claude key never to OpenAI", () => {
    expect(keyForAnotherService("sk-proj-abc123", "anthropic")).toBe(true);
    expect(keyForAnotherService("sk-proj-abc123", "mistral")).toBe(true);
    expect(keyForAnotherService("sk-ant-api03-abc", "openai")).toBe(true);
    expect(keyForAnotherService("sk-ant-api03-abc", "mistral")).toBe(true);
  });

  it("a Mistral key, which has no prefix, is tried", () => {
    expect(keyForAnotherService("aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY", "mistral")).toBe(false);
  });
});
