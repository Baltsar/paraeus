import { Fragment, useEffect, useRef, type ReactElement } from "react";
import type { MaskKind, MaskedNote } from "@paraeus/core";
import { maskedSegments } from "../ai/maskedSegments";
import type { Provider } from "../ai/providers";
import { hrefFor } from "../router";
import { useCopy } from "../ui";
import { RouteDrawing } from "./RouteDrawing";
import { SignalList, type SignalTone } from "./signals";

export type ConsentRoute = { kind: "test" } | { kind: "own"; provider: Provider };

// The test path goes to Berget with our key, through our server.
const TEST_NAME = "Berget AI";
const TEST_SHORT = "Berget";

/**
 * C3, the one moment a note leaves the browser: where it goes, drawn; the
 * exact text that would go, with each masked number as a dark bar naming its
 * kind; and two answers of equal weight. Nothing is sent unless "Skicka" is
 * pressed; "Inte nu", Escape and leaving send nothing.
 */
export function ConsentSheet({
  masked,
  route,
  onSend,
  onClose,
  onChangeRoute,
}: {
  masked: MaskedNote;
  route: ConsentRoute;
  onSend: () => void;
  onClose: () => void;
  onChangeRoute: () => void;
}): ReactElement {
  const { copy } = useCopy();
  const c = copy.consent;
  const kinds = copy.copySheet.kinds;
  const dialog = useRef<HTMLDialogElement>(null);
  const own = route.kind === "own";
  const name = own ? route.provider.name : TEST_NAME;
  const shortName = own ? route.provider.shortName : TEST_SHORT;

  useEffect(() => {
    const element = dialog.current;
    if (element !== null && !element.open) element.showModal();
  }, []);

  const close = (): void => {
    dialog.current?.close();
    onClose();
  };

  const found = [...new Set(masked.masked.map((span) => span.kind))];
  const signals: { tone: SignalTone; text: string }[] = [
    ...(found.length === 0
      ? [{ tone: "info" as const, text: copy.copySheet.maskedNone }]
      : found.map((kind: MaskKind) => ({ tone: "ours" as const, text: c.hidden[kind] }))),
    own ? { tone: "ours", text: c.direct(shortName) } : { tone: "info", text: c.viaServer },
    { tone: "info", text: c.names },
  ];

  return (
    <dialog ref={dialog} className="sheet-dialog consent-sheet" aria-labelledby="consent-title" onClose={onClose} onCancel={onClose}>
      <div className="dialog-body">
        <h2 id="consent-title">{c.title(name)}</h2>
        <RouteDrawing size="full" via={!own} destination={name} place={own ? c.withYourKey : c.inEu} animate />
        <div className="sent">
          <p className="sent-label">{c.sent}</p>
          {/* Focus lands here first, on the text, and never on either answer. */}
          <pre className="consent-text" tabIndex={0} lang="sv">
            {maskedSegments(masked).map((segment, index) =>
              "masked" in segment ? (
                <span key={index} className="redact">
                  {kinds[segment.masked]}
                </span>
              ) : (
                <Fragment key={index}>{segment.text}</Fragment>
              ),
            )}
          </pre>
        </div>
        <SignalList items={signals} />
        <div className="consent-choice">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onSend();
              close();
            }}
          >
            {c.send}
          </button>
          <button type="button" className="btn btn-secondary" onClick={close}>
            {c.notNow}
          </button>
        </div>
        <p className="consent-foot">
          <span>
            {c.final(shortName)}
            {/* Our test path goes through our server: what Berget does with the text is on Om. */}
            {!own && (
              <>
                {" "}
                <a href={hrefFor.aboutBerget}>{c.terms}</a>
              </>
            )}
          </span>
          <button
            type="button"
            className="link-button"
            onClick={() => {
              dialog.current?.close();
              onChangeRoute();
            }}
          >
            {c.change}
          </button>
        </p>
      </div>
    </dialog>
  );
}
