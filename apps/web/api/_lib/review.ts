/**
 * POST /api/review: stores a reviewer's closing answer and marks. Only the four
 * fields are kept; no address, header or token goes into what is stored, and
 * nothing from the answer is logged.
 */
import { isRecord, readJson, reply } from "./http.js";
import { hasInvite } from "./invite.js";

export type ReviewAnswer = "yes" | "maybe" | "no" | "unknown";

export type ReviewPayload = { answer: ReviewAnswer | null; why: string; marksCsv: string; commit: string };

export type ReviewDeps = {
  env: Record<string, string | undefined>;
  store: (name: string, json: string) => Promise<void>;
  now: () => number;
  random: () => string;
};

const ANSWERS: readonly string[] = ["yes", "maybe", "no", "unknown"] satisfies readonly ReviewAnswer[];
const KEYS: readonly string[] = ["answer", "why", "marksCsv", "commit"];

const MAX_WHY = 2000;
const MAX_MARKS_CSV = 1_000_000;
const MAX_COMMIT = 64;

const isAnswer = (value: unknown): value is ReviewAnswer => typeof value === "string" && ANSWERS.includes(value);

const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

export const readReviewPayload = (body: unknown): ReviewPayload | null => {
  if (!isRecord(body)) {
    return null;
  }
  const keys = Object.keys(body);
  if (keys.length !== KEYS.length || !KEYS.every((key) => keys.includes(key))) {
    return null;
  }
  const { answer, why, marksCsv, commit } = body;
  if (answer !== null && !isAnswer(answer)) {
    return null;
  }
  if (!isText(why, MAX_WHY) || !isText(marksCsv, MAX_MARKS_CSV) || !isText(commit, MAX_COMMIT)) {
    return null;
  }
  return { answer, why, marksCsv, commit };
};

const review = async (request: Request, deps: ReviewDeps): Promise<Response> => {
  // Decided before the body is read.
  if (!hasInvite(request, deps.env)) {
    return reply(403);
  }
  const payload = readReviewPayload(await readJson(request));
  if (payload === null) {
    return reply(400);
  }
  const name = `reviews/${new Date(deps.now()).toISOString()}-${deps.random()}.json`;
  try {
    // The object built above, never the body as sent: only the four fields.
    await deps.store(name, JSON.stringify(payload));
  } catch {
    console.error("review: the store failed, answered 502");
    return reply(502);
  }
  return reply(204);
};

export const handleReview = async (request: Request, deps: ReviewDeps): Promise<Response> => {
  try {
    return await review(request, deps);
  } catch {
    console.error("review: failed, answered 500");
    return reply(500);
  }
};
