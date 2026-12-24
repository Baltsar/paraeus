import { useEffect, useRef, useState, type ReactElement } from "react";
import { pageLinesIn, type SourceDocument } from "@paraeus/core";
import { cloudBuild, reviewBuild } from "../build";
import { clearHandedText, peekHandedText } from "../intake/handoff";
import { go, hrefFor } from "../router";
import { useApp } from "../state/app";
import { GapIcon, useCopy } from "../ui";
import { Shelf } from "./Shelf";

type Draft = { document: SourceDocument; date: string; title: string };

const toDrafts = (found: SourceDocument[]): Draft[] | null =>
  found.length === 0 ? null : found.map((document) => ({ document, date: document.date ?? "", title: document.title ?? "" }));

// Step 2 of onboarding: one note, no install. What the parser could not read
// stays empty and is asked for; nothing is guessed.
export function Paste(): ReactElement {
  const { copy } = useCopy();
  const { actions } = useApp();
  // Text put in on the first screen opens here at the confirm step, or, when
  // no note is found in it, in the box with the reason beside it.
  const [handed] = useState<Draft[] | null | undefined>(() => {
    const given = peekHandedText();
    return given === null ? undefined : toDrafts(actions.previewPaste(given));
  });
  const [text, setText] = useState(() => peekHandedText() ?? "");
  const [drafts, setDrafts] = useState<Draft[] | null>(handed ?? null);
  const [error, setError] = useState<string | null>(handed === null ? copy.messages.pasteEmpty : null);
  const [busy, setBusy] = useState(false);
  useEffect(() => clearHandedText(), []);
  const p = copy.paste;
  const foundHeading = useRef<HTMLHeadingElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const shown = useRef(false);
  // Moving between the text and the confirm step moves focus with it.
  // Text from the first screen arrives at the confirm step, and App moves focus
  // to main after this screen's effects, so the heading takes it a frame later.
  useEffect(() => {
    if (drafts === null) {
      if (shown.current) textArea.current?.focus();
      return;
    }
    shown.current = true;
    const frame = window.requestAnimationFrame(() => foundHeading.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [drafts === null]);

  // The notes found in a text, as the confirm step shows them, or null when there are none.
  const draftsOf = (pasted: string): Draft[] | null => {
    const found = toDrafts(actions.previewPaste(pasted));
    setError(found === null ? copy.messages.pasteEmpty : null);
    return found;
  };

  const commit = async (confirmed: Draft[], pasted: string): Promise<void> => {
    setBusy(true);
    const outcome = await actions.commitPaste(
      confirmed.map((draft) => ({
        document: draft.document,
        date: /^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? draft.date : null,
        title: draft.title.trim() === "" ? null : draft.title.trim(),
      })),
      pasted,
    );
    setBusy(false);
    if (outcome.ok) {
      // Straight to the note they just pasted: that is what they came for.
      go(outcome.firstId === undefined ? hrefFor.overview : hrefFor.note(outcome.firstId));
    } else {
      setError(outcome.message);
    }
  };

  const read = (): void => {
    const found = draftsOf(text);
    if (found !== null) setDrafts(found);
  };

  const save = async (): Promise<void> => {
    if (drafts === null) return;
    await commit(drafts, text);
  };

  // A note from the shelf takes the same path as its text pasted here and
  // saved just as it was read: nothing is filled in for it.
  const openFromShelf = (pasted: string): void => {
    const found = draftsOf(pasted);
    if (found !== null) void commit(found, pasted);
  };

  return (
    <div className="wrap stack-lg" style={{ maxWidth: 760 }}>
      <header className="stack">
        <span className="label">{copy.welcome.ways.paste.time}</span>
        <h1>{p.title}</h1>
        <ol className="steps">
          {p.steps.map((step) => (
            <li key={step}>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </header>

      {drafts === null && reviewBuild && <Shelf onOpen={openFromShelf} busy={busy} />}

      {drafts === null ? (
        <section className="stack">
          {/* Said before the text goes in. The online build can send a note later, on a yes. */}
          <p className="trust">{cloudBuild ? p.notYet : p.local}</p>
          <label className="label" htmlFor="paste-text">
            {p.label}
          </label>
          <textarea
            ref={textArea}
            id="paste-text"
            className="paste"
            placeholder={p.placeholder}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {error !== null && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={read} disabled={text.trim() === ""}>
              {p.read}
            </button>
          </div>
        </section>
      ) : (
        <section className="stack" aria-live="polite">
          <h2 ref={foundHeading} tabIndex={-1}>
            {p.found(drafts.length)}
          </h2>
          {pageLinesIn(text) > 0 && <p className="muted">{p.pageLines(pageLinesIn(text))}</p>}
          {drafts.map((draft, index) => (
            <div key={`${draft.document.id}-${index}`} className="sheet stack">
              <div className="row" style={{ alignItems: "flex-end" }}>
                <div className="field">
                  <label className="label" htmlFor={`date-${index}`}>
                    {p.date}
                  </label>
                  <input
                    id={`date-${index}`}
                    type="date"
                    value={draft.date}
                    onChange={(event) =>
                      setDrafts((current) => current?.map((item, at) => (at === index ? { ...item, date: event.target.value } : item)) ?? null)
                    }
                  />
                </div>
                <div className="field" style={{ flex: "1 1 220px" }}>
                  <label className="label" htmlFor={`title-${index}`}>
                    {p.type}
                  </label>
                  <input
                    id={`title-${index}`}
                    type="text"
                    placeholder={p.typeMissing}
                    value={draft.title}
                    onChange={(event) =>
                      setDrafts((current) => current?.map((item, at) => (at === index ? { ...item, title: event.target.value } : item)) ?? null)
                    }
                  />
                </div>
              </div>
              {draft.date === "" && (
                <p className="empty">
                  <GapIcon />
                  <span>{p.dateMissing}</span>
                </p>
              )}
              <p className="record" style={{ fontSize: "1.05rem" }}>
                {draft.document.text.length > 360 ? `${draft.document.text.slice(0, 360)} …` : draft.document.text}
              </p>
            </div>
          ))}
          {error !== null && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
              {p.save}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDrafts(null)}>
              {p.back}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
