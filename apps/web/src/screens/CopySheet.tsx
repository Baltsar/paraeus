import { useEffect, useRef, useState, type ReactElement } from "react";
import type { MaskedNote } from "@paraeus/core";
import { CarefulIcon, useCopy } from "../ui";

// The exact text that will be copied, what was masked, and the honest warning.
// Nothing is sent: the person pastes it wherever they choose.
export function CopySheet({ masked, onClose }: { masked: MaskedNote; onClose: () => void }): ReactElement {
  const { copy } = useCopy();
  const c = copy.copySheet;
  const dialog = useRef<HTMLDialogElement>(null);
  const textRef = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const text = `${c.prompt}\n\n${masked.text}`;

  useEffect(() => {
    const element = dialog.current;
    if (element !== null && !element.open) element.showModal();
  }, []);

  const doCopy = (): void => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => setStatus("copied"))
      .catch(() => {
        setStatus("failed");
        const node = textRef.current;
        if (node !== null) {
          const range = document.createRange();
          range.selectNodeContents(node);
          window.getSelection()?.removeAllRanges();
          window.getSelection()?.addRange(range);
        }
      });
  };

  const counts = new Map<string, number>();
  for (const item of masked.masked) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);

  return (
    <dialog ref={dialog} className="sheet-dialog" aria-labelledby="copy-title" onClose={onClose} onCancel={onClose}>
      <div className="dialog-body">
        <h2 id="copy-title">{c.title}</h2>
        <p className="muted">{c.lead}</p>
        <pre ref={textRef} className="copy-text" tabIndex={0}>
          {text}
        </pre>
        <p>
          <strong>{c.masked}: </strong>
          {counts.size === 0
            ? c.maskedNone
            : `${[...counts.entries()].map(([kind, count]) => `${count} ${c.kinds[kind as keyof typeof c.kinds] ?? kind}`).join(", ")}.`}{" "}
          {c.omitted}
        </p>
        <p className="warning" role="note" id="copy-warning">
          <CarefulIcon />
          <span>{c.warning}</span>
        </p>
        <p role="status" className="muted">
          {status === "idle" ? "" : status === "copied" ? c.copied : c.copyFailed}
        </p>
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={doCopy} aria-describedby="copy-warning">
            {c.copy}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              dialog.current?.close();
              onClose();
            }}
          >
            {c.close}
          </button>
        </div>
      </div>
    </dialog>
  );
}
