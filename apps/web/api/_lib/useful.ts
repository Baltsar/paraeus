/**
 * POST /api/useful: stores one tap on "Hjälpte det här dig att förstå?". Only
 * the answer and the build's version are kept; no note, word, address, header
 * or token goes into what is stored, and nothing is logged from the request.
 */
import { isRecord, readJson, reply } from "./http.js";
import { hasInvite } from "./invite.js";

export type UsefulAnswer = "yes" | "partly" | "no";

export type UsefulPayload = { answer: UsefulAnswer; version: string };

export type UsefulDeps = {
  env: Record<string, string | undefined>;
  store: (name: string, json: string) => Promise<void>;
  now: () => number;
  random: () => string;
};

const ANSWERS: readonly string[] = ["yes", "partly", "no"] satisfies readonly UsefulAnswer[];
const KEYS: readonly string[] = ["answer", "version"];
const MAX_VERSION = 64;

const isAnswer = (value: unknown): value is UsefulAnswer => typeof value === "string" && ANSWERS.includes(value);

export const readUsefulPayload = (body: unknown): UsefulPayload | null => {
  if (!isRecord(body)) {
    return null;
  }
  const keys = Object.keys(body);
  if (keys.length !== KEYS.length || !KEYS.every((key) => keys.includes(key))) {
    return null;
  }
  const { answer, version } = body;
  if (!isAnswer(answer) || typeof version !== "string" || version.length > MAX_VERSION) {
    return null;
  }
  return { answer, version };
};

const useful = async (request: Request, deps: UsefulDeps): Promise<Response> => {
  // Decided before the body is read.
  if (!hasInvite(request, deps.env)) {
    return reply(403);
  }
  const payload = readUsefulPayload(await readJson(request));
  if (payload === null) {
    return reply(400);
  }
  const name = `useful/${new Date(deps.now()).toISOString()}-${deps.random()}.json`;
  try {
    // Built field by field, never the body as sent.
    await deps.store(name, JSON.stringify({ answer: payload.answer, version: payload.version }));
  } catch {
    console.error("useful: the store failed, answered 502");
    return reply(502);
  }
  return reply(204);
};

export const handleUseful = async (request: Request, deps: UsefulDeps): Promise<Response> => {
  try {
    return await useful(request, deps);
  } catch {
    console.error("useful: failed, answered 500");
    return reply(500);
  }
};
