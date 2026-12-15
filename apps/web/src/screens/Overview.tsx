import type { ReactElement } from "react";
import type { SourceDocument } from "@paraeus/core";
import { cloudBuild } from "../build";
import { formatDate } from "../copy";
import { demoOnly } from "../online/invite";
import { hrefFor, type Behind } from "../router";
import { useApp } from "../state/app";
import { CarefulIcon, GapIcon, QuestionIcon, useCopy } from "../ui";
import { BodyMap } from "./BodyMap";
import { ClosingCard, useReadingDoneInTab } from "./ClosingSheet";
import { NextStep } from "./NextStep";

// A note opened here lies over this page.
const OVERVIEW: Behind = { name: "overview" };

// The character sheet: the latest note first (the carrot), then the next
// questions on one sheet, with the body beside them; under them one sheet with
// the whole timeline, the words still unexplained and the next step. So the
// page holds four things, and the first view three: the note, the questions and
// the body.
// Online, once a reading has finished in this tab, the closing card comes first.
export function Overview(): ReactElement {
  const { copy } = useCopy();
  const { state } = useApp();
  const readingDone = useReadingDoneInTab();
  const index = state.index;
  if (index === null) return <div className="wrap muted">{copy.overview.noNote}</div>;
  const o = copy.overview;

  const latest = index.latest;
  const termCount = (document: SourceDocument): number => {
    const terms = new Set<string>();
    for (const sentence of index.sentencesByDoc.get(document.id) ?? []) {
      for (const annotation of index.annotationsBySentence.get(sentence.id) ?? []) {
        if (annotation.kind === "term" && annotation.value !== null) terms.add(annotation.value);
      }
    }
    return terms.size;
  };
  const hasHedge = (document: SourceDocument): boolean =>
    (index.sentencesByDoc.get(document.id) ?? []).some((sentence) =>
      (index.annotationsBySentence.get(sentence.id) ?? []).some((annotation) => annotation.kind === "hedge"),
    );
  const questionsFor = (document: SourceDocument): number => index.questions.filter((question) => question.documentId === document.id).length;
  const latestText = latest === null ? "" : (index.sentencesByDoc.get(latest.id) ?? []).slice(0, 3).map((sentence) => sentence.text).join(" ");

  return (
    <div className="wrap overview">
      <h1 className="visually-hidden">{copy.nav.overview}</h1>
      <div className="stack-lg">
        {cloudBuild && readingDone && !demoOnly() && <ClosingCard />}
        <section aria-labelledby="latest-title" className="stack">
          <h2 id="latest-title" className="label">
            {o.latest}
          </h2>
          {latest === null ? (
            <p className="muted">{o.noNote}</p>
          ) : (
            <article className="sheet sheet-raised stack">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="label">{formatDate(latest.date, copy, copy.note.noDate)}</span>
                {latest.issuer !== null && <span className="muted" style={{ fontSize: "var(--t-small)" }}>{latest.issuer}</span>}
              </div>
              <h3>{latest.title ?? "Anteckning"}</h3>
              {latestText === "" ? (
                <p className="empty">
                  <GapIcon />
                  <span>{copy.note.empty}</span>
                </p>
              ) : (
                <p className="record" style={{ fontSize: "1.12rem" }} lang="sv">
                  {latestText}
                </p>
              )}
              <div className="row">
                {termCount(latest) > 0 && <span className="pill">{o.explained(termCount(latest))}</span>}
                {hasHedge(latest) && (
                  <span className="pill" data-kind="careful">
                    <CarefulIcon size={12} /> {copy.note.careful}
                  </span>
                )}
                {questionsFor(latest) > 0 && (
                  <span className="pill" data-kind="question">
                    <QuestionIcon size={12} /> {o.questionCount(questionsFor(latest))}
                  </span>
                )}
              </div>
              <a className="btn btn-primary" href={hrefFor.noteOn(OVERVIEW, latest.id)} style={{ justifySelf: "start" }}>
                {o.open}
              </a>
            </article>
          )}
        </section>

        <section aria-labelledby="questions-title" className="stack">
          {/* One way on to Mina frågor, beside the heading, whatever the count. */}
          <div className="section-title">
            <h2 id="questions-title">{o.questions}</h2>
            {index.questions.length > 0 && (
              <a href={hrefFor.questions}>{index.questions.length > 3 ? o.allQuestions(index.questions.length) : copy.questions.title}</a>
            )}
          </div>
          {index.questions.length === 0 ? (
            <p className="empty">
              <GapIcon />
              <span>{o.noQuestions}</span>
            </p>
          ) : (
            <div className="questions-sheet">
              {index.questions.slice(0, 3).map((question) => {
                const document = index.byId.get(question.documentId);
                return (
                  <div key={question.sentenceId} className="question">
                    <p lang="sv">{question.text}</p>
                    {document !== undefined && (
                      <a href={hrefFor.noteOn(OVERVIEW, document.id)}>
                        {document.title ?? "Anteckning"}, {formatDate(document.date, copy, copy.note.noDate)}
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* The whole record and what comes after it, on one sheet. */}
        <div className="sheet overview-record">
          <section aria-labelledby="timeline-title" className="stack">
            <div className="section-title">
              <h2 id="timeline-title">{o.timeline}</h2>
              <span className="muted">{index.documents.length}</span>
            </div>
            <ol className="timeline">
              {index.documents.map((document) => (
                <li key={document.id}>
                  <a href={hrefFor.noteOn(OVERVIEW, document.id)}>
                    <span className="date">{formatDate(document.date, copy, copy.note.noDate)}</span>
                    <span>
                      <span style={{ fontWeight: 650 }} lang="sv">
                        {document.title ?? "Anteckning"}
                      </span>
                      {document.issuer !== null && <span className="issuer"> · {document.issuer}</span>}
                    </span>
                    <span className="row" style={{ gap: 6 }}>
                      {hasHedge(document) && (
                        <span className="pill" data-kind="careful">
                          <CarefulIcon size={12} /> {copy.note.careful}
                        </span>
                      )}
                      {questionsFor(document) > 0 && (
                        <span className="pill" data-kind="question">
                          <QuestionIcon size={12} /> {o.questionCount(questionsFor(document))}
                        </span>
                      )}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
            <div className="row">
              <a className="btn btn-small btn-secondary" href={hrefFor.import}>
                {o.addMore}
              </a>
              <a className="btn btn-small btn-secondary" href={hrefFor.paste}>
                {o.pasteMore}
              </a>
            </div>
          </section>
          <section aria-labelledby="unknown-title" className="stack">
            <h2 id="unknown-title" style={{ fontSize: "var(--t-h3)" }}>
              {o.unknown}
            </h2>
            {index.unknown.length === 0 ? (
              <p className="muted">{o.noUnknown}</p>
            ) : (
              <>
                <p className="muted">{o.unknownHint}</p>
                <p className="row" style={{ gap: 6 }}>
                  {index.unknown.map((word) => (
                    <span key={word} className="pill" lang="sv">
                      {word}
                    </span>
                  ))}
                </p>
              </>
            )}
          </section>
          <NextStep />
        </div>
      </div>

      <aside className="overview-side">
        <section aria-labelledby="body-title" className="sheet stack">
          <h2 id="body-title" style={{ fontSize: "var(--t-h3)" }}>
            {o.body}
          </h2>
          <BodyMap regions={index.regions} />
        </section>
      </aside>
    </div>
  );
}
