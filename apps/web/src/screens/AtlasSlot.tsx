import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { formatDate } from "../copy";
import type { Aside } from "@paraeus/core";
import { litNotes, newestMentions, type AtlasMention, type AtlasNote, type AtlasPlace } from "../model/atlasPlaces";
import { hrefFor } from "../router";
import { CarefulIcon, regionName, useCopy } from "../ui";

// A closed slot shows this many sentences, and an open one this many notes
// before it asks, so a long record stays readable.
const PREVIEW_MENTIONS = 2;
const FIRST_NOTES = 10;

type AtlasSlotProps = {
  place: AtlasPlace;
  row: number;
  open: boolean;
  onToggle: () => void;
  onEmphasis: (on: boolean) => void;
};

function CarefulPill(): ReactElement {
  const { copy } = useCopy();
  return (
    <span className="pill" data-kind="careful">
      <CarefulIcon size={12} /> {copy.note.careful}
    </span>
  );
}

function AsidePill({ aside }: { aside: Aside }): ReactElement {
  const { copy } = useCopy();
  return (
    <span className="pill" data-kind="aside">
      {copy.atlas.aside[aside]}
    </span>
  );
}

function NoteTitle({ note }: { note: AtlasNote }): ReactElement {
  return <span lang="sv">{note.title ?? "Anteckning"}</span>;
}

// The record's own sentence. The mark is Paraeus's word and follows the chosen
// language, so only the sentence itself is marked as Swedish.
function Mention({ mention }: { mention: AtlasMention }): ReactElement {
  const { copy } = useCopy();
  return (
    <p className="atlas-mention" data-aside={mention.aside ?? undefined}>
      {mention.aside !== null && (
        <span className="atlas-aside">{copy.atlas.aside[mention.aside]}: </span>
      )}
      {mention.aside === null && mention.year !== null && (
        <span className="atlas-aside">{copy.atlas.earlier(mention.year)}: </span>
      )}
      {mention.careful && (
        <span className="atlas-mark">
          <CarefulIcon size={14} />
          <span className="visually-hidden">{copy.note.careful} </span>
        </span>
      )}
      <span lang="sv">{mention.text}</span>
    </p>
  );
}

// Mounted only while its slot is open, so a slot that closes forgets that all
// its notes were shown.
function PlaceNotes({ region, notes }: { region: string; notes: AtlasNote[] }): ReactElement {
  const { copy } = useCopy();
  const [all, setAll] = useState(false);
  const firstAdded = useRef<HTMLAnchorElement>(null);
  const shown = all ? notes : notes.slice(0, FIRST_NOTES);

  // The button goes away when it is pressed; without this a keyboard user
  // would be sent back to the top of the page.
  useEffect(() => {
    if (all) firstAdded.current?.focus();
  }, [all]);

  return (
    <>
      {shown.map((note, position) => (
        <div key={note.documentId} className="atlas-note">
          <a href={hrefFor.noteOn({ name: "body", region }, note.documentId)} ref={position === FIRST_NOTES ? firstAdded : undefined}>
            <NoteTitle note={note} />, {formatDate(note.date, copy, copy.note.noDate)}
          </a>
          {note.careful && <CarefulPill />}
          {note.mentions.map((mention) => (
            <Mention key={mention.sentenceId} mention={mention} />
          ))}
        </div>
      ))}
      {shown.length < notes.length && (
        <button type="button" className="btn btn-small btn-secondary atlas-more" onClick={() => setAll(true)}>
          {copy.atlas.showAll(notes.length)}
        </button>
      )}
    </>
  );
}

/**
 * One place the record mentions. Closed it shows the newest sentences, open it
 * lists every note that names the place. The column and row are only facts
 * about where the slot belongs; the stylesheet decides whether to use them.
 */
export function AtlasSlot({ place, row, open, onToggle, onEmphasis }: AtlasSlotProps): ReactElement {
  const { copy } = useCopy();
  const panelId = `atlas-panel-${place.region}`;
  const held = useRef({ hover: false, focus: false });

  // Either one is enough, and neither may end what the other still holds.
  const hold = (by: "hover" | "focus", on: boolean): void => {
    held.current[by] = on;
    onEmphasis(held.current.hover || held.current.focus);
  };

  return (
    <li
      className="atlas-slot"
      data-region={place.region}
      data-aside={place.aside ?? undefined}
      data-column={place.column}
      data-open={open}
      style={{ "--atlas-row": row } as CSSProperties}
      onPointerEnter={() => hold("hover", true)}
      onPointerLeave={() => hold("hover", false)}
      onFocus={() => hold("focus", true)}
      onBlur={(event) => hold("focus", event.currentTarget.contains(event.relatedTarget))}
    >
      <h2>
        {/* The spaces keep the words apart in the button's accessible name. */}
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
          <span className="atlas-name">{regionName(place.region, copy)}</span>{" "}
          {place.aside === null ? (
            <span className="atlas-count">{copy.atlas.count(litNotes(place))}</span>
          ) : (
            <AsidePill aside={place.aside} />
          )}{" "}
          {place.careful && <CarefulPill />}
        </button>
      </h2>
      {!open && (
        <div className="atlas-preview">
          {newestMentions(place, PREVIEW_MENTIONS).map(({ note, mention }) => (
            <Fragment key={mention.sentenceId}>
              <p className="label">
                {formatDate(note.date, copy, copy.note.noDate)} · <NoteTitle note={note} />
              </p>
              <Mention mention={mention} />
            </Fragment>
          ))}
        </div>
      )}
      <div className="atlas-panel" id={panelId} hidden={!open}>
        {open && <PlaceNotes region={place.region} notes={place.notes} />}
      </div>
    </li>
  );
}
