import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { flushSync } from "react-dom";
import { AtlasFigure } from "../body/AtlasFigure";
import { AtlasThreads } from "../body/AtlasThreads";
import { regionForPlace, type Column, type Place } from "../body/places";
import type { Projected } from "../body/threads";
import { atlasPlaces, atlasSummary, type AtlasPlace } from "../model/atlasPlaces";
import { A1, playedInTab, playOnce, reducedMotion } from "../motion/once";
import { hrefFor, opensAtTop, type BodyRoute } from "../router";
import { useApp } from "../state/app";
import { GapIcon, useCopy } from "../ui";
import { AtlasSlot } from "./AtlasSlot";

type PlacedSlot = { place: AtlasPlace; row: number };

// A1, "Var?", from the first point to the settled ring. Its steps and their
// timings are in app.css; this is only when the stage lets go of them.
const A1_MS = 1600;

// A slot's row is its position within its own column, counted from 1 because
// that is how grid rows are counted.
const inRows = (places: readonly AtlasPlace[]): PlacedSlot[] => {
  const filled: Record<Column, number> = { left: 0, right: 0 };
  return places.map((place) => {
    filled[place.column] += 1;
    return { place, row: filled[place.column] };
  });
};

// Where there is no room beside the figure it stays at the top of the screen,
// and an opened slot comes up to just under it, so the figure and what it says
// are seen together. False where the slots sit beside the figure.
const underFigure = (stage: HTMLElement | null, slot: Element | null | undefined): boolean => {
  const figure = stage?.querySelector(".atlas-figure");
  if (stage == null || !(slot instanceof HTMLElement) || !(figure instanceof HTMLElement)) return false;
  if (getComputedStyle(stage).getPropertyValue("--atlas-lines").trim() !== "off" || getComputedStyle(figure).position !== "sticky") return false;
  const under = slot.getBoundingClientRect().top + window.scrollY - figure.offsetHeight - 12;
  const held = stage.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top: Math.max(under, held), behavior: "instant" });
  return true;
};

