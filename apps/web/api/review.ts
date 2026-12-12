// POST /api/review: keeps the reviewer's closing answer and marks in the
// project's private Blob store. All checks are in _lib/review.ts; only the four
// fields it builds are stored, never the request as sent.
import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { handleReview } from "./_lib/review.js";

export async function POST(request: Request): Promise<Response> {
  return handleReview(request, {
    env: process.env,
    store: async (name: string, json: string): Promise<void> => {
      // Private: read back only with the store's token, never by URL alone.
      await put(name, json, { access: "private", contentType: "application/json", addRandomSuffix: false });
    },
    now: () => Date.now(),
    random: () => randomUUID(),
  });
}
