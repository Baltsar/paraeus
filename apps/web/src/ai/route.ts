/**
 * Which sheet "Förklara med AI" opens, and the small rules around the key.
 * The first time, or when the chosen way no longer works, the person chooses
 * (C1). After that they go straight to the yes for this note (C3).
 */
import type { AiSettings } from "../storage/settingsStore";
import { providerById, type ProviderId } from "./providers";

export type NextSheet = "choice" | "consent";

export const nextSheet = (settings: AiSettings, invite: string | null): NextSheet => {
  const route = settings.route;
  if (route === null) return "choice";
  if (route.kind === "test") return invite === null ? "choice" : "consent";
  const key = settings.keys[route.provider];
  return providerById(route.provider) !== undefined && key !== undefined && key !== "" ? "consent" : "choice";
};

// A key copied from a provider's console often comes with a space or a newline
// around it. One with a space inside is not a key.
export const cleanKey = (raw: string): string | null => {
  const key = raw.trim();
  return key === "" || /\s/u.test(key) ? null : key;
};

// Prefixes other services put on their keys (read 2026-12-07). Berget's begin
// sk_ber_, with underscores. A key that plainly belongs to another service is
// never sent to the chosen one: that would hand someone else's secret to it.
const KEY_PREFIXES: readonly { prefix: string; owner: string }[] = [
  { prefix: "sk-ant-", owner: "anthropic" },
  { prefix: "sk-or-", owner: "openrouter" },
  { prefix: "sk-", owner: "openai" },
  { prefix: "AIza", owner: "google" },
  { prefix: "gsk_", owner: "groq" },
  { prefix: "xai-", owner: "xai" },
];

export const keyForAnotherService = (key: string, provider: ProviderId): boolean => {
  const match = KEY_PREFIXES.find(({ prefix }) => key.startsWith(prefix));
  return match !== undefined && match.owner !== provider;
};

// After "Klar" on the key screen the note opens with its yes sheet already up,
// once. Kept in memory only, like everything else about a reading.
let askFor: string | null = null;

export const askOnArrival = (noteId: string): void => {
  askFor = noteId;
};

export const takeAskOnArrival = (noteId: string): boolean => {
  if (askFor !== noteId) return false;
  askFor = null;
  return true;
};
