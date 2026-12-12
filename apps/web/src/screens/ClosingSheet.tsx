import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactElement } from "react";
import { useReview } from "../ai/review";
import { currentInvite } from "../online/invite";
import { MAX_WHY, readCommit, REVIEW_ANSWERS, saveReviewCsv, sendReview, type ReviewAnswer, type ReviewOutcome } from "../online/sendReview";
import { ArrowIcon, useCopy } from "../ui";

// For as long as the tab is open, in memory only: whether a reading has
// finished in this tab, the answer on its way if one is, and whether it arrived.
// The answer on its way is kept here, not in the sheet, so a sheet closed and
// opened again while it travels cannot send a second one.
const tab: { readingDone: boolean; sending: Promise<ReviewOutcome> | null; sent: boolean } = {
  readingDone: false,
  sending: null,
  sent: false,
};

const readingListeners = new Set<() => void>();

/** A finished reading in this tab: from now on Översikt shows the closing card. */
export const noteReadingDone = (): void => {
  if (tab.readingDone) return;
  tab.readingDone = true;
  for (const listener of readingListeners) listener();
};

export const readingDoneInTab = (): boolean => tab.readingDone;

const onReadingDone = (listener: () => void): (() => void) => {
  readingListeners.add(listener);
  return () => readingListeners.delete(listener);
};

/** Whether a reading has finished in this tab, and a render when one does. */
export const useReadingDoneInTab = (): boolean => useSyncExternalStore(onReadingDone, readingDoneInTab, readingDoneInTab);

// Looked up when called: a browser's fetch must not be called as a method.
const browserFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init);

type Phase = "form" | "sending" | "failed" | "invite" | "sent";

/** Where the name comes from, signed beside a small arch. */
export function NameStory(): ReactElement {
  const s = useCopy().copy.story;
  const title = useId();
  return (
    <section className="name-story" aria-labelledby={title}>
      <h3 id={title}>{s.title}</h3>
      <p>{s.text}</p>
      <p className="name-story-signature">
        <svg viewBox="0 0 16 20" width="16" height="20" aria-hidden="true" focusable="false">
          <path d="M2 19 V9 A6 6 0 0 1 14 9 V19 Z" />
        </svg>
        <span>{s.signature}</span>
      </p>
    </section>
  );
}

/**
 * The one question the online build asks at the end. Nothing is chosen for the
 * reviewer, and "Hoppa över" weighs the same as "Skicka svaret". The answer and
 * the free text live in this sheet only: never stored in the browser, never
 * logged, and gone when the sheet closes unsent.
 */
export function ClosingSheet({ onClose }: { onClose: () => void }): ReactElement {
  const { copy } = useCopy();
  const c = copy.closing;
  const { marks } = useReview();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [answer, setAnswer] = useState<ReviewAnswer | null>(null);
  const [why, setWhy] = useState("");
  const [phase, setPhase] = useState<Phase>(() => (tab.sent ? "sent" : tab.sending !== null ? "sending" : "form"));

  useEffect(() => {
    const element = dialog.current;
    if (element !== null && !element.open) element.showModal();
  }, []);

  // Opened again while an earlier answer travels: wait for it, then thank or ask afresh.
  useEffect(() => {
    const earlier = tab.sending;
    if (earlier === null) return;
    let shown = true;
    void earlier.then((outcome) => {
      if (shown) setPhase(outcome === "sent" ? "sent" : "form");
    });
    return () => {
      shown = false;
    };
  }, []);

  // The question is read first, and after sending the thanks: never an answer or a button.
  useEffect(() => {
    heading.current?.focus();
  }, [phase === "sent"]);

  const close = (): void => {
    dialog.current?.close();
    onClose();
  };

  const send = (): void => {
    if (tab.sending !== null || tab.sent) return;
    setPhase("sending");
    const marksNow = marks;
    const attempt = (async (): Promise<ReviewOutcome> => {
      const commit = await readCommit(browserFetch);
      return sendReview({ answer, why: why.trim(), marks: marksNow, commit }, { fetch: browserFetch, invite: currentInvite });
    })().catch((): ReviewOutcome => "failed");
    // Set before anything is awaited, so a second press in the same instant sends nothing.
    tab.sending = attempt;
    void attempt.then((outcome) => {
      tab.sending = null;
      // Kept for the tab, so the sheet opened again thanks instead of asking again.
      if (outcome === "sent") tab.sent = true;
      setPhase(outcome);
    });
  };

  const failure = phase === "failed" ? c.failed : phase === "invite" ? copy.note.cloudFailed.invite : null;

  return (
    <dialog ref={dialog} className="sheet-dialog closing-sheet" aria-labelledby="closing-title" onClose={onClose} onCancel={onClose}>
      {phase === "sent" ? (
        <div className="dialog-body">
          <h2 id="closing-title" ref={heading} tabIndex={-1}>
            {c.thanks}
          </h2>
          <NameStory />
          <div className="row">
            <button type="button" className="btn btn-secondary" onClick={close}>
              {copy.app.close}
            </button>
          </div>
        </div>
      ) : (
        <form
          className="dialog-body"
          // Only a press on "Skicka svaret" sends. A browser submits a form when Enter
          // is pressed on an answer, and that must never send for the reviewer.
          onSubmit={(event) => event.preventDefault()}
        >
          <fieldset className="closing-answers">
            <legend>
              <h2 id="closing-title" ref={heading} tabIndex={-1}>
                {c.question}
              </h2>
            </legend>
            {REVIEW_ANSWERS.map((value) => (
              <label key={value} className="closing-answer">
                <input type="radio" name="closing-answer" value={value} checked={answer === value} onChange={() => setAnswer(value)} />
                <span>{c.answers[value]}</span>
              </label>
            ))}
          </fieldset>
          <div className="field closing-why">
            <label htmlFor="closing-why">{c.whyLabel}</label>
            <p id="closing-why-help" className="closing-help">
              {c.whyHelp}
            </p>
            <textarea id="closing-why" aria-describedby="closing-why-help" maxLength={MAX_WHY} value={why} onChange={(event) => setWhy(event.target.value)} />
          </div>
          {failure !== null && (
            <div className="closing-failed">
              <p className="error" role="alert">
                {failure}
              </p>
              <button type="button" className="btn btn-secondary btn-small" disabled={marks.length === 0} onClick={() => saveReviewCsv(marks)}>
                {copy.review.saveCsv}
              </button>
            </div>
          )}
          <p className="closing-goes">{c.goesTo}</p>
          <div className="closing-choice">
            <button type="button" className="btn btn-secondary" disabled={phase === "sending"} onClick={send}>
              {c.send}
            </button>
            <button type="button" className="btn btn-secondary" onClick={close}>
              {c.skip}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** The card that opens the closing sheet: at the top of Översikt, and on the review screen. */
export function ClosingCard(): ReactElement {
  const c = useCopy().copy.closing;
  const [open, setOpen] = useState(false);
  return (
    <div className="closing-card">
      <button type="button" className="closing-open" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span>{c.card}</span>
        <ArrowIcon />
      </button>
      {open && <ClosingSheet onClose={() => setOpen(false)} />}
    </div>
  );
}
