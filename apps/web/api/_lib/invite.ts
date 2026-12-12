/**
 * Who may use the review build's functions. A reviewer's browser sends its
 * invite token in one header; the tokens on the server come from one
 * environment variable and are never logged or echoed.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { reply } from "./http.js";

export const INVITE_HEADER = "X-Paraeus-Invite";

// A shorter entry is a typo or a placeholder, never a real invite.
const MIN_TOKEN_LENGTH = 32;

export const parseInvites = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length >= MIN_TOKEN_LENGTH);

const digest = (value: string): Buffer => createHash("sha256").update(value, "utf8").digest();

// Both sides are hashed first, so timingSafeEqual always compares 32 bytes: the
// time taken says nothing about a token's length, and unequal lengths never throw.
// Every invite is compared, so the time also says nothing about which one matched.
export const isInvited = (given: string | null, invites: readonly string[]): boolean => {
  if (given === null || given === "") {
    return false;
  }
  const wanted = digest(given);
  let found = false;
  for (const invite of invites) {
    if (timingSafeEqual(wanted, digest(invite))) {
      found = true;
    }
  }
  return found;
};

export const hasInvite = (request: Request, env: Record<string, string | undefined>): boolean =>
  isInvited(request.headers.get(INVITE_HEADER), parseInvites(env.PARAEUS_INVITES));

export const handleInvite = (request: Request, env: Record<string, string | undefined>): Response =>
  reply(hasInvite(request, env) ? 204 : 403);
