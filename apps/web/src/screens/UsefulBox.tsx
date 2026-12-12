import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { cloudBuild } from "../build";
import { currentInvite } from "../online/invite";
import { readBuildVersion, sendUseful, type UsefulAnswer } from "../online/sendUseful";
import { useCopy } from "../ui";

// The notes asked about in this tab, in memory only: closing and opening a note
// again does not ask a second time.
const answered = new Set<string>();

// Looked up when called: a browser's fetch must not be called as a method.
const browserFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init);

const ANSWERS: readonly UsefulAnswer[] = ["yes", "partly", "no"];

type Phase = "idle" | "sending" | "sent" | "failed";

/**
 * "Hjälpte det här dig att förstå?", online and with an invite only. One tap
 * sends the answer and the build, nothing from the note, and is answered with
 * "Tack."; a failure is one quiet line. A second tap never sends again.
 */
export function UsefulBox({ noteId }: { noteId: string }): ReactElement | null {
  const u = useCopy().copy.useful;
  const title = useId();
  // Decided when the note opens, so the box does not vanish under a finger.
  const [asked] = useState(() => cloudBuild && currentInvite() !== null && !answered.has(noteId));
  const [phase, setPhase] = useState<Phase>("idle");
  // Two taps in one frame both see "idle"; this one is set at once.
  const sent = useRef(false);
  const outcome = useRef<HTMLParagraphElement>(null);
  // The answer buttons leave the page for the outcome line; take the focus
  // there, or a keyboard user inside the note sheet is sent back to its top.
  useEffect(() => {
    if (phase === "sent" || phase === "failed") outcome.current?.focus();
  }, [phase]);
  if (!asked) return null;

  const answer = (value: UsefulAnswer): void => {
    if (sent.current) return;
    sent.current = true;
    answered.add(noteId);
    setPhase("sending");
    void sendUseful(value, { fetch: browserFetch, invite: currentInvite, version: () => readBuildVersion(browserFetch) }).then((outcome) =>
      setPhase(outcome === "sent" ? "sent" : "failed"),
    );
  };

  return (
    <section className="useful" aria-labelledby={title}>
      <h2 id={title} className="note-section-title">
        {u.question}
      </h2>
      {phase === "sent" || phase === "failed" ? (
        <p ref={outcome} tabIndex={-1} className={phase === "failed" ? "useful-failed" : undefined} role="status">
          {phase === "sent" ? u.thanks : u.failed}
        </p>
      ) : (
        <div className="useful-answers" role="group" aria-labelledby={title}>
          {ANSWERS.map((value) => (
            <button key={value} type="button" className="btn btn-small btn-secondary" disabled={phase === "sending"} onClick={() => answer(value)}>
              {u[value]}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
