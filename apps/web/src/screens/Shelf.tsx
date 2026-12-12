import type { ReactElement } from "react";
import shelf from "../review/shelf.json";
import { ArrowIcon, CarefulIcon, useCopy } from "../ui";

type ShelfNote = { id: string; type: string; text: string };

// Set M's twelve notes, made up by models, copied by tools/online/shelf.mjs.
const NOTES: readonly ShelfNote[] = shelf;

const OPENING_LENGTH = 110;

// The first words of a note, ended at a word, so the shelf reads as a list.
// The whole note is what opens.
const opening = (text: string): string => {
  const flat = text.replace(/\s+/gu, " ").trim();
  if (flat.length <= OPENING_LENGTH) return flat;
  const cut = flat.slice(0, OPENING_LENGTH);
  const space = cut.lastIndexOf(" ");
  return `${space > 0 ? cut.slice(0, space) : cut} …`;
};

/**
 * Above the paste field in both review builds: made-up notes a reviewer opens
 * instead of a patient's. A note opens the way its text would if it were
 * pasted into the field and saved as it was read.
 */
export function Shelf({ onOpen, busy }: { onOpen: (text: string) => void; busy: boolean }): ReactElement {
  const s = useCopy().copy.shelf;
  return (
    <section className="shelf" aria-labelledby="shelf-title">
      <h2 id="shelf-title">{s.title}</h2>
      <p className="shelf-warning">
        <CarefulIcon />
        <span>{s.warning}</span>
      </p>
      <ul className="shelf-list">
        {NOTES.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              className="shelf-note"
              lang="sv"
              aria-label={note.type}
              aria-describedby={`shelf-${note.id}`}
              disabled={busy}
              onClick={() => onOpen(note.text)}
            >
              <span className="shelf-type">
                {note.type}
                <ArrowIcon />
              </span>
              <span id={`shelf-${note.id}`} className="shelf-opening">
                {opening(note.text)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
