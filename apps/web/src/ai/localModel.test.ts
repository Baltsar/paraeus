import { spawnSync } from "node:child_process";
import { parseModelLines } from "@paraeus/core";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { contentSecurityPolicyFor } from "../../vite.config";
import { LOCAL_MODEL_URL, createLocalModel, localModel, localModelBuilt } from "./localModel";

// Copied by hand from the plan, as measured with Gemma on 2026-12-01. It is kept
// apart from the module on purpose: importing the module's constant would prove nothing.
const MEASURED_PROMPT = `Du förklarar svåra ord i en svensk journalanteckning för en vuxen utan medicinsk utbildning.
Skriv en rad per ord, i exakt detta format och inget annat:
ORD :: FÖRKLARING
Regler:
- ORD är ett enda ord, en förkortning eller en fras på högst tre ord, kopierat exakt ur texten. Ta aldrig med siffror, värden eller hela meningar.
- Ta med varje ord som personen troligen inte förstår: medicinska ord, läkemedel, förkortningar, prover, undersökningar. Var fullständig.
- FÖRKLARING är EN mening på högst 160 tecken om vad ordet betyder i allmänhet. Inte vad det betyder för just den här patienten.
- Skriv aldrig om något är normalt, farligt, ofarligt, allvarligt eller en risk. Ge inga råd.
- Hitta inte på. Om du inte är säker på vad ordet betyder, hoppa över det.`;

// Today's CSP, byte for byte, as the normal build has shipped it since the web v1 spec.
const NORMAL_CSP =
  "default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self'; font-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

type FakeFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const answer = (content: string, finishReason = "stop"): Response =>
  new Response(
    JSON.stringify({
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: finishReason }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

// Rejects the way a browser's fetch does when its signal aborts, and never settles otherwise.
const hangingFetch = (): Mock<FakeFetch> =>
  vi.fn<FakeFetch>(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }),
  );

const modelWith = (fetch: FakeFetch, enabled = true) =>
  createLocalModel({ url: LOCAL_MODEL_URL, enabled, fetch });

const settledFlag = (promise: Promise<unknown>): { settled: boolean } => {
  const flag = { settled: false };
  promise.then(
    () => {
      flag.settled = true;
    },
    () => {
      flag.settled = true;
    },
  );
  return flag;
};

afterEach(() => {
  vi.useRealTimers();
});