// The character screen: the body in the middle and around it every place the
// record mentions, head to feet, each with the record's own sentences about it.
export function BodyAtlas({ route }: { route: BodyRoute }): ReactElement {
  const { copy } = useCopy();
  const { state } = useApp();
  const index = state.index;
  const places = useMemo(() => (index === null ? [] : atlasPlaces(index)), [index]);
  const summary = useMemo(() => atlasSummary(places), [places]);
  const slots = useMemo(() => inRows(places), [places]);
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pressed = useRef<{ button: Element; top: number } | null>(null);
  const [choice, setChoice] = useState<string | null>(route.region);
  const [held, setHeld] = useState<string[]>([]);
  const [points, setPoints] = useState<Projected | null>(null);

  // Choosing rewrites the address without a hashchange, so the route can be
  // older than the choice. The route object is new on every hashchange: a nav
  // click or Back wins even when the region in it is the same as before. It is
  // a layout effect so that the right slot is open before the frame below.
  useLayoutEffect(() => setChoice(route.region), [route]);

  // An address that names a place brings it into view. The router scrolls to
  // the top and, on arrival, the shell moves focus to the content; both are
  // done a frame later. Whoever comes from the first screen has read the place
  // there, and is shown where they are instead.
  useEffect(() => {
    if (opensAtTop()) return;
    const frame = requestAnimationFrame(() => {
      list.current?.querySelector('[data-open="true"]')?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [route]);

  // Choosing closes the slot that was open. When that one is above, the page
  // gets shorter and would carry the pressed button out of sight. The button is
  // measured after the new layout, so whatever the browser did by itself is
  // already counted. A page that is already at its top or bottom cannot scroll
  // all the way: the button then moves, but stays in view and keeps its focus.
  // Only a press leaves something here, never an address.
  useLayoutEffect(() => {
    const before = pressed.current;
    pressed.current = null;
    if (before === null) return;
    // A slot opened on a phone comes up under the figure instead.
    if (choice !== null && underFigure(stageRef.current, list.current?.querySelector('[data-open="true"]'))) return;
    window.scrollBy({ top: before.button.getBoundingClientRect().top - before.top, behavior: "instant" });
  }, [choice]);

  // A region the record does not mention counts as nothing chosen.
  const chosen = places.some((place) => place.region === choice) ? choice : null;
  // A place that is only aside gets no point on the body until it is chosen.
  const figurePlaces = useMemo(
    () => places.filter((place) => place.aside === null || place.region === chosen),
    [places, chosen],
  );

  // A1 plays on the demo's first arrival in the tab, on the place the line on
  // the first screen was about: the point, the body turning to it, the thread
  // drawn to it and the ring settling once. Decided once per mount and asked
  // in the effect, so a second run of it plays the same answer.
  const arrival = useRef(state.mode === "demo" ? chosen : null);
  const a1Plays = useRef<boolean | null>(null);
  const [a1, setA1] = useState(false);
  useEffect(() => {
    if (a1Plays.current === null) a1Plays.current = arrival.current !== null && playOnce(A1, playedInTab);
    if (!a1Plays.current || reducedMotion()) return;
    setA1(true);
    const done = window.setTimeout(() => setA1(false), A1_MS);
    return () => window.clearTimeout(done);
  }, []);
  // Another choice ends it at once, and it is not played for that one.
  if (a1 && chosen !== arrival.current) setA1(false);
  const finding = a1 && chosen === arrival.current;
  const choose = useCallback((next: string | null): void => {
    setChoice(next);
    window.history.replaceState(window.history.state, "", next === null ? hrefFor.body : hrefFor.bodyAt(next));
  }, []);
  const toggle = (region: string): void => {
    const button = list.current?.querySelector(`[data-region="${CSS.escape(region)}"] > h2 > button`) ?? null;
    pressed.current = button === null ? null : { button, top: button.getBoundingClientRect().top };
    choose(region === chosen ? null : region);
  };

  // A place pressed on the figure is the same choice, but there is no button to
  // hold still, and the slot may be anywhere: on a phone it is below the figure.
  // It has to be open before it can be brought into view. First as much of it
  // as there is room for, then its header, in case there was not room for all.
  const pick = useCallback(
    (place: Place): void => {
      const region = regionForPlace(place, places.map((mentioned) => mentioned.region));
      if (region === null) return;
      flushSync(() => choose(region));
      const slot = list.current?.querySelector(`[data-region="${CSS.escape(region)}"]`);
      if (underFigure(stageRef.current, slot)) return;
      for (const part of [slot, slot?.querySelector("h2 > button")]) part?.scrollIntoView({ block: "nearest" });
    },
    [places, choose],
  );

  // The pointer can rest on one slot while the focus is in another. The latest
  // one counts, and when it lets go the one that still holds is back.
  const emphasise = (region: string, on: boolean): void =>
    setHeld((current) => {
      const others = current.filter((other) => other !== region);
      return on ? [...others, region] : others;
    });

  const a = copy.atlas;
  const hasPlaces = places.length > 0;

  return (
    <div className="wrap atlas">
      <header className="atlas-head">
        <p className="label">{copy.nav.body}</p>
        <h1>{a.title}</h1>
        {hasPlaces && (
          <>
            <p className="atlas-summary">{a.summary(summary.places, summary.notes, summary.first, summary.last)}</p>
            <p className="muted">{a.hint}</p>
          </>
        )}
      </header>
      {hasPlaces ? (
        <div className="atlas-stage" ref={stageRef} data-a1={finding ? "play" : undefined}>
          <AtlasFigure places={figurePlaces} selected={chosen} frameRef={frameRef} onPoints={setPoints} onPick={pick} />
          <ul className="atlas-list" ref={list}>
            {slots.map(({ place, row }) => (
              <AtlasSlot
                key={place.region}
                place={place}
                row={row}
                open={place.region === chosen}
                onToggle={() => toggle(place.region)}
                onEmphasis={(on) => emphasise(place.region, on)}
              />
            ))}
          </ul>
          <AtlasThreads
            places={figurePlaces}
            selected={chosen}
            emphasis={held.at(-1) ?? null}
            points={points}
            drawing={finding}
            stageRef={stageRef}
            frameRef={frameRef}
          />
        </div>
      ) : (
        <>
          <p className="empty">
            <GapIcon />
            <span>{copy.overview.noRegions}</span>
          </p>
          <a href={hrefFor.overview}>{copy.nav.overview}</a>
        </>
      )}
    </div>
  );
}
