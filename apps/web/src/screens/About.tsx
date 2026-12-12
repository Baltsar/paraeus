import { useEffect, useRef, useState, type ReactElement } from "react";
import { clearReadings } from "../ai/reading";
import { useReview } from "../ai/review";
import { buildKind, cloudBuild } from "../build";
import { go, hrefFor } from "../router";
import { useApp } from "../state/app";
import { useCopy } from "../ui";

type Version = { version: string; commit: string; builtAt: string };

const isVersion = (value: unknown): value is Version =>
  typeof value === "object" && value !== null && "version" in value && "commit" in value && "builtAt" in value;

export function About(): ReactElement {
  const { copy, language, setLanguage } = useCopy();
  const { state, actions } = useApp();
  const review = useReview();
  const [confirming, setConfirming] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  // The confirm step takes focus on its safe choice, and focus returns to the
  // delete button when it closes, so a keyboard user never loses their place.
  // Escape closes it the same way as Avbryt. It is not a focus trap: the rest
  // of the page stays usable, and a native dialog would add the browser's chrome.
  useEffect(() => {
    if (!confirming) {
      if (opened.current) deleteButton.current?.focus();
      return;
    }
    opened.current = true;
    cancelButton.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setConfirming(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirming]);
  const bergetHeading = useRef<HTMLHeadingElement>(null);
  // The consent sheet links here. useRoute scrolls to the top on hashchange,
  // and App moves focus to main in an effect that runs after this one, so both
  // are done a frame later to be the last word.
  useEffect(() => {
    if (buildKind !== "online" || window.location.hash !== hrefFor.aboutBerget) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("berget")?.scrollIntoView({ block: "start" });
      bergetHeading.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const [version, setVersion] = useState<Version | null>(null);
  const a = copy.about;

  useEffect(() => {
    // Same origin only: the CSP allows nothing else.
    fetch("/version.json")
      .then((response) => (response.ok ? response.json() : null))
      .then((value: unknown) => setVersion(isVersion(value) ? value : null))
      .catch(() => setVersion(null));
  }, []);

  return (
    <div className="wrap stack-lg" style={{ maxWidth: 760 }}>
      <header className="stack">
        <h1>{a.title}</h1>
        <p className="lead">{a.lead}</p>
        <p className="about-never">{a.never}</p>
      </header>
      <section className="stack">
        <h2 style={{ fontSize: "var(--t-h3)" }}>{a.where}</h2>
        <p>{a.whereText[buildKind]}</p>
        {/* Only where nothing can be sent can the wifi test prove it. */}
        {buildKind !== "online" && <p>{a.wifi}</p>}
      </section>
      {buildKind === "online" && (
        <section id="berget" className="stack">
          <h2 ref={bergetHeading} tabIndex={-1} style={{ fontSize: "var(--t-h3)" }}>
            {a.berget.title}
          </h2>
          <p>{a.berget.p1}</p>
          <p>{a.berget.p2}</p>
          <p>{a.berget.p3}</p>
          <p>{a.berget.p4}</p>
          <p className="muted">{a.berget.p5}</p>
          <a href={a.berget.href} target="_blank" rel="noreferrer">
            {a.berget.link}
          </a>
        </section>
      )}
      <section className="stack">
        <h2 style={{ fontSize: "var(--t-h3)" }}>{a.notTitle}</h2>
        <p>{a.notText}</p>
      </section>
      <section className="stack">
        <h2 style={{ fontSize: "var(--t-h3)" }}>{copy.nav.language}</h2>
        <div className="segmented" role="group" aria-label={copy.nav.language}>
          <button type="button" aria-pressed={language === "sv"} onClick={() => setLanguage("sv")}>
            Svenska
          </button>
          <button type="button" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>
            English
          </button>
        </div>
      </section>
      {state.mode === "own" && (
        <section className="sheet stack">
          <h2 style={{ fontSize: "var(--t-h3)" }}>{a.deleteTitle}</h2>
          <p>{a.deleteText}</p>
          {cloudBuild && <p>{a.deleteKey}</p>}
          {!confirming ? (
            <button ref={deleteButton} type="button" className="btn btn-secondary" style={{ justifySelf: "start" }} onClick={() => setConfirming(true)}>
              {a.delete}
            </button>
          ) : (
            <div className="stack" role="alertdialog" aria-labelledby="delete-sure">
              <p id="delete-sure" className="error">
                {a.deleteSure}
              </p>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    const deleted = await actions.deleteAll();
                    setConfirming(false);
                    if (deleted) {
                      // What the AI said and what was marked hold words from the notes.
                      clearReadings();
                      review.clear();
                      go(hrefFor.home);
                    }
                  }}
                >
                  {a.deleteConfirm}
                </button>
                <button ref={cancelButton} type="button" className="btn btn-secondary" onClick={() => setConfirming(false)}>
                  {a.deleteCancel}
                </button>
                <button type="button" className="btn btn-quiet" onClick={actions.downloadZip}>
                  {copy.save.zip}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
      <section className="stack">
        <h2 style={{ fontSize: "var(--t-h3)" }}>{a.licence}</h2>
        <p className="muted">{a.licenceText}</p>
        <a href="/THIRD-PARTY-LICENSES.txt">{a.licenceLink}</a>
        <p className="label">
          {a.version}: {version === null ? a.versionDev : `${version.version} · ${version.commit} · ${version.builtAt.slice(0, 10)}`}
        </p>
      </section>
    </div>
  );
}
