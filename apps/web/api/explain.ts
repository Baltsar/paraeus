// POST /api/explain: the online build's way to Berget AI. All logic is in _lib/explain.ts.
import { EXPLAIN_PER_HOUR, handleExplain } from "./_lib/explain.js";
import { clientIp, createLimiter } from "./_lib/limits.js";

// One limiter per function instance, made when the instance starts.
const limiter = createLimiter(EXPLAIN_PER_HOUR);

export async function POST(request: Request): Promise<Response> {
  return handleExplain(request, {
    env: process.env,
    // Looked up when called, and called as a plain function.
    fetch: (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init),
    limiter,
    now: () => Date.now(),
    ipOf: clientIp,
  });
}
