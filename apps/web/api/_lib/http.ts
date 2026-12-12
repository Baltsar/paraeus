// Small pieces every function shares. Nothing here logs, and nothing here puts
// what a request carried into an answer.

export const reply = (status: number, body: string | null = null): Response =>
  new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

// Returns undefined for a body that cannot be read as JSON. A JSON parse error
// quotes the start of its input, which may be a note, so the error is dropped unread.
export const readJson = async (request: Request): Promise<unknown> => {
  try {
    return JSON.parse(await request.text()) as unknown;
  } catch {
    return undefined;
  }
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
