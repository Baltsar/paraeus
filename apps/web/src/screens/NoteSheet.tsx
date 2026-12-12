import { useEffect, useRef, type PointerEvent, type ReactElement } from "react";
import { closeSheet, parseRoute, type Behind } from "../router";
import { useCopy } from "../ui";
import { Note } from "./Note";

// How far the handle must be pulled down before the sheet lets go.
const DRAG_TO_CLOSE = 80;

/**
 * A note as a sheet over the page it was opened from: from below on a phone,
 * from the right on a wider screen. The page behind stays where it was, and
 * every way out (the back button, Escape, the backdrop, Back, the handle) ends
 * on that page.
 */
export function NoteSheet({ id, behind }: { id: string; behind: Behind }): ReactElement {
  const { copy } = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ startY: number; dy: number } | null>(null);
  // Read when closing, so a sheet that stays open keeps one way out.
  const behindRef = useRef(behind);
  behindRef.current = behind;
  // Closing goes Back in the history, which must happen once.
  const closing = useRef(false);

  const close = (): void => {
    if (closing.current) return;
    closing.current = true;
    closeSheet(behindRef.current);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!element.open) element.showModal();
    back.current?.focus({ preventScroll: true });

    // A sheet opened inside this one has its own Escape; only this one's counts.
    const onCancel = (event: Event): void => {
      if (event.target !== element) return;
      event.preventDefault();
      closeRef.current();
    };
    // The browser may close the dialog itself on Escape without asking first.
    // Then the address still names the note, and it is closed the same way.
    const onClose = (event: Event): void => {
      if (event.target !== element) return;
      if (parseRoute(window.location.hash).name === "note") closeRef.current();
    };
    element.addEventListener("cancel", onCancel);
    element.addEventListener("close", onClose);
    return () => {
      element.removeEventListener("cancel", onCancel);
      element.removeEventListener("close", onClose);
      // Back to whatever opened the sheet, if it is still on the page.
      if (opener !== null && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, dy: 0 };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const pulled = drag.current;
    const element = dialog.current;
    if (pulled === null || element === null) return;
    pulled.dy = Math.max(0, event.clientY - pulled.startY);
    element.style.transform = pulled.dy > 0 ? `translateY(${pulled.dy}px)` : "";
  };
  const onPointerEnd = (): void => {
    const pulled = drag.current;
    drag.current = null;
    if (pulled === null) return;
    if (pulled.dy > DRAG_TO_CLOSE) {
      close();
      return;
    }
    if (dialog.current !== null) dialog.current.style.transform = "";
  };

  return (
    <dialog
      ref={dialog}
      className="note-sheet"
      aria-label={copy.app.titles.note}
      onClick={(event) => {
        // Only the backdrop is the dialog itself: everything inside is its body.
        if (event.target === dialog.current) close();
      }}
    >
      <div className="note-sheet-body">
        {/* The way out stays at the top while a long note scrolls under it. */}
        <div className="note-sheet-top">
          <div
            className="note-sheet-handle"
            aria-hidden="true"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          />
          <button ref={back} type="button" className="note-sheet-back" onClick={close}>
            {copy.note.backTo[behind.name]}
          </button>
        </div>
        <Note id={id} />
      </div>
    </dialog>
  );
}
