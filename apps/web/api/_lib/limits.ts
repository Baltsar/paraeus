/**
 * A soft limit on how often one address may ask for an explanation. It lives in
 * the memory of one function instance, so a second instance counts on its own;
 * the hard daily cap is the spending limit set at Berget.
 */
import { createHash, randomBytes } from "node:crypto";

export type Limiter = { allow(key: string, now: number): boolean };

const HOUR_MS = 3_600_000;

// `now` is in milliseconds. A call leaves the window exactly one hour after it
// was made. Only allowed calls are counted, so someone who keeps knocking is let
// in again an hour after their last allowed call.
export const createLimiter = (perHour: number): Limiter => {
  const calls = new Map<string, number[]>();

  return {
    allow(key: string, now: number): boolean {
      // Keys whose calls have all left the window are dropped, so the map stays small.
      for (const [other, times] of calls) {
        const newest = times[times.length - 1];
        if (newest === undefined || now - newest >= HOUR_MS) {
          calls.delete(other);
        }
      }
      const recent = (calls.get(key) ?? []).filter((time) => now - time < HOUR_MS);
      if (recent.length >= perHour) {
        calls.set(key, recent);
        return false;
      }
      recent.push(now);
      calls.set(key, recent);
      return true;
    },
  };
};

// A salt made when the instance starts: the hash of an address cannot be looked
// up in a table of every IPv4 address, and it means nothing outside this instance.
const SALT = randomBytes(16);

export const hashIp = (ip: string): string => createHash("sha256").update(SALT).update(ip, "utf8").digest("hex");

// Vercel sets x-real-ip and x-forwarded-for itself and overwrites what a client sends.
export const clientIp = (request: Request): string => {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real !== undefined && real !== "") {
    return real;
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded;
  }
  return "unknown";
};
