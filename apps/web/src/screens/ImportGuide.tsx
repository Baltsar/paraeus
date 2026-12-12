import { useRef, useState, type ReactElement } from "react";
import { go, hrefFor } from "../router";
import { useApp } from "../state/app";
import { useCopy } from "../ui";

const isPhone = (): boolean => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia("(pointer: coarse) and (max-width: 820px)").matches;
// Chrome, Edge and other Chromium browsers can run the exporter extension.
const isChromium = (): boolean => /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);

// Step 3 of onboarding. Device and browser are checked before the guide, so a
// person on a phone is told why and what they can do instead.
export function ImportGuide(): ReactElement {
  const { copy } = useCopy();
  const { actions } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const c = copy.import;
  const phone = isPhone();
  const chromium = isChromium();

  const handle = async (files: File[]): Promise<void> => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    const outcome = await actions.importFiles(files);
    setBusy(false);
    if (outcome.ok) go(hrefFor.overview);
    else setError(outcome.message);
  };

  return (
    <div className="wrap stack-lg" style={{ maxWidth: 820 }}>
      <header className="stack">
        <span className="label">{copy.welcome.ways.import.time}</span>
        <h1>{c.title}</h1>
        <p className="lead">{c.lead}</p>
        {(phone || !chromium) && (
          <div className="notice" data-tone="info" role="note">
            <span>{phone ? c.mobile : c.notChrome}</span>
            <span className="row">
              {phone && (
                <a className="btn btn-small btn-secondary" href={hrefFor.paste}>
                  {copy.paste.title}
                </a>
              )}
              <button
                type="button"
                className="btn btn-small btn-secondary"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(window.location.origin)
                    .then(() => setLinkCopied(true))
                    .catch(() => setLinkCopied(false));
                }}
              >
                {linkCopied ? c.copied : c.copyLink}
              </button>
            </span>
          </div>
        )}
      </header>

      <ol className="steps">
        {c.steps.map((step) => (
          <li key={step.title}>
            <div className="stack" style={{ gap: 6 }}>
              <h2 style={{ fontSize: "1.15rem" }}>{step.title}</h2>
              <p>{step.text}</p>
              {"link" in step && step.link !== undefined && (
                <a href={step.link.href} target="_blank" rel="noopener noreferrer">
                  {step.link.label}
                </a>
              )}
              <details className="stuck">
                <summary>{c.stuck}</summary>
                <p>{step.stuck}</p>
              </details>
            </div>
          </li>
        ))}
      </ol>

      <div
        className="drop"
        data-over={over}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          // One file at a time: a second drop while the first is read waits.
          if (busy) return;
          void handle([...event.dataTransfer.files]);
        }}
      >
        <p style={{ fontFamily: "var(--font-record)", fontSize: "1.3rem" }}>{busy ? c.working : c.drop}</p>
        <button type="button" className="btn btn-primary" onClick={() => input.current?.click()} disabled={busy}>
          {c.choose}
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json,.zip,.pdf"
          multiple
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          aria-label={c.choose}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            void handle(files);
          }}
        />
      </div>
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
