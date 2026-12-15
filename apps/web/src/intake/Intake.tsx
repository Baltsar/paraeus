import { useEffect, useEffectEvent, useId, useRef, useState, type ClipboardEvent, type ReactElement } from "react";
import { go, hrefFor } from "../router";
import { useApp } from "../state/app";
import { LockIcon, useCopy } from "../ui";
import { handOverText } from "./handoff";
import { kindOf, READABLE, type IntakeKind } from "./kind";
import type { PhotoReader } from "./readPhoto";

// A file the box is reading, or one it cannot read and keeps until it is removed.
type Chip = { id: number; name: string; kind: IntakeKind; state: "reading" | "later" | "unknown"; share: number | null };

// Everything a file picker on a phone can offer: the camera and the photo
// library come with images, the files app with the rest.
const ACCEPT = "image/*,application/pdf,audio/*,.json,application/json,.zip,application/zip,.txt,text/plain";

// Below this mean word confidence a photo's text is said to need checking.
const SURE = 75;

const carriesFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes("Files") ?? false;

let nextId = 0;

/**
 * One place for whatever a person has: text pasted or typed, a file dropped
 * anywhere on the page, chosen or pasted, a photo taken. It reads like a
 * message box and tells by itself what it was given. A record or a saved copy
 * is read at once. A text file, a PDF's text and a photo's text are read here
 * in the browser and put in the box, to be checked before Läs takes them on to
 * the paste screen. Sound cannot be read yet: it is said so and kept until it
 * is removed. Under the box it says where the text is read, and after that the
 * promise its page makes, so the two are said once, in one line.
 */
