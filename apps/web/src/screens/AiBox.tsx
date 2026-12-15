import type { ReactElement } from "react";
import { localModelBuilt } from "../ai/localModel";
import { aiBoxLine } from "../ai/offer";
import type { ReadingState } from "../ai/reading";
import { cloudBuild } from "../build";
import { aiCounts, type Paragraph } from "../model/noteText";
import { hrefFor } from "../router";
import { useCopy } from "../ui";

/** The way a note's words would be explained, as the route line names it. */
export type AiRoute = { kind: "none" } | { kind: "own"; shortName: string } | { kind: "test" };

type Own = { name: string; shortName: string } | null;

// Only in the build made for a model on this computer: one quiet button, then
// one line that says what the AI did.
function AiSwitch({ state, paragraphs, onStart }: { state: ReadingState; paragraphs: readonly Paragraph[]; onStart: () => void }): ReactElement {
  const { copy } = useCopy();
  const n = copy.note;
  if (state.phase === "done") {
    const { explained, hidden } = aiCounts(paragraphs, state.reading.answers);
    return (
      <div className="ai-read" aria-live="polite">
        <p className="ai-line">
          {n.aiCounts(explained, hidden)} <a href={hrefFor.review}>{copy.review.see}</a>
        </p>
      </div>
    );
  }
  return (
    <div className="ai-read" aria-live="polite">
      <button type="button" className="btn btn-secondary btn-small" disabled={state.phase === "reading"} onClick={onStart}>
        {state.phase === "reading" ? n.aiReading : n.aiRead}
      </button>
      {(state.phase === "down" || state.phase === "failed") && <p className="ai-line">{n.aiDown}</p>}
    </div>
  );
}

// Only in the online build: the offer while words are missing, then one line
// that says what came of it. The offer only opens a sheet; the note leaves from
// the yes sheet, after its own "Skicka".
function CloudStatus({
  state,
  paragraphs,
  missing,
  tooLong,
  own,
  onExplain,
  onKeyAgain,
}: {
  state: ReadingState;
  paragraphs: readonly Paragraph[];
  missing: number;
  tooLong: boolean;
  own: Own;
  onExplain: () => void;
  onKeyAgain: () => void;
}): ReactElement | null {
  const { copy } = useCopy();
  const n = copy.note;
  const line = (text: string): ReactElement => <p className="ai-line">{text}</p>;
  if (state.phase === "idle") {
    if (missing === 0) return null;
    // A note that is too long is said so before anything could be sent.
    return tooLong ? (
      line(n.cloudFailed["too-long"])
    ) : (
      <button type="button" className="btn btn-primary" onClick={onExplain}>
        {n.aiOfferButton}
      </button>
    );
  }
  if (state.phase === "reading") return line(n.aiReadingBy(own?.name ?? "Berget AI"));
  if (state.phase === "done") {
    const { explained, hidden } = aiCounts(paragraphs, state.reading.answers);
    return (
      <p className="ai-line">
        {n.aiCounts(explained, hidden)} <a href={hrefFor.review}>{copy.review.see}</a>
      </p>
    );
  }
  const failure = state.phase === "failed" ? state.failure : "down";
  if (failure === "key") {
    return (
      <p className="ai-line">
        {n.providerFailed.key()}{" "}
        <button type="button" className="link-button" onClick={onKeyAgain}>
          {n.providerKeyAgain}
        </button>
      </p>
    );
  }
  if (failure === "credit" || failure === "busy" || own !== null) {
    const ownFailure = failure === "paused" || failure === "limited" || failure === "invite" ? "down" : failure;
    return line(n.providerFailed[ownFailure](own?.shortName ?? "Berget"));
  }
  return line(n.cloudFailed[failure]);
}

/**
 * The AI box, in the same place on every note: what the glossary explains,
 * what is still missing, and, online, which way would explain it and where to
 * change that. The build for a model on this computer has its switch here.
 */
export function AiBox({
  state,
  paragraphs,
  known,
  missing,
  tooLong,
  route,
  own,
  onExplain,
  onChoose,
  onKeyAgain,
  onLocalStart,
}: {
  state: ReadingState;
  paragraphs: readonly Paragraph[];
  known: number;
  missing: number;
  tooLong: boolean;
  route: AiRoute;
  own: Own;
  onExplain: () => void;
  onChoose: () => void;
  onKeyAgain: () => void;
  onLocalStart: () => void;
}): ReactElement | null {
  const b = useCopy().copy.note.box;
  const first = aiBoxLine(known, missing);
  // A build with no way to AI shows the line alone. For one word it says nothing
  // the hint above does not: that word is the one to press.
  if (!localModelBuilt && !cloudBuild && first === "all-known" && known === 1) return null;
  return (
    <section className="ai-box">
      <p className="ai-box-line">{first === "missing" ? b.missing(missing) : first === "all-known" ? b.allKnown(known) : b.noWords}</p>
      {localModelBuilt && <AiSwitch state={state} paragraphs={paragraphs} onStart={onLocalStart} />}
      {cloudBuild && (
        <>
          <div className="ai-read" aria-live="polite">
            <CloudStatus state={state} paragraphs={paragraphs} missing={missing} tooLong={tooLong} own={own} onExplain={onExplain} onKeyAgain={onKeyAgain} />
          </div>
          {state.phase !== "reading" && (
            <p className="ai-route">
              <span>{route.kind === "none" ? b.routeNone : route.kind === "own" ? b.routeOwn(route.shortName) : b.routeTest}</span>{" "}
              <button type="button" className="link-button" onClick={onChoose}>
                {route.kind === "none" ? b.choose : b.change}
              </button>
            </p>
          )}
        </>
      )}
    </section>
  );
}
