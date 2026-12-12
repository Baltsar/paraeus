import { describe, expect, it } from "vitest";
import { checkInvite, currentInvite, forgetInvite, INVITE_KEY, inviteFromUrl, keepInvite, resolveInvite, storedInvite } from "./invite";

const memoryStorage = (): Storage => {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
};

const throwingStorage = (): Storage => {
  const fail = (): never => {
    throw new Error("blocked");
  };
  return { length: 0, clear: fail, getItem: fail, key: fail, removeItem: fail, setItem: fail };
};

describe("inviteFromUrl", () => {
  it("takes the token out and keeps the other parameters and the hash", () => {
    expect(inviteFromUrl("https://x/?inbjudan=abc&a=1#/om")).toEqual({ token: "abc", cleaned: "https://x/?a=1#/om" });
  });

  it("drops the question mark when the token was the only parameter", () => {
    expect(inviteFromUrl("https://x/?inbjudan=abc")).toEqual({ token: "abc", cleaned: "https://x/" });
  });

  it("leaves a url without the parameter unchanged", () => {
    expect(inviteFromUrl("https://x/?a=1#/om")).toEqual({ token: null, cleaned: "https://x/?a=1#/om" });
    expect(inviteFromUrl("https://x/")).toEqual({ token: null, cleaned: "https://x/" });
  });

  it("treats an empty token as none and still removes it", () => {
    expect(inviteFromUrl("https://x/?inbjudan=&a=1")).toEqual({ token: null, cleaned: "https://x/?a=1" });
  });
});

describe("the stored invite", () => {
  it("returns null when getItem throws", () => {
    expect(storedInvite(throwingStorage())).toBeNull();
  });

  it("returns null without a storage", () => {
    expect(storedInvite(null)).toBeNull();
  });

  it("keeps, reads and forgets a token", () => {
    const storage = memoryStorage();
    keepInvite(storage, "abc");
    expect(storage.getItem(INVITE_KEY)).toBe("abc");
    expect(storedInvite(storage)).toBe("abc");
    forgetInvite(storage);
    expect(storedInvite(storage)).toBeNull();
  });

  it("does not throw when the storage refuses a write or a removal", () => {
    expect(() => keepInvite(throwingStorage(), "abc")).not.toThrow();
    expect(() => forgetInvite(throwingStorage())).not.toThrow();
    expect(() => keepInvite(null, "abc")).not.toThrow();
    expect(() => forgetInvite(null)).not.toThrow();
  });
});

describe("checkInvite", () => {
  const answering = (status: number): typeof fetch => async () => new Response(null, { status });

  it("opens on 204 and sends the token in the header", async () => {
    let seen: Headers | null = null;
    const spy: typeof fetch = async (_input, init) => {
      seen = new Headers(init?.headers);
      return new Response(null, { status: 204 });
    };
    expect(await checkInvite("abc", spy)).toBe("open");
    expect((seen as Headers | null)?.get("X-Paraeus-Invite")).toBe("abc");
  });

  it("closes on 403 and on any other status", async () => {
    expect(await checkInvite("abc", answering(403))).toBe("closed");
    expect(await checkInvite("abc", answering(200))).toBe("closed");
    expect(await checkInvite("abc", answering(500))).toBe("closed");
  });

  it("closes when the request throws", async () => {
    const failing: typeof fetch = async () => {
      throw new Error("offline");
    };
    expect(await checkInvite("abc", failing)).toBe("closed");
  });
});

describe("an invite accepted while storage is blocked", () => {
  const env = (href: string, status: number): Parameters<typeof resolveInvite>[0] => ({
    href,
    storage: throwingStorage(),
    replaceUrl: () => {},
    send: async () => new Response(null, { status }),
  });

  it("is still the invite for this load, and a closed check removes it", async () => {
    expect(await resolveInvite(env("https://x/?inbjudan=abc", 204))).toBe("open");
    expect(currentInvite()).toBe("abc");
    expect(await resolveInvite(env("https://x/?inbjudan=def", 403))).toBe("closed");
    expect(currentInvite()).toBeNull();
  });
});

describe("resolveInvite and the made-up demo", () => {
  const env = (href: string, storage: Storage, status = 204): Parameters<typeof resolveInvite>[0] => ({
    href,
    storage,
    replaceUrl: () => {},
    send: async () => new Response(null, { status }),
  });

  it("gives the demo, not a closed gate, when there is no invite anywhere", async () => {
    expect(await resolveInvite(env("https://x/#/demo", memoryStorage()))).toBe("demo");
  });

  it("opens for a stored invite", async () => {
    const storage = memoryStorage();
    keepInvite(storage, "abc");
    expect(await resolveInvite(env("https://x/", storage))).toBe("open");
  });

  it("closes for a refused invite in the address, and forgets it", async () => {
    const storage = memoryStorage();
    keepInvite(storage, "old");
    expect(await resolveInvite(env("https://x/?inbjudan=bad", storage, 403))).toBe("closed");
    expect(storage.getItem(INVITE_KEY)).toBeNull();
  });
});
