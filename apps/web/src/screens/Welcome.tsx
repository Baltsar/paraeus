import type { ReactElement } from "react";
import { formatDate } from "../copy";
import { HERO_CASE } from "../entry/heroCase";
import { BACK_STILL, TurningFigure, useTurn } from "../entry/TurningFigure";
import { Intake } from "../intake/Intake";
import { hrefFor, goToTop } from "../router";
import { useApp } from "../state/app";
import { CarefulIcon, QuestionIcon, useCopy } from "../ui";

// The second question the made-up record gets about the lower back. It only
// fills the small picture of the questions step, beside the one the hero shows.
const OTHER_QUESTION = "Behöver det följas upp igen, och i så fall när?";

// The first screen says in three sentences what people have today, what is
// missing and what Paraeus does, and shows it as the product shows it: one line
// of a made-up record, its hard word explained and the question to bring. The way
// in is one slip: the box that takes whatever the person has, with where it is
// read and that nothing is sent without a yes, and under it the made-up record
// and the way to the whole one. Under it all, the three steps from a note to the
// questions. Nothing here is sent anywhere.
export function Welcome(): ReactElement {
  const { copy } = useCopy();
  const { actions } = useApp();
  const turn = useTurn();
  const w = copy.welcome;
  const hero = HERO_CASE;
  const date = formatDate(hero.date, copy, copy.note.noDate);
  // The line is about the lower back, so the demo opens there, whichever side the figure shows.
  const startDemo = (): void => {
    actions.startDemo();
    goToTop(hrefFor.bodyAt(hero.region));
  };

  return (
    <div className="wrap">
      <section className="entry" aria-labelledby="welcome-title" data-back={turn.region === hero.region}>
        <div className="entry-intro">
          <h1 id="welcome-title">{w.title}</h1>
          <p className="entry-lead">{w.lead}</p>
        </div>
        <div className="entry-body">
          <TurningFigure turn={turn} />
        </div>
        <div className="entry-line">
          <div className="entry-card entry-record">
            <p className="entry-card-head">
              <span className="label">{w.says}</span>
              <span className="atlas-count">
                <span lang="sv">{hero.title}</span> · {date}
              </span>
            </p>
            <p className="entry-says" lang="sv">
              {hero.parts.map((part, at) => {
                if (part.kind === "term") return <mark key={at} className="entry-word">{part.text}</mark>;
                if (part.kind === "careful")
                  return (
                    <span key={at}>
                      <mark className="careful-word">{part.text}</mark>
                      <span className="careful-mark" title={copy.note.careful}>
                        <CarefulIcon size={13} />
                        <span className="visually-hidden"> ({copy.note.careful})</span>
                      </span>
                    </span>
                  );
                return part.text;
              })}
            </p>
          </div>
          <div className="entry-card entry-means">
            <p className="label">{w.means}</p>
            <p lang="sv">
              <strong>{hero.term}</strong> {hero.explain}
            </p>
            <small className="b1-source" data-source="glossary">
              {copy.note.termSource}
              {hero.reviewed ? "" : ` · ${copy.note.unreviewed}`}
            </small>
          </div>
          <div className="entry-card entry-ask">
            <p className="label">
              <QuestionIcon size={15} />
              <span>{w.ask}</span>
            </p>
            <p className="entry-question" lang="sv">
              {hero.question}
            </p>
            <small>
              {copy.questions.from}: <span lang="sv">{hero.title}</span>, {date}
            </small>
          </div>
        </div>
        <div className="entry-actions">
          <Intake promise={w.trust} />
          <div className="entry-try">
            <button type="button" className="btn btn-primary btn-large" onClick={startDemo}>
              {w.demo}
            </button>
            <a className="entry-way" href={hrefFor.import}>
              {copy.intake.howTo}
            </a>
          </div>
        </div>
      </section>
      <section className="entry-steps" aria-labelledby="steps-title">
        <h2 id="steps-title">{w.steps.title}</h2>
        <ol>
          {w.steps.items.map((step, at) => (
            <li key={step.label} className="entry-step">
              <div className="entry-step-art" data-step={at + 1} aria-hidden="true">
                {at === 0 && (
                  <div className="entry-step-paste">
                    <p lang="sv">{hero.parts.map((part) => part.text).join("")}</p>
                    <span className="entry-step-caret" />
                  </div>
                )}
                {at === 1 && (
                  <div className="entry-step-niche">
                    <img src={BACK_STILL} alt="" width="900" height="1800" loading="lazy" decoding="async" draggable="false" />
                    <span className="entry-step-spot" />
                  </div>
                )}
                {at === 2 && (
                  <ul className="entry-step-checks">
                    <li data-chosen="true" lang="sv">
                      {hero.question}
                    </li>
                    <li data-chosen="false" lang="sv">
                      {OTHER_QUESTION}
                    </li>
                  </ul>
                )}
              </div>
              <p className="label">{step.label}</p>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
