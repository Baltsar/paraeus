// POST /api/useful: keeps one answer to "Hjälpte det här dig att förstå?" in the
// project's private Blob store. All checks are in _lib/useful.ts; only the two
// fields it builds are stored, never the request as sent.
import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { handleUseful } from "./_lib/useful.js";

export async function POST(request: Request): Promise<Response> {
  return handleUseful(request, {
    env: process.env,
    store: async (name: string, json: string): Promise<void> => {
      // Private: read back only with the store's token, never by URL alone.
      await put(name, json, { access: "private", contentType: "application/json", addRandomSuffix: false });
    },
    now: () => Date.now(),
    random: () => randomUUID(),
  });
}
