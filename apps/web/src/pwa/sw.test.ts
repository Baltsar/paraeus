import { describe, expect, it, vi } from "vitest";
import source from "../../public/sw.js?raw";

type FetchListener = (event: FakeFetchEvent) => void;

type CacheStub = {
  match: ReturnType<typeof vi.fn>;
};

type FakeFetchEvent = {
  request: { method: string; url: string; mode: string };
  respondWith: ReturnType<typeof vi.fn>;
  waitUntil: ReturnType<typeof vi.fn>;
};

const ORIGIN = "https://paraeus.test";

// Runs the worker's code against a stand-in for its global scope and returns
// what it does with one fetch.
const fetchListener = (): FetchListener & { caches: CacheStub } => {
  const listeners = new Map<string, FetchListener>();
  const scope = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: FetchListener) => listeners.set(type, listener),
    skipWaiting: vi.fn(),
  };
  const caches = {
    match: vi.fn(async () => new Response("cached")),
    open: vi.fn(async () => ({ put: vi.fn(async () => undefined), addAll: vi.fn(async () => undefined) })),
    keys: vi.fn(async () => []),
    delete: vi.fn(async () => true),
  };
  const fetch = vi.fn(async () => new Response("network"));
  new Function("self", "caches", "fetch", source)(scope, caches, fetch);
  const listener = listeners.get("fetch");
  if (listener === undefined) {
    throw new Error("sw.js registers no fetch listener.");
  }
  return Object.assign(listener, { caches });
};

const fetchEvent = (path: string, method = "GET", mode = "cors"): FakeFetchEvent => ({
  request: { method, url: `${ORIGIN}${path}`, mode },
  respondWith: vi.fn(),
  waitUntil: vi.fn(),
});

describe("sw.js fetch", () => {
  it("leaves our own functions to the network, uncached", () => {
    const listener = fetchListener();
    for (const [path, method] of [
      ["/api/invite", "GET"],
      ["/api/explain", "POST"],
      ["/api/review", "POST"],
      ["/api/invite?x=1", "GET"],
    ] as const) {
      const event = fetchEvent(path, method);
      listener(event);
      expect(event.respondWith, `${method} ${path}`).not.toHaveBeenCalled();
    }
  });

  it("leaves the one-pager and the English door to the network, so a visit never gets the app shell", () => {
    const listener = fetchListener();
    for (const path of ["/forsta-din-journal", "/english"]) {
      const event = fetchEvent(path, "GET", "navigate");
      listener(event);
      expect(event.respondWith, path).not.toHaveBeenCalled();
    }
  });

  it("leaves the holding pages to the network, so a visit never gets the app shell", () => {
    const listener = fetchListener();
    for (const path of ["/vantelista", "/tack", "/integritet", "/en/", "/en/privacy", "/es/", "/ar/"]) {
      const event = fetchEvent(path, "GET", "navigate");
      listener(event);
      expect(event.respondWith, path).not.toHaveBeenCalled();
    }
    for (const path of ["/styles.css", "/form.js", "/body.webp", "/og/x.png", "/_og/x.png"]) {
      const event = fetchEvent(path);
      listener(event);
      expect(event.respondWith, path).not.toHaveBeenCalled();
    }
    const appPage = fetchEvent("/kropp-x", "GET", "navigate");
    listener(appPage);
    expect(appPage.respondWith).toHaveBeenCalledTimes(1);
  });

  it("leaves robots.txt, sitemap.xml and llms.txt out of the app shell", () => {
    const listener = fetchListener();
    for (const path of ["/robots.txt", "/sitemap.xml", "/llms.txt"]) {
      const event = fetchEvent(path, "GET", "navigate");
      listener(event);
    }
    expect(listener.caches.match).not.toHaveBeenCalledWith("./index.html");
  });

  it("still answers the app's own files from the cache", () => {
    const listener = fetchListener();
    for (const path of ["/assets/index.js", "/apiary.txt"]) {
      const event = fetchEvent(path);
      listener(event);
      expect(event.respondWith, path).toHaveBeenCalledTimes(1);
    }
  });
});

describe("sw.js install", () => {
  // An invited reviewer offline gets index.html from the cache. Without boot.js
  // beside it, nothing sets data-boot and the door shows over an empty app.
  it("caches boot.js with the shell", async () => {
    const listeners = new Map<string, (event: { waitUntil: (work: Promise<unknown>) => void }) => void>();
    const scope = {
      location: { origin: ORIGIN },
      addEventListener: (type: string, listener: (event: { waitUntil: (work: Promise<unknown>) => void }) => void) =>
        listeners.set(type, listener),
      skipWaiting: vi.fn(),
    };
    const addAll = vi.fn(async (_requests: readonly { url: string }[]) => undefined);
    const caches = {
      match: vi.fn(async () => undefined),
      open: vi.fn(async () => ({ put: vi.fn(async () => undefined), addAll })),
      keys: vi.fn(async () => []),
      delete: vi.fn(async () => true),
    };
    // Node's Request refuses the worker's relative URLs, so this one keeps them as written.
    class FakeRequest {
      constructor(readonly url: string) {}
    }
    new Function("self", "caches", "fetch", "Request", source)(scope, caches, vi.fn(), FakeRequest);
    const install = listeners.get("install");
    if (install === undefined) throw new Error("sw.js registers no install listener.");
    let work: Promise<unknown> = Promise.resolve();
    install({ waitUntil: (given) => (work = given) });
    await work;
    const urls = (addAll.mock.calls[0]?.[0] ?? []).map((request) => request.url);
    expect(urls).toContain("./boot.js");
  });
});