describe("isUp", () => {
  it("asks GET /health once and is true on a 200", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response('{"status":"ok"}', { status: 200 }));
    await expect(modelWith(fetch).isUp()).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(input).toBe("http://127.0.0.1:8099/health");
    expect(init?.method).toBe("GET");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("is false on a status other than 200, such as 503 while the model loads", async () => {
    for (const status of [500, 503, 404, 204]) {
      const fetch = vi.fn<FakeFetch>(async () => new Response(null, { status }));
      await expect(modelWith(fetch).isUp()).resolves.toBe(false);
    }
  });

  it("is false when the connection is refused", async () => {
    const fetch = vi.fn<FakeFetch>(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(modelWith(fetch).isUp()).resolves.toBe(false);
  });

  it("gives up after 1000 ms and is false", async () => {
    vi.useFakeTimers();
    const fetch = hangingFetch();
    const pending = modelWith(fetch).isUp();
    const flag = settledFlag(pending);
    await vi.advanceTimersByTimeAsync(999);
    expect(flag.settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBe(false);
  });

  it("is false when the caller aborts, and leaves no timer behind", async () => {
    vi.useFakeTimers();
    const fetch = hangingFetch();
    const caller = new AbortController();
    const pending = modelWith(fetch).isUp(caller.signal);
    caller.abort();
    await expect(pending).resolves.toBe(false);
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not ask at all when the caller's signal is already aborted", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response(null, { status: 200 }));
    const caller = new AbortController();
    caller.abort();
    await expect(modelWith(fetch).isUp(caller.signal)).resolves.toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("clears its timer once the answer is in", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<FakeFetch>(async () => new Response(null, { status: 200 }));
    await expect(modelWith(fetch).isUp()).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("explain", () => {
  it("sends exactly one POST with the measured prompt and settings", async () => {
    const fetch = vi.fn<FakeFetch>(async () => answer("Hypertoni :: Högt blodtryck"));
    await modelWith(fetch).explain("Pat med hypertoni.");

    expect(fetch).toHaveBeenCalledTimes(1);
    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(input).toBe("http://127.0.0.1:8099/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(typeof init?.body).toBe("string");
    expect(JSON.parse(String(init?.body))).toEqual({
      messages: [
        { role: "system", content: MEASURED_PROMPT },
        { role: "user", content: "Anteckning:\n\nPat med hypertoni." },
      ],
      temperature: 0,
      max_tokens: 2500,
    });
  });

  it("returns what parseModelLines reads from the answer", async () => {
    const content = "Här är orden:\n- **Hypertoni** :: Högt blodtryck\nAnamnes :: Sjukdomshistoria\n";
    const fetch = vi.fn<FakeFetch>(async () => answer(content));
    const terms = await modelWith(fetch).explain("Anamnes: hypertoni.");
    expect(terms).toEqual(parseModelLines(content));
    expect(terms).toEqual([
      { word: "Hypertoni", explain: "Högt blodtryck" },
      { word: "Anamnes", explain: "Sjukdomshistoria" },
    ]);
  });

  it("drops a last line the model was cut off in, so nothing half-written is shown", async () => {
    const fetch = vi.fn<FakeFetch>(async () =>
      answer("Hypertoni :: Högt blodtryck\nAnamnes :: Sjukdomshist", "length"),
    );
    await expect(modelWith(fetch).explain("Anamnes: hypertoni.")).resolves.toEqual([
      { word: "Hypertoni", explain: "Högt blodtryck" },
    ]);
  });

  it("passes the caller's signal on, so leaving the note stops the request", async () => {
    const fetch = vi.fn<FakeFetch>(async () => answer(""));
    const caller = new AbortController();
    await modelWith(fetch).explain("x", caller.signal);
    expect(fetch.mock.calls[0]?.[1]?.signal).toBe(caller.signal);
  });

  it("throws in English on a non-200, once, without repeating what the server said", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response("Pat med hypertoni", { status: 500 }));
    const failure = modelWith(fetch).explain("Pat med hypertoni");
    await expect(failure).rejects.toThrow(/local model.*500/);
    await expect(failure).rejects.not.toThrow(/hypertoni/i);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("throws without repeating the body when the answer is not JSON", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response("Pat med hypertoni", { status: 200 }));
    const failure = modelWith(fetch).explain("Pat med hypertoni");
    await expect(failure).rejects.toThrow(/local model/);
    await expect(failure).rejects.not.toThrow(/hypertoni/i);
  });

  it("throws when the answer has no message text", async () => {
    const fetch = vi.fn<FakeFetch>(async () =>
      new Response(JSON.stringify({ choices: [], note: "Pat med hypertoni" }), { status: 200 }),
    );
    const failure = modelWith(fetch).explain("Pat med hypertoni");
    await expect(failure).rejects.toThrow(/local model/);
    await expect(failure).rejects.not.toThrow(/hypertoni/i);
  });
});

describe("a build without the local model", () => {
  it("throws from both before calling fetch", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response(null, { status: 200 }));
    const model = modelWith(fetch, false);
    await expect(model.isUp()).rejects.toThrow(/PARAEUS_BUILD=local/);
    await expect(model.explain("Pat med hypertoni")).rejects.toThrow(/PARAEUS_BUILD=local/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("is what the tests run as, so the shared client never reaches the network here", async () => {
    expect(localModelBuilt).toBe(false);
    await expect(localModel.isUp()).rejects.toThrow(/PARAEUS_BUILD=local/);
  });
});

// Plain Node has no import.meta.env, and it cannot resolve @paraeus/core's
// extensionless imports, so this hook stands in for the package. It also adds the
// extension to this app's own extensionless relative imports, as Vite does.
const CORE_STUB_HOOK = `export async function resolve(specifier, context, next) {
  if (specifier === "@paraeus/core") {
    return { url: "data:text/javascript,export const parseModelLines = () => [];", shortCircuit: true };
  }
  return next(specifier.startsWith(".") && !specifier.endsWith(".ts") ? specifier + ".ts" : specifier, context);
}`;

describe("the module in plain Node, as an eval imports it", () => {
  it("loads without import.meta.env and is not a local-model build", () => {
    const register = `import { register } from "node:module"; register(${JSON.stringify(`data:text/javascript,${encodeURIComponent(CORE_STUB_HOOK)}`)});`;
    const moduleUrl = new URL("./localModel.ts", import.meta.url).href;
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        `data:text/javascript,${encodeURIComponent(register)}`,
        "--input-type=module",
        "-e",
        `const module = await import(${JSON.stringify(moduleUrl)}); console.log(JSON.stringify(module.localModelBuilt));`,
      ],
      { encoding: "utf8" },
    );
    expect(result.stdout.trim(), result.stderr).toBe("false");
    expect(result.status, result.stderr).toBe(0);
  });
});

describe("the client", () => {
  it("calls fetch as a plain function, which a browser's fetch requires", async () => {
    // A browser throws "Illegal invocation" when fetch is called as a method of another object.
    const strictFetch = vi.fn(function (this: unknown): Promise<Response> {
      if (this !== undefined && this !== globalThis) {
        return Promise.reject(new TypeError("Illegal invocation"));
      }
      return Promise.resolve(new Response(null, { status: 200 }));
    });
    await expect(modelWith(strictFetch).isUp()).resolves.toBe(true);
  });

  it("does not double the slash when the address ends in one", async () => {
    const fetch = vi.fn<FakeFetch>(async () => new Response(null, { status: 200 }));
    await createLocalModel({ url: `${LOCAL_MODEL_URL}/`, enabled: true, fetch }).isUp();
    expect(fetch.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8099/health");
  });
});

describe("contentSecurityPolicyFor", () => {
  it("keeps the normal build's policy byte for byte", () => {
    expect(contentSecurityPolicyFor("normal")).toBe(NORMAL_CSP);
  });

  it("adds only the local model's address to connect-src in the local-model build", () => {
    expect(contentSecurityPolicyFor("local")).toBe(
      NORMAL_CSP.replace("connect-src 'self';", "connect-src 'self' http://127.0.0.1:8099;"),
    );
    expect(contentSecurityPolicyFor("local").match(/https?:\/\/[^\s;]+/gu)).toEqual([LOCAL_MODEL_URL]);
  });

  it("gives the online build no loopback address", () => {
    expect(contentSecurityPolicyFor("online")).not.toContain("127.0.0.1");
    expect(contentSecurityPolicyFor("normal")).toContain("connect-src 'self';");
    expect(contentSecurityPolicyFor("normal")).not.toContain("127.0.0.1");
  });
});
