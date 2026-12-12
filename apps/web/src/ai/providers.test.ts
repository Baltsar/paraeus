import { describe, expect, it } from "vitest";
import { contentSecurityPolicyFor } from "../../vite.config";
import { PROVIDERS, providerById, providerOrigins, unmeasured, type Provider } from "./providers";

describe("the provider table", () => {
  it("every provider origin is https with no path", () => {
    for (const provider of PROVIDERS) {
      expect(provider.origin).toMatch(/^https:\/\/[a-z0-9.-]+$/u);
    }
  });

  it("finds a provider by id", () => {
    expect(providerById("berget")?.shortName).toBe("Berget");
  });

  it("the online CSP allows self and exactly the provider origins", () => {
    expect(contentSecurityPolicyFor("online")).toContain(`connect-src 'self' ${providerOrigins().join(" ")};`);
    expect(contentSecurityPolicyFor("online").match(/https?:\/\/[^\s;]+/gu)).toEqual(providerOrigins());
  });

  it("unmeasured lists providers without a measurement", () => {
    const berget = PROVIDERS[0];
    if (berget === undefined) {
      throw new Error("the table is empty");
    }
    const fixture: Provider[] = [
      { ...berget, measured: { wrongPer100: 3, date: "2026-12-08" } },
      { ...berget, id: "mistral", measured: null },
    ];
    expect(unmeasured(fixture)).toEqual(["mistral"]);
  });
});

describe("the services a person can use with their own key", () => {
  const byId = (id: Provider["id"]): Provider => {
    const provider = providerById(id);
    if (provider === undefined) throw new Error(`${id} is missing`);
    return provider;
  };

  it("are Berget, Mistral, OpenAI and Claude, in that order", () => {
    expect(PROVIDERS.map((provider) => provider.id)).toEqual(["berget", "mistral", "openai", "anthropic"]);
  });

  // Mistral's global address makes no promise about where it runs; its EU
  // address runs in the EU or EFTA (read 2026-12-11).
  it("Mistral is reached at its EU address, and only that is called EU", () => {
    expect(byId("mistral").origin).toBe("https://api.eu.mistral.ai");
    expect(byId("mistral").region).toBe("eu");
  });

  it("OpenAI and Claude are marked as outside the EU", () => {
    expect(byId("openai").region).toBe("outside");
    expect(byId("anthropic").region).toBe("outside");
  });

  it("every claim is dated, and a service that may train on the text says so", () => {
    for (const provider of PROVIDERS) {
      if (provider.claims.length > 0) expect(provider.checked).not.toBeNull();
    }
    expect(byId("mistral").caveat).toMatch(/träna/iu);
  });

  // The notice's "one to two in ten" was measured on Berget's model only.
  it("only Berget's model was in the earlier test", () => {
    expect(PROVIDERS.filter((provider) => provider.testedEarlier).map((provider) => provider.id)).toEqual(["berget"]);
  });
});
