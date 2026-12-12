import { useEffect, useState } from "react";
import { cloudBuild } from "../build";

export const INVITE_PARAM = "inbjudan";
export const INVITE_KEY = "paraeus.invite";
export const INVITE_HEADER = "X-Paraeus-Invite";
export const INVITE_CHECK_PATH = "/api/invite";

// "demo": online without any invite, where only the made-up record opens.
export type Gate = "checking" | "open" | "demo" | "closed";

// The base only lets the parser read a relative reference; it never shows in the result.
const PLACEHOLDER_BASE = "https://paraeus.invalid";

export const inviteFromUrl = (href: string): { token: string | null; cleaned: string } => {
  let url: URL;
  try {
    url = new URL(href, PLACEHOLDER_BASE);
  } catch {
    return { token: null, cleaned: href };
  }
  if (!url.searchParams.has(INVITE_PARAM)) {
    return { token: null, cleaned: href };
  }
  const raw = url.searchParams.get(INVITE_PARAM) ?? "";
  url.searchParams.delete(INVITE_PARAM);
  // Rebuilt from the parts so that only this one parameter is touched.
  const query = url.searchParams.toString();
  const rebuilt = `${url.origin}${url.pathname}${query === "" ? "" : `?${query}`}${url.hash}`;
  const cleaned = /^[a-z][a-z0-9+.-]*:/i.test(href) ? rebuilt : rebuilt.slice(PLACEHOLDER_BASE.length);
  return { token: raw === "" ? null : raw, cleaned };
};

// Reading window.localStorage can itself throw (blocked site data), so it is guarded here.
export const browserStorage = (): Storage | null => {
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
};

export const storedInvite = (storage: Storage | null): string | null => {
  if (storage === null) return null;
  try {
    const token = storage.getItem(INVITE_KEY);
    return token === null || token === "" ? null : token;
  } catch {
    return null;
  }
};

export const keepInvite = (storage: Storage | null, token: string): void => {
  if (storage === null) return;
  try {
    storage.setItem(INVITE_KEY, token);
  } catch {
    // Without storage the token lives only in memory for this load, so the link must be opened again next time.
  }
};

export const forgetInvite = (storage: Storage | null): void => {
  if (storage === null) return;
  try {
    storage.removeItem(INVITE_KEY);
  } catch {
    // Nothing to forget if it cannot be read either.
  }
};

export const checkInvite = async (token: string, send: typeof fetch): Promise<"open" | "closed"> => {
  try {
    const response = await send(INVITE_CHECK_PATH, { method: "GET", headers: { [INVITE_HEADER]: token } });
    return response.status === 204 ? "open" : "closed";
  } catch {
    return "closed";
  }
};

// The token the check accepted on this page load. It covers a browser that
// refuses storage: the gate is open for this load, and every call still has a token.
let acceptedThisLoad: string | null = null;

// The one reader for every function call: the stored token first, else the one
// accepted on this load. Read at call time, never once at import.
export const currentInvite = (): string | null => storedInvite(browserStorage()) ?? acceptedThisLoad;

/** Online with no invite at all: the made-up record only, with nothing that sends or rates. */
export const demoOnly = (): boolean => cloudBuild && currentInvite() === null;

export const resolveInvite = async (env: {
  href: string;
  storage: Storage | null;
  replaceUrl: (cleaned: string) => void;
  send: typeof fetch;
}): Promise<"open" | "demo" | "closed"> => {
  const { token, cleaned } = inviteFromUrl(env.href);
  if (token !== null) {
    // Out of the address bar first, whatever the answer, so it is not shared or kept in history.
    env.replaceUrl(cleaned);
    const answer = await checkInvite(token, env.send);
    if (answer === "open") {
      acceptedThisLoad = token;
      keepInvite(env.storage, token);
    } else {
      acceptedThisLoad = null;
      forgetInvite(env.storage);
    }
    return answer;
  }
  // A stored token opens without a request: every function call checks it again.
  // No token anywhere is a visitor, not a refusal: the made-up record is theirs to try.
  return storedInvite(env.storage) === null ? "demo" : "open";
};

const resolveGate = (): Promise<"open" | "demo" | "closed"> =>
  resolveInvite({
    href: window.location.href,
    storage: browserStorage(),
    replaceUrl: (cleaned) => window.history.replaceState(window.history.state, "", cleaned),
    send: (input, init) => globalThis.fetch(input, init),
  });

// One answer per page load. A second effect run (StrictMode) must not find an
// address bar that was already cleaned and decide there was no token.
let resolved: Promise<"open" | "demo" | "closed"> | null = null;

export function useInviteGate(): Gate {
  const [gate, setGate] = useState<Gate>(cloudBuild ? "checking" : "open");
  useEffect(() => {
    if (!cloudBuild) return;
    let live = true;
    resolved ??= resolveGate();
    void resolved.then((answer) => {
      if (live) setGate(answer);
    });
    return () => {
      live = false;
    };
  }, []);
  return gate;
}
