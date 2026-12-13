import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactElement } from "react";
import {
  asideOf,
  isTranslationReviewed,
  maskForCopy,
  translationUnreviewedMark,
  unknownTerms,
  type Annotation,
  type Aside,
  type ExplanationLanguage,
  type Sentence,
  type SourceDocument,
} from "@paraeus/core";
import { cloudBuild, reviewBuild } from "../build";
import { firstAiExplanation, tooLongForCloud } from "../ai/offer";
import { providerById } from "../ai/providers";
import { readingBy, useAiReading, type ReadingSource } from "../ai/reading";
import { nextSheet, takeAskOnArrival } from "../ai/route";
import { useReview, type Mark } from "../ai/review";
import { formatDate } from "../copy";
import { B1, playedInTab, playOnce } from "../motion/once";
import { knownTermCount, noteParagraphs, unexplainedAfterAi, type Paragraph, type Segment } from "../model/noteText";
import { currentInvite, demoOnly } from "../online/invite";
import { go, hrefFor, noteReturn } from "../router";
import { chooseRoute, getAiSettings, loadAiSettings, removeKey, useAiSettings } from "../state/aiSettings";
import { PACKS, useApp } from "../state/app";
import { toggleQuestion, useMyQuestions } from "../state/myQuestions";
import { ArrowIcon, CarefulIcon, GapIcon, regionName, useCopy } from "../ui";
import { AiBox, type AiRoute } from "./AiBox";
import { noteReadingDone } from "./ClosingSheet";
import { ChoiceSheet } from "./ChoiceSheet";
import { ConsentSheet, type ConsentRoute } from "./ConsentSheet";
import { CopySheet } from "./CopySheet";
import { sourceLine } from "./sourceLine";
import { UsefulBox } from "./UsefulBox";

type Term = Extract<Segment, { kind: "term" }>;

// The languages an explanation can be shown in, each in its own words. Swedish
// is the record's own; Arabic reads right to left.
const EXPLAIN_LANGUAGES: readonly { code: "sv" | ExplanationLanguage; native: string; dir?: "rtl" }[] = [
  { code: "sv", native: "Svenska" },
  { code: "ar", native: "العربية", dir: "rtl" },
  { code: "es", native: "Español" },
];

// The word a mark names: the note's own spelling for the AI, the glossary's entry otherwise.
const wordOf = (term: Term): string => (term.source === "ai" ? term.text : term.value);

// Each source has an edge of its own, so the AI is never styled like the
// glossary: solid for the glossary, double for a short form, dashed for AI.
const edgeOf = (term: Term): "glossary" | "short" | "ai" => (term.source === "ai" ? "ai" : term.shortForm ? "short" : "glossary");

// Under each explanation, in the build made for a model on this computer: the
// reviewer says right, wrong, or writes what it should say. Pressing a chosen
// answer again takes it back.
function Marks({ term, service }: { term: Term; service: string | null }): ReactElement {
  const r = useCopy().copy.review;
  const { marks, mark, unmark } = useReview();
  const word = wordOf(term);
  const current = marks.find((m) => m.word === word && m.explain === term.explain) ?? null;
  const [draft, setDraft] = useState<string | null>(null);

  const set = (verdict: Mark["verdict"], changedTo: string | null): void =>
    mark({
      word,
      explain: term.explain,
      source: term.source,
      status: term.status,
      // Only an AI explanation from a service has one: the glossary's and the
      // local model's have none, whatever the visible label falls back to.
      service: term.source === "ai" ? service : null,
      shortForm: term.shortForm,
      verdict,
      changedTo,
      at: new Date().toISOString(),
    });
  const toggle = (verdict: "right" | "wrong"): void => {
    setDraft(null);
    if (current?.verdict === verdict) unmark(word, term.explain);
    else set(verdict, null);
  };
  const answer = (verdict: Mark["verdict"], label: string, onClick: () => void): ReactElement => {
    const chosen = current?.verdict === verdict;
    return (
      <button type="button" className="btn btn-small btn-secondary" aria-pressed={chosen} onClick={onClick}>
        {chosen && <span className="visually-hidden">{r.chosen} </span>}
        {label}
      </button>
    );
  };

  return (
    <div className="explain-review" aria-live="off">
      <div className="explain-marks" role="group" aria-label={r.question}>
        {answer("right", r.right, () => toggle("right"))}
        {answer("wrong", r.wrong, () => toggle("wrong"))}
        {answer("changed", r.change, () => setDraft(current?.changedTo ?? term.explain))}
      </div>
      {draft !== null ? (
        <form
          className="explain-change"
          onSubmit={(event) => {
            event.preventDefault();
            const text = draft.trim();
            if (text === "") return;
            set("changed", text);
            setDraft(null);
          }}
        >
          <label className="field">
            <span className="label">{r.yourText}</span>
            <input type="text" value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus />
          </label>
          <span className="row" style={{ gap: "var(--s-2)" }}>
            <button type="submit" className="btn btn-small btn-secondary" disabled={draft.trim() === ""}>
              {r.save}
            </button>
            <button type="button" className="btn btn-small btn-quiet" onClick={() => setDraft(null)}>
              {r.cancel}
            </button>
          </span>
        </form>
      ) : (
        current?.verdict === "changed" && (
          <p className="explain-changed" lang="sv">
            <span className="label">{r.yourText}</span> {current.changedTo}
          </p>
        )
      )}
    </div>
  );
}

