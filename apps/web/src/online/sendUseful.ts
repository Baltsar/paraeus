/**
 * How one tap on "Hjälpte det här dig att förstå?" leaves the tab: the answer
 * and the build's version, nothing from the note. The answer of a failed
 * request is never read.
 */
import { INVITE_HEADER } from "./invite";

export const USEFUL_PATH = "/api/useful";

// The same union as the server's in api/_lib/useful.ts, which is a project of
// its own; sendUseful.test.ts checks that the two stay equal.
export type UsefulAnswer = "yes" | "partly" | "no";

export type UsefulOutcome = "sent" | "failed" | "invite";

// The server refuses a whole answer whose version is longer than this.
const MAX_VERSION = 64;

export const sendUseful = async (
  answer: UsefulAnswer,
  deps: { fetch: typeof fetch; invite: () => string | null; version: () => Promise<string> },
): Promise<UsefulOutcome> => {
  // Called as a plain function: a browser's fetch throws "Illegal invocation"
  // when it is called as a method of any object other than the window.
  const { fetch: send, invite, version } = deps;
  const token = invite();
  if (token === null) {
    return "invite";
  }
  try {
    const body = { answer, version: (await version()).slice(0, MAX_VERSION) };
    const response = await send(USEFUL_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", [INVITE_HEADER]: token },
      body: JSON.stringify(body),
    });
    return response.status === 204 ? "sent" : "failed";
  } catch {
    return "failed";
  }
};

const VERSION_PATH = "/version.json";

/**
 * The build the answer came from: the app's version and, when the build knows
 * it, its commit, as "0.1.0+5fe3526". The version alone is the same in every
 * build, so the commit is what tells two of them apart. Empty when unreadable.
 */
export const readBuildVersion = async (send: typeof fetch): Promise<string> => {
  try {
    const response = await send(VERSION_PATH);
    if (!response.ok) return "";
    const value: unknown = await response.json();
    if (typeof value !== "object" || value === null || Array.isArray(value)) return "";
    const version = "version" in value && typeof value.version === "string" ? value.version : "";
    const commit = "commit" in value && typeof value.commit === "string" ? value.commit : "";
    return commit === "" ? version : `${version}+${commit}`;
  } catch {
    return "";
  }
};
