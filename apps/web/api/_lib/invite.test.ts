import { describe, expect, it } from "vitest";
import { INVITE_HEADER, handleInvite, isInvited, parseInvites } from "./invite.js";

const first = "a".repeat(20) + "0123456789abcdefghij";
const second = "b".repeat(20) + "klmnopqrstuvwxyz0123";

describe("parseInvites", () => {
  it("drops entries shorter than 32 characters", () => {
    expect(parseInvites("a,  b,,")).toEqual([]);
  });

  it("returns long tokens trimmed", () => {
    expect(first).toHaveLength(40);
    expect(second).toHaveLength(40);
    expect(parseInvites(`  ${first} ,${second}  ,`)).toEqual([first, second]);
  });

  it("returns nothing for a missing or empty value", () => {
    expect(parseInvites(undefined)).toEqual([]);
    expect(parseInvites("")).toEqual([]);
  });
});

describe("isInvited", () => {
  const invites = [first, second];

  it("is true for a listed token", () => {
    expect(isInvited(first, invites)).toBe(true);
    expect(isInvited(second, invites)).toBe(true);
  });

  it("is false for no token, an empty token, an unlisted token and a listed token's start", () => {
    expect(isInvited(null, invites)).toBe(false);
    expect(isInvited("", invites)).toBe(false);
    expect(isInvited("c".repeat(40), invites)).toBe(false);
    expect(isInvited(first.slice(0, 31), invites)).toBe(false);
    expect(isInvited(`${first}x`, invites)).toBe(false);
  });

  it("is false for every token when no invite is set", () => {
    expect(isInvited(first, parseInvites(undefined))).toBe(false);
    expect(isInvited(first, [])).toBe(false);
  });
});

describe("handleInvite", () => {
  const env = { PARAEUS_INVITES: `${first},${second}` };
  const ask = (token: string | null): Request =>
    new Request("https://paraeus.test/api/invite", {
      headers: token === null ? {} : { [INVITE_HEADER]: token },
    });

  it("answers 204 for a listed token", () => {
    const response = handleInvite(ask(second), env);
    expect(response.status).toBe(204);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers 403 without a token, with an unlisted one, and when no invite is set", () => {
    expect(handleInvite(ask(null), env).status).toBe(403);
    expect(handleInvite(ask("c".repeat(40)), env).status).toBe(403);
    expect(handleInvite(ask(first), {}).status).toBe(403);
  });
});