export function Intake({ promise }: { promise?: string }): ReactElement {
  const { copy } = useCopy();
  const { actions } = useApp();
  const i = copy.intake;
  const fieldId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const readers = useRef(new Set<PhotoReader>());
  const [text, setText] = useState("");
  const [chips, setChips] = useState<Chip[]>([]);
  const [over, setOver] = useState(false);
  const [working, setWorking] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = working > 0;

  // An engine still reading when the screen goes is stopped with it.
  useEffect(() => {
    const open = readers.current;
    return () => {
      for (const reader of open) void reader.stop();
      open.clear();
    };
  }, []);

  const append = (more: string): void =>
    setText((current) => [current, more].map((part) => part.trim()).filter((part) => part !== "").join("\n\n"));
  const update = (id: number, change: Partial<Chip>): void =>
    setChips((current) => current.map((chip) => (chip.id === id ? { ...chip, ...change } : chip)));
  const drop = (id: number): void => setChips((current) => current.filter((chip) => chip.id !== id));

  const take = async (files: File[]): Promise<void> => {
    if (files.length === 0) return;
    setError(null);
    setStatus(null);
    const sorted = files.map((file) => ({ file, kind: kindOf(file), id: (nextId += 1) }));
    const kept = sorted.filter(({ kind }) => !READABLE.has(kind));
    const records = sorted.filter(({ kind }) => kind === "record" || kind === "saved");
    const toRead = sorted.filter(({ kind }) => kind === "text" || kind === "pdf" || kind === "image");
    setChips((current) => [
      ...current,
      ...kept.map(({ file, kind, id }): Chip => ({ id, name: file.name, kind, state: kind === "other" ? "unknown" : "later", share: null })),
      ...toRead.map(({ file, kind, id }): Chip => ({ id, name: file.name, kind, state: "reading", share: null })),
    ]);
    const problems: string[] = [];
    if (kept.length > 0) problems.push(kept.some(({ kind }) => kind === "other") ? i.unknown : i.notYet);

    // A record is the whole journal: it is read at once and opens the overview.
    if (records.length > 0) {
      setWorking((count) => count + 1);
      const outcome = await actions.importFiles(records.map(({ file }) => file));
      setWorking((count) => count - 1);
      if (outcome.ok) {
        go(hrefFor.overview);
        return;
      }
      problems.push(outcome.message);
    }

    // The rest is read one file after another, in the order given, so the text
    // lands in the box in that order.
    const done: string[] = [];
    let reader: PhotoReader | null = null;
    let at = 0;
    setWorking((count) => count + 1);
    try {
      for (const [index, { file, kind, id }] of toRead.entries()) {
        at = index;
        if (kind === "text") {
          append(await file.text());
          done.push(file.name);
        } else if (kind === "pdf") {
          const { readPdf } = await import("./readPdf");
          const outcome = await readPdf(file);
          if (!outcome.ok) problems.push(outcome.reason === "locked" ? i.pdfLocked(file.name) : i.failed(file.name));
          else if (outcome.text === "") problems.push(i.pdfEmpty(file.name));
          else {
            append(outcome.text);
            done.push(file.name);
          }
        } else {
          if (reader === null) {
            const { openPhotoReader } = await import("./readPhoto");
            reader = await openPhotoReader();
            readers.current.add(reader);
          }
          const outcome = await reader.read(file, (share) => update(id, { share }));
          if (!outcome.ok) problems.push(outcome.reason === "format" ? i.photoFormat(file.name) : i.failed(file.name));
          else if (outcome.text === "") problems.push(i.photoEmpty(file.name));
          else {
            append(outcome.text);
            done.push(file.name);
            if (outcome.confidence < SURE) problems.push(i.unsure(file.name));
          }
        }
        drop(id);
      }
    } catch {
      // The engine could not start (an old browser, or no network the first time):
      // what was not read yet is said so by name.
      const left = toRead.slice(at);
      for (const { id } of left) drop(id);
      problems.push(i.failed(left.map(({ file }) => file.name).join(", ")));
    } finally {
      if (reader !== null) {
        readers.current.delete(reader);
        void reader.stop();
      }
      setWorking((count) => count - 1);
    }
    if (done.length > 0) setStatus(i.readDone(done));
    if (problems.length > 0) setError(problems.join(" "));
  };

  // A file let go anywhere on the page lands here, never opened by the browser
  // in place of Paraeus. Dragged text is left to the browser, which drops it
  // into the box as it would into any text field.
  const onWindowDrop = useEffectEvent((files: File[]) => void take(files));
  useEffect(() => {
    let depth = 0;
    const enter = (event: DragEvent): void => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth += 1;
      setOver(true);
    };
    const hover = (event: DragEvent): void => {
      if (carriesFiles(event)) event.preventDefault();
    };
    const leave = (event: DragEvent): void => {
      if (!carriesFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setOver(false);
    };
    const land = (event: DragEvent): void => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setOver(false);
      onWindowDrop([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", hover);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", land);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", hover);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", land);
    };
  }, []);

  const read = (): void => {
    if (text.trim() === "" || busy) return;
    handOverText(text);
    go(hrefFor.paste);
  };

  // A screenshot or a file copied elsewhere arrives as a file; text pastes as text.
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>): void => {
    const files = [...event.clipboardData.files];
    if (files.length === 0) return;
    event.preventDefault();
    void take(files);
  };

  const chipState = (chip: Chip): string => {
    if (chip.state === "unknown") return i.unknownShort;
    if (chip.state === "later") return i.later;
    return chip.share === null ? i.readingFile : i.readingShare(Math.round(chip.share * 100));
  };

  return (
    <div className="intake">
      <div className="intake-box" role="group" aria-labelledby={`${fieldId}-label`} aria-busy={busy} data-over={over}>
        <label id={`${fieldId}-label`} htmlFor={fieldId} className="label">
          {i.label}
        </label>
        <textarea
          ref={field}
          id={fieldId}
          className="intake-text"
          rows={3}
          placeholder={over ? i.drop : i.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onPaste={onPaste}
        />
        {chips.length > 0 && (
          <ul className="intake-files">
            {chips.map((chip) => (
              <li key={chip.id} className="intake-file" data-state={chip.state}>
                <span className="intake-file-name">{chip.name}</span>
                <small>
                  {i.kinds[chip.kind]} · {chipState(chip)}
                </small>
                {chip.state === "reading" ? (
                  <progress className="intake-progress" max={1} value={chip.share ?? undefined} aria-label={i.readingOf(chip.name)} />
                ) : (
                  <button
                    type="button"
                    aria-label={i.remove(chip.name)}
                    onClick={() => {
                      drop(chip.id);
                      setError(null);
                      // This button leaves the page with its chip; the text
                      // field is where the person was headed anyway.
                      field.current?.focus();
                    }}
                  >
                    <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
                      <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="intake-bar">
          <button type="button" className="intake-attach" onClick={() => picker.current?.click()}>
            <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden="true">
              <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span>{i.attach}</span>
          </button>
          <button type="button" className="btn btn-secondary intake-read" onClick={read} disabled={busy || text.trim() === ""}>
            {busy ? i.reading : i.read}
          </button>
        </div>
      </div>
      <p className="intake-local">
        <LockIcon size={13} />
        <span>
          <span>{i.local}</span>
          {promise !== undefined && (
            <>
              {" "}
              <span>{promise}</span>
            </>
          )}
        </span>
      </p>
      <input
        ref={picker}
        type="file"
        multiple
        accept={ACCEPT}
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        aria-label={i.attach}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void take(files);
        }}
      />
      <p className="intake-status" role="status">
        {status}
      </p>
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
