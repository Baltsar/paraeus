import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import type { Question } from "@paraeus/core";
import { formatDate } from "../copy";
import { hrefFor, type Behind } from "../router";
import { useApp } from "../state/app";
import { addOwnQuestion, removeOwnQuestion, toggleQuestion, useMyQuestions } from "../state/myQuestions";
import { useCopy } from "../ui";

// A note opened here lies over this page, and closing it comes back here.
const QUESTIONS: Behind = { name: "questions" };

// Goal M3: leave with questions you would really ask. Your list is the one you
// build: nothing is chosen for you, your own questions have a place, and the
// record's suggestions wait below. On paper, only the list, the date and where
// the questions came from.
export function Questions(): ReactElement {
  const { copy } = useCopy();
  const { state } = useApp();
  const mine = useMyQuestions();
  const [draft, setDraft] = useState("");
  const listTitle = useId();
  const suggestionsTitle = useId();
  const q = copy.questions;
  const index = state.index;
  const all = index?.questions ?? [];
  const bySentence = new Map(all.map((question): [string, Question] => [question.sentenceId, question]));
  // In the order chosen. A stored id that no longer names a question is left out.
  const chosen = mine.chosen.map((id) => bySentence.get(id)).filter((question): question is Question => question !== undefined);
  const suggestions = all.filter((question) => !mine.chosen.includes(question.sentenceId));
  const listed = chosen.length + mine.own.length;
  const ownInput = useRef<HTMLInputElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const ownRemoveButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const suggestButtons = useRef(new Map<string, HTMLButtonElement>());
  // Pressing a remove or add button takes that button out of the page with the
  // row it stood in; without this the keyboard focus falls to the top of the
  // page. Focus instead goes to the button that takes its place in the list,
  // and to the own-question field when the list runs out.
  const focusNext = useRef<{ list: "chosen" | "own" | "suggestions"; at: number } | null>(null);
  useEffect(() => {
    const wish = focusNext.current;
    if (wish === null) return;
    focusNext.current = null;
    if (wish.list === "chosen") {
      const target = chosen[Math.min(wish.at, chosen.length - 1)];
      (target !== undefined ? removeButtons.current.get(target.sentenceId) : ownInput.current)?.focus();
    } else if (wish.list === "own") {
      (ownRemoveButtons.current[Math.min(wish.at, mine.own.length - 1)] ?? ownInput.current)?.focus();
    } else {
      const target = suggestions[Math.min(wish.at, suggestions.length - 1)];
      (target !== undefined ? suggestButtons.current.get(target.sentenceId) : ownInput.current)?.focus();
    }
  }, [chosen, suggestions, mine.own]);

  // What the question is about, and the note it comes from, which opens over this page.
  const about = (question: Question): ReactElement | null => {
    const document = index?.byId.get(question.documentId);
    if (question.phrase === null && document === undefined) return null;
    return (
      <small className="ask-about">
        {question.phrase !== null && <span lang="sv">{q.about(question.phrase)}</span>}
        {question.phrase !== null && document !== undefined && " · "}
        {document !== undefined && (
          <a href={hrefFor.noteOn(QUESTIONS, document.id)} lang="sv">
            {document.title ?? "Anteckning"}
          </a>
        )}
        {/* Titles repeat in a record: on paper, where there is no link, the date says which note. */}
        {document !== undefined && <span className="print-only">, {formatDate(document.date, copy, copy.note.noDate)}</span>}
      </small>
    );
  };

  const addDraft = (): void => {
    const text = draft.trim();
    if (text === "") return;
    void addOwnQuestion(text).then((added) => {
      if (added) setDraft("");
    });
  };

  return (
    <div className="wrap my-page stack-lg">
      <header className="stack no-print">
        <h1>{q.title}</h1>
        <p className="lead">{q.lead}</p>
      </header>
      <h1 className="print-only" style={{ fontSize: "20pt" }}>
        {q.printHeading} · {formatDate(new Date().toISOString().slice(0, 10), copy, "")}
      </h1>

      {/* Your list, your own question and print, on one sheet. */}
      <div className="sheet my-panel">
        <section className="my-questions" aria-labelledby={listTitle}>
          <h2 id={listTitle} className="visually-hidden">
            {q.title}
          </h2>
          {listed === 0 ? (
            <p className="my-empty">{q.empty}</p>
          ) : (
            <ul className="my-list">
              {chosen.map((question, at) => (
                <li key={question.sentenceId} className="my-row">
                  <span className="my-ask">
                    <span className="ask-text" lang="sv">
                      {question.ask}
                    </span>
                    {about(question)}
                  </span>
                  <button
                    type="button"
                    className="my-remove no-print"
                    aria-label={`${q.remove}: ${question.ask}${question.phrase === null ? "" : ` (${q.about(question.phrase)})`}`}
                    ref={(button) => {
                      if (button === null) removeButtons.current.delete(question.sentenceId);
                      else removeButtons.current.set(question.sentenceId, button);
                    }}
                    onClick={() => {
                      focusNext.current = { list: "chosen", at };
                      void toggleQuestion(question.sentenceId).then((saved) => {
                        if (!saved) focusNext.current = null;
                      });
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
              {mine.own.map((text, at) => (
                <li key={`own-${at}-${text}`} className="my-row">
                  <span className="my-ask">
                    <span className="ask-text">{text}</span>
                  </span>
                  <button
                    type="button"
                    className="my-remove no-print"
                    aria-label={`${q.remove}: ${text}`}
                    ref={(button) => {
                      ownRemoveButtons.current[at] = button;
                    }}
                    onClick={() => {
                      focusNext.current = { list: "own", at };
                      void removeOwnQuestion(at).then((saved) => {
                        if (!saved) focusNext.current = null;
                      });
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <form
          className="my-own no-print"
          onSubmit={(event) => {
            event.preventDefault();
            addDraft();
          }}
        >
          <input ref={ownInput} type="text" aria-label={q.ownPlaceholder} placeholder={q.ownPlaceholder} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="btn btn-secondary" disabled={draft.trim() === ""}>
            {q.add}
          </button>
        </form>

        <div className="row no-print">
          <button type="button" className="btn btn-primary" onClick={() => window.print()} disabled={listed === 0}>
            {q.print}
          </button>
        </div>
      </div>

      {suggestions.length > 0 && (
        <section className="my-suggestions no-print" aria-labelledby={suggestionsTitle}>
          <h2 id={suggestionsTitle} className="my-section-title">
            {q.suggestions(suggestions.length)}
          </h2>
          <ul className="my-list">
            {suggestions.map((question, at) => (
              <li key={question.sentenceId} className="my-row">
                <span className="my-ask">
                  <span className="ask-text" id={`${suggestionsTitle}-${at}`} lang="sv">
                    {question.ask}
                  </span>
                  {about(question)}
                </span>
                <button
                  type="button"
                  className="ask-toggle"
                  aria-describedby={`${suggestionsTitle}-${at}`}
                  ref={(button) => {
                    if (button === null) suggestButtons.current.delete(question.sentenceId);
                    else suggestButtons.current.set(question.sentenceId, button);
                  }}
                  onClick={() => {
                    focusNext.current = { list: "suggestions", at };
                    void toggleQuestion(question.sentenceId).then((saved) => {
                      if (!saved) focusNext.current = null;
                    });
                  }}
                >
                  {q.addSuggestion}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="my-origin no-print">{q.origin}</p>
      <p className="print-only muted">{q.printFooter}</p>
    </div>
  );
}
