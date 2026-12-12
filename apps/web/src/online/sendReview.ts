/**
 * How a reviewer's closing answer leaves the tab: posted to our own function,
 * or saved as a file by the reviewer herself. Nothing here is stored or logged,
 * and the answer of a failed request is never read.
 */
import { marksToCsv, type Mark } from "../ai/review";
import { INVITE_HEADER } from "./invite";

export const REVIEW_PATH = "/api/review";
const VERSION_PATH = "/version.json";

// The same union as the server's in api/_lib/review.ts, which is a project of
// its own; sendReview.test.ts checks that the two stay equal.
export type ReviewAnswer = "yes" | "maybe" | "no" | "unknown";

/** The answers in the order the sheet shows them. Nothing is chosen for the reviewer. */
export const REVIEW_ANSWERS: readonly ReviewAnswer[] = ["yes", "maybe", "no", "unknown"];

export type ReviewOutcome = "sent" | "failed" | "invite";

// The server refuses a whole answer whose text or commit is longer than these,
// so the sheet's field stops at the first, and a longer commit is not sent at all.
export const MAX_WHY = 2000;
const MAX_COMMIT = 64;

export const sendReview = async (
  payload: { answer: ReviewAnswer | null; why: string; marks: readonly Mark[]; commit: string },
  deps: { fetch: typeof fetch; invite: () => string | null },
): Promise<ReviewOutcome> => {
  // Called as a plain function: a browser's fetch throws "Illegal invocation"
  // when it is called as a method of any object other than the window.
  const { fetch: send, invite } = deps;
  const token = invite();
  if (token === null) {
    return "invite";
  }
  // Exactly the four fields the server reads, picked by name.
  const body = { answer: payload.answer, why: payload.why, marksCsv: marksToCsv(payload.marks), commit: payload.commit };
  try {
    const response = await send(REVIEW_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", [INVITE_HEADER]: token },
      body: JSON.stringify(body),
    });
    if (response.status === 204) return "sent";
    if (response.status === 403) return "invite";
    return "failed";
  } catch {
    return "failed";
  }
};

/** The build's commit from /version.json, or "" when it cannot be read. */
export const readCommit = async (send: typeof fetch): Promise<string> => {
  try {
    const response = await send(VERSION_PATH);
    if (!response.ok) return "";
    const value: unknown = await response.json();
    if (typeof value !== "object" || value === null || !("commit" in value)) return "";
    const { commit } = value;
    return typeof commit === "string" && commit.length <= MAX_COMMIT ? commit : "";
  } catch {
    return "";
  }
};

const todayStamp = (): string => new Date().toISOString().slice(0, 10);

/** The marks as a sheet the reviewer saves herself; nothing leaves the tab. */
export const saveReviewCsv = (marks: readonly Mark[]): void => {
  const url = URL.createObjectURL(new Blob([marksToCsv(marks)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `granskning-${todayStamp()}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