// The places a note names, in reading order, each with why it is aside when
// every mention of it is: the note rules it out, or it is a relative's.
const placesOf = (sentences: readonly Sentence[], annotations: readonly Annotation[]): Map<string, Aside | null> => {
  const texts = new Map(sentences.map((sentence): [string, string] => [sentence.id, sentence.text]));
  const places = new Map<string, Aside | null>();
  const regions = annotations.filter((annotation) => annotation.kind === "region");
  for (const annotation of regions) {
    if (annotation.value === null) continue;
    const inSentence = regions.filter((region) => region.sentenceId === annotation.sentenceId);
    const aside = asideOf(texts.get(annotation.sentenceId) ?? "", annotation, inSentence);
    const seen = places.get(annotation.value);
    if (seen === undefined || aside === null) places.set(annotation.value, aside);
    else if (seen !== null && seen !== aside) places.set(annotation.value, "ruled-out");
  }
  return places;
};

// The words the AI explained in this note, each once.
const aiWordCount = (paragraphs: readonly Paragraph[]): number =>
  new Set(paragraphs.flatMap((paragraph) => paragraph.segments.filter((segment): segment is Term => segment.kind === "term" && segment.source === "ai").map((segment) => segment.text.toLowerCase()))).size;

/**
 * One note, in one column: when and by whom, the record with its words, the
 * AI box, the questions to bring, the places on the body, whether it helped,
 * and a quiet way to copy the text. Nothing else.
 */
