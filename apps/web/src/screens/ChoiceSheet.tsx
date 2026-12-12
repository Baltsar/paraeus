import { useEffect, useRef, type ReactElement } from "react";
import { useCopy } from "../ui";
import { RouteDrawing } from "./RouteDrawing";
import { PromiseBand } from "./signals";

/**
 * C1, asked the first time AI is wanted on a note: who explains the words.
 * The person's own key comes first and is our suggestion. Our test key is
 * offered only to invited testers. Choosing sends nothing: the yes for each
 * note comes after, on its own sheet.
 */
export function ChoiceSheet({
  testAvailable,
  onOwnKey,
  onTest,
  onCopy,
  onClose,
}: {
  testAvailable: boolean;
  onOwnKey: () => void;
  onTest: () => void;
  onCopy: () => void;
  onClose: () => void;
}): ReactElement {
  const c = useCopy().copy.choice;
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element !== null && !element.open) element.showModal();
  }, []);

  const pick = (then: () => void) => (): void => {
    dialog.current?.close();
    then();
  };

  return (
    <dialog ref={dialog} className="sheet-dialog choice-sheet" aria-labelledby="choice-title" onClose={onClose} onCancel={onClose}>
      <div className="dialog-body">
        <h2 id="choice-title">{c.title}</h2>
        <PromiseBand labels={c.promises} />
        <button type="button" className="pick" data-first="" onClick={pick(onOwnKey)}>
          <span className="pick-head">
            <span className="pick-title">{c.own.title}</span>
            <span className="pill" data-kind="ours">
              {c.own.pill}
            </span>
          </span>
          <RouteDrawing size="mini" via={false} destination={c.own.destination} place={c.own.place} />
          <span className="pick-text">{c.own.text}</span>
          <span className="pick-meta">{c.own.meta}</span>
        </button>
        {testAvailable && (
          <button type="button" className="pick" onClick={pick(onTest)}>
            <span className="pick-head">
              <span className="pick-title">{c.test.title}</span>
              <span className="pill" data-kind="test">
                {c.test.pill}
              </span>
            </span>
            <RouteDrawing size="mini" via destination={c.test.destination} place={c.test.place} />
            <span className="pick-text">{c.test.text}</span>
            <span className="pick-meta">{c.test.meta}</span>
          </button>
        )}
        <p className="choice-others">
          {c.others}{" "}
          <button type="button" className="link-button" onClick={pick(onCopy)}>
            {c.copy}
          </button>
        </p>
        {/* A phone has no Escape: without this the only way out would be to choose. */}
        <div className="row">
          <button type="button" className="btn btn-secondary" onClick={() => dialog.current?.close()}>
            {c.close}
          </button>
        </div>
      </div>
    </dialog>
  );
}