export function Note({ id }: { id: string }): ReactElement {
  const { copy, language } = useCopy();
  const { state } = useApp();
  const mine = useMyQuestions();
  const asksTitle = useId();
  const [open, setOpen] = useState<string | null>(null);
  // The language the open explanation is shown in. Starts at the Swedish every time.
  const [explainLang, setExplainLang] = useState<"sv" | ExplanationLanguage>("sv");
  // The first word opened in the tab lifts and settles as plain words (B1);
  // every word after that opens as the still. Asked on the press.
  const [settling, setSettling] = useState<string | null>(null);
  const [copying, setCopying] = useState<SourceDocument | null>(null);
  // Which AI sheet is open. "route" is the choice opened from the route line,
  // which only chooses the way; "choice" is the one on the way to a yes. What
  // the yes sheet shows is what "Skicka" sends.
  const [sheet, setSheet] = useState<"none" | "choice" | "route" | "consent">("none");
  const settings = useAiSettings();
  const ownProvider = settings.route?.kind === "own" ? providerById(settings.route.provider) : undefined;
  const ownKey = settings.route?.kind === "own" ? settings.keys[settings.route.provider] : undefined;
  const source: ReadingSource = !cloudBuild
    ? { kind: "local" }
    : ownProvider !== undefined && ownKey !== undefined
      ? { kind: "own", provider: ownProvider, key: ownKey }
      : { kind: "test" };
  const consentRoute: ConsentRoute = source.kind === "own" ? { kind: "own", provider: source.provider } : { kind: "test" };
  const route: AiRoute =
    settings.route?.kind === "test" ? { kind: "test" } : ownProvider !== undefined ? { kind: "own", shortName: ownProvider.shortName } : { kind: "none" };
  const index = state.index;
  const document = index?.byId.get(id);
  // The build kind never changes while the app runs, so the hooks keep their order.
  const ai = useAiReading(document, source);
  // A cloud reading shows each word as soon as it is placed, tagged like the rest.
  const aiPlaced = ai.state.phase === "done" ? ai.state.reading.placed : ai.state.phase === "reading" ? (ai.state.partial?.placed ?? null) : null;
  // The AI label and the notice name the service that wrote the words shown,
  // not the way chosen since; before any reading, the way chosen now.
  const shownReading = ai.state.phase === "done" ? ai.state.reading : ai.state.phase === "reading" ? ai.state.partial : null;
  const writtenBy = shownReading?.by ?? readingBy(source);
  const aiShort = writtenBy?.shortName ?? "Berget";
  const masked = useMemo(() => (cloudBuild && document !== undefined ? maskForCopy(document) : null), [document]);

  const paragraphs = useMemo(
    () =>
      index === null || document === undefined
        ? []
        : noteParagraphs(document, index.sentencesByDoc.get(document.id) ?? [], index.annotationsBySentence, PACKS, aiPlaced ?? []),
    [index, document, aiPlaced],
  );
  const sentences = useMemo(() => (index === null || document === undefined ? [] : (index.sentencesByDoc.get(document.id) ?? [])), [index, document]);
  const annotations = useMemo(
    () => (index === null ? [] : sentences.flatMap((sentence) => index.annotationsBySentence.get(sentence.id) ?? [])),
    [index, sentences],
  );
  // The words still without an explanation, once the AI's are counted.
  const unknown = useMemo(() => unexplainedAfterAi(unknownTerms(sentences, annotations), paragraphs), [sentences, annotations, paragraphs]);
  const tooLong = masked !== null && tooLongForCloud(masked.text);
  // Read when arriving from the key screen: a yes is asked only for words to explain.
  const wantsReading = useRef(false);
  wantsReading.current = masked !== null && !tooLong && unknown.length > 0;

  // Once any reading in this tab has finished, Översikt shows the closing card.
  const readingDone = ai.state.phase === "done";
  useEffect(() => {
    if (cloudBuild && readingDone) noteReadingDone();
  }, [readingDone]);
  useEffect(() => {
    setExplainLang("sv");
  }, [open]);
  // Back from the key screen with "Klar": the yes sheet opens at once, once.
  useEffect(() => {
    if (cloudBuild && takeAskOnArrival(id) && wantsReading.current) setSheet("consent");
  }, [id]);
  // A key the service refused is gone: the next "Förklara med AI" asks again.
  const refused = ai.state.phase === "failed" && ai.state.failure === "key";
  const refusedProvider = ownProvider?.id;
  useEffect(() => {
    if (refused && refusedProvider !== undefined) void removeKey(refusedProvider);
  }, [refused, refusedProvider]);
  if (index === null || document === undefined) {
    return <p className="muted">{copy.overview.noNote}</p>;
  }
  // The key screen is a page of its own; "Klar" there brings this sheet back
  // over the page it lay on, at that page's scroll.
  const toKey = (): void => {
    noteReturn.set(id, window.location.hash, window.scrollY);
    go(hrefFor.key(id));
  };

  const n = copy.note;
  const questions = index.questions.filter((question) => question.documentId === document.id);
  const regions = [...placesOf(sentences, annotations)];
  const hasCareful = annotations.some((annotation) => annotation.kind === "hedge");
  const hasTerms = paragraphs.some((paragraph) => paragraph.segments.some((segment) => segment.kind === "term"));
  const meta = [formatDate(document.date, copy, n.noDate), document.author ?? document.issuer].filter((part) => part !== null).join(" · ");
  const fromRoute = sheet === "route";

  return (
    <div className="note-column">
      <header className="note-top">
        <p className="note-meta">{meta}</p>
        <h1 className="note-title" lang="sv">
          {document.title ?? "Anteckning"}
        </h1>
      </header>

      <div className="note-reading">
        {paragraphs.length === 0 ? (
          <p className="empty">
            <GapIcon />
            <span>{n.empty}</span>
          </p>
        ) : (
          <div className="record" lang="sv">
            {paragraphs.map((paragraph) => {
              const openTerm = paragraph.segments.find((segment): segment is Term => segment.kind === "term" && segment.key === open);
              const explanation = openTerm !== undefined && openTerm.explain !== "" ? openTerm : null;
              // The chosen language's text, or the Swedish when it has none.
              const translated = explanation !== null && explainLang !== "sv" ? explanation.translations?.[explainLang] : undefined;
              const shownLang = translated === undefined ? "sv" : explainLang;
              // The mark is in the reader's language, and stays until both the
              // Swedish is clinician-reviewed and the translation is checked.
              const translationUnreviewed =
                translated !== undefined &&
                explanation !== null &&
                explainLang !== "sv" &&
                !isTranslationReviewed({ status: explanation.status, translationReviewed: explanation.translationReviewed }, explainLang);
              const unreviewedMark = translationUnreviewed ? translationUnreviewedMark(explainLang as ExplanationLanguage) : null;
              return (
                <Fragment key={paragraph.key}>
                  <p>
                    {paragraph.segments.map((segment, at) => {
                      if (segment.kind === "heading") return <span key={at} className="heading">{segment.text}</span>;
                      if (segment.kind === "careful") {
                        return (
                          <span key={at}>
                            <mark className="careful-word" style={{ color: "inherit" }}>{segment.text}</mark>
                            <span className="careful-mark" title={n.careful}>
                              <CarefulIcon size={14} />
                              <span className="visually-hidden"> ({n.careful})</span>
                            </span>
                          </span>
                        );
                      }
                      if (segment.kind === "term") {
                        const className = ["term", segment.heading ? "term-heading" : "", segment.careful ? "term-careful" : ""].filter((name) => name !== "").join(" ");
                        return (
                          <span key={at} className={segment.source === "ai" ? "ai-term" : undefined}>
                            <button
                              type="button"
                              className={className}
                              aria-expanded={open === segment.key}
                              aria-controls={`${paragraph.key}-explain`}
                              data-b1={settling === segment.key ? "play" : undefined}
                              onClick={() => {
                                const opening = open !== segment.key;
                                if (cloudBuild && segment.source === "ai" && opening) firstAiExplanation.open(segment.key);
                                setOpen(opening ? segment.key : null);
                                setSettling(opening && playOnce(B1, playedInTab) ? segment.key : null);
                              }}
                            >
                              {segment.text}
                              {segment.source === "ai" && <span className="visually-hidden"> ({n.aiMark})</span>}
                              {segment.careful && <span className="visually-hidden"> ({n.careful})</span>}
                            </button>
                            {segment.source === "ai" && (
                              <span className="ai-mark" aria-hidden="true">
                                AI
                              </span>
                            )}
                            {segment.careful && (
                              <span className="careful-mark" aria-hidden="true">
                                <CarefulIcon size={14} />
                              </span>
                            )}
                          </span>
                        );
                      }
                      return <Fragment key={at}>{segment.text}</Fragment>;
                    })}
                  </p>
                  <div id={`${paragraph.key}-explain`} aria-live="polite">
                    {explanation !== null && (
                      <div key={explanation.key} className="explain" data-b1={settling === explanation.key ? "play" : undefined}>
                        <p lang={shownLang} dir={shownLang === "ar" ? "rtl" : undefined}>
                          <strong className="b1-word" data-word={wordOf(explanation)}>
                            {wordOf(explanation)}
                          </strong>
                          : {translated ?? explanation.explain}
                        </p>
                        {explanation.source !== "ai" && explanation.translations !== undefined && (
                          <span className="explain-langs" role="group" aria-label={n.translation}>
                            {EXPLAIN_LANGUAGES.filter(({ code }) => code === "sv" || explanation.translations?.[code] !== undefined).map(({ code, native, dir }) => (
                              <button
                                key={code}
                                type="button"
                                className="btn btn-small btn-secondary"
                                aria-pressed={explainLang === code}
                                lang={code}
                                dir={dir}
                                onClick={() => setExplainLang(code)}
                              >
                                {native}
                              </button>
                            ))}
                          </span>
                        )}
                        <small lang={language} className="b1-source" data-source={edgeOf(explanation)}>
                          {sourceLine(explanation, n, aiShort, { translated: translated !== undefined })}
                          {unreviewedMark !== null && (
                            <>
                              {" · "}
                              <span lang={explainLang} dir={explainLang === "ar" ? "rtl" : undefined}>
                                {unreviewedMark}
                              </span>
                            </>
                          )}
                        </small>
                        {cloudBuild && explanation.source === "ai" && firstAiExplanation.is(explanation.key) && (
                          <div className="ai-notice" lang={language}>
                            <p>{n.aiNotice(writtenBy?.name ?? "Berget AI", writtenBy?.wrongPer100 ?? null, writtenBy?.testedEarlier ?? true)}</p>
                            {(writtenBy === null || writtenBy.wrongPer100 !== null || writtenBy.testedEarlier) && <p className="muted">{n.aiNoticeMeasured}</p>}
                          </div>
                        )}
                        {reviewBuild && !demoOnly() && <Marks key={explanation.key} term={explanation} service={writtenBy?.shortName ?? null} />}
                      </div>
                    )}
                  </div>
                </Fragment>
              );
            })}
          </div>
        )}
        {hasTerms && <p className="note-hint">{n.hint}</p>}
        {hasCareful && (
          <p className="note-careful-hint">
            <CarefulIcon size={14} />
            <span>
              <strong>{n.careful}.</strong> {n.carefulHint}
            </span>
          </p>
        )}
      </div>

      {/* A visitor without an invite has nothing to send, so the AI is not offered. */}
      {!demoOnly() && (
        <AiBox
          state={ai.state}
          paragraphs={paragraphs}
          known={knownTermCount(paragraphs) + aiWordCount(paragraphs)}
          missing={unknown.length}
          tooLong={tooLong}
          route={route}
          own={source.kind === "own" ? { name: source.provider.name, shortName: source.provider.shortName } : null}
          onExplain={() => {
            // Read again first, so a key removed in another tab is not used.
            void loadAiSettings().then(() => setSheet(nextSheet(getAiSettings(), currentInvite())));
          }}
          onChoose={() => setSheet("route")}
          onKeyAgain={toKey}
          onLocalStart={() => ai.start()}
        />
      )}

      {questions.length > 0 && (
        <section className="note-asks" aria-labelledby={asksTitle}>
          <h2 id={asksTitle} className="note-section-title">
            {questions.length === 1 ? n.ask.one : n.ask.many}
          </h2>
          <ul className="ask-list">
            {questions.map((question, at) => {
              const chosen = mine.chosen.includes(question.sentenceId);
              const askId = `${asksTitle}-${at}`;
              return (
                <li key={question.sentenceId} className="ask-row">
                  <span id={askId} lang="sv">
                    {question.ask}
                    {/* Two hedges give the same ask: what each is about tells them apart. */}
                    {question.phrase !== null && <span className="visually-hidden"> ({copy.questions.about(question.phrase)})</span>}
                  </span>
                  <button type="button" className="ask-toggle" aria-pressed={chosen} aria-describedby={askId} onClick={() => void toggleQuestion(question.sentenceId)}>
                    {chosen ? n.ask.added : n.ask.add}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {regions.length > 0 && (
        <div className="note-places">
          {regions.map(([region, aside]) => (
            <a key={region} className="place-row" href={hrefFor.bodyAt(region)}>
              <span>{n.place(aside === null ? regionName(region, copy) : `${regionName(region, copy)} · ${copy.atlas.aside[aside]}`)}</span>
              <ArrowIcon />
            </a>
          ))}
        </div>
      )}

      <UsefulBox noteId={document.id} />

      <button type="button" className="link-button note-copy" onClick={() => setCopying(document)}>
        {n.copyLink}
      </button>

      {copying !== null && <CopySheet masked={maskForCopy(copying)} onClose={() => setCopying(null)} />}
      {masked !== null && !demoOnly() && (sheet === "choice" || sheet === "route") && (
        <ChoiceSheet
          testAvailable={currentInvite() !== null}
          onOwnKey={toKey}
          onTest={() => {
            // From the route line, choosing is all: nothing opens to send.
            void chooseRoute({ kind: "test" }).then(() => setSheet(fromRoute ? "none" : "consent"));
          }}
          onCopy={() => {
            setSheet("none");
            setCopying(document);
          }}
          onClose={() => setSheet((shown) => (shown === "choice" || shown === "route" ? "none" : shown))}
        />
      )}
      {masked !== null && !demoOnly() && sheet === "consent" && (
        <ConsentSheet
          masked={masked}
          route={consentRoute}
          onSend={() => {
            // The very text the sheet showed, and never more than the service takes.
            if (!tooLongForCloud(masked.text)) ai.start(masked.text);
          }}
          onClose={() => setSheet((shown) => (shown === "consent" ? "none" : shown))}
          onChangeRoute={() => setSheet("choice")}
        />
      )}
    </div>
  );
}
