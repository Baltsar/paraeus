import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactElement } from "react";
import { BACK, dragged, eased, endOf, FRONT, isTurning, otherEnd, pointAt, regionAt, STEPS, type EntryRegion } from "./turn";

const STILLS: readonly string[] = Object.entries(import.meta.glob<string>("./stills/*.webp", { eager: true, query: "?url", import: "default" }))
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url);

if (STILLS.length !== STEPS) throw new Error(`The turn needs ${STEPS} stills and has ${STILLS.length}.`);

/** The figure with its back to the reader, the still the first screen opens on. */
export const BACK_STILL: string = STILLS[BACK] ?? "";

const TURN_MS = 720;
const LEAN_MS = 260;
// How far the figure leans under a pointer, in steps. Enough to see that it can
// be turned, and not enough to close the window it has open.
const LEAN = 1;
// A shorter movement than this is a press.
const PRESS = 6;
// Until the person takes hold of it, the figure turns slowly from side to side by
// itself, so that a phone, where nothing hovers, also shows that it turns.
const AUTO_REST_MS = 2600;
const AUTO_TURN_MS = 3600;

const movesFreely = (): boolean => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Drag = { pointer: number; x: number; from: number; width: number; moved: boolean };

export type Turn = {
  step: number;
  region: EntryRegion;
  turnTo: (region: EntryRegion) => void;
  onEnter: (event: ReactPointerEvent) => void;
  onLeave: () => void;
  onDown: (event: ReactPointerEvent) => void;
  onMove: (event: ReactPointerEvent) => void;
  onUp: (event: ReactPointerEvent) => void;
  onCancel: () => void;
};

/** One thing to do on the first screen: turn the body. Which side it shows decides what is read. */
export function useTurn(): Turn {
  const [step, setStep] = useState(BACK);
  const now = useRef(BACK);
  const frame = useRef(0);
  const drag = useRef<Drag | null>(null);
  const leaning = useRef(false);
  const ready = useRef(false);
  const auto = useRef(true);
  const rest = useRef(0);

  // The other stills are asked for when the first one is on the screen. Until they
  // are there, a press shows the other side at once instead of turning through pictures that are missing.
  useEffect(() => {
    let cancelled = false;
    const images = STILLS.map((src) => {
      const image = new Image();
      image.src = src;
      return image;
    });
    Promise.all(images.map((image) => image.decode()))
      .then(() => {
        ready.current = !cancelled;
        if (ready.current && movesFreely()) keepTurning();
      })
      .catch(() => {
        // A still that cannot be read is one that is never turned through.
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame.current);
      window.clearTimeout(rest.current);
    };
  }, []);

  const show = (value: number): void => {
    now.current = value;
    setStep(value);
  };
  const animate = (target: number, duration: number, then?: () => void): void => {
    cancelAnimationFrame(frame.current);
    if (!ready.current || !movesFreely()) {
      show(target);
      return;
    }
    const from = now.current;
    const time = duration * Math.sqrt(Math.abs(target - from) / FRONT);
    const start = performance.now();
    const tick = (at: number): void => {
      const part = time === 0 ? 1 : (at - start) / time;
      show(part >= 1 ? target : from + (target - from) * eased(part));
      if (part < 1) frame.current = requestAnimationFrame(tick);
      else then?.();
    };
    frame.current = requestAnimationFrame(tick);
  };
  // Rests on a side, then turns to the other one, for as long as nobody has touched it.
  function keepTurning(): void {
    rest.current = window.setTimeout(() => {
      if (auto.current) animate(otherEnd(now.current), AUTO_TURN_MS, keepTurning);
    }, AUTO_REST_MS);
  }
  // Anything the person does with the figure or the line ends the turning for good.
  const takeOver = (): void => {
    auto.current = false;
    window.clearTimeout(rest.current);
  };

  return {
    step,
    region: regionAt(step),
    turnTo: (region) => {
      takeOver();
      leaning.current = false;
      animate(endOf(region), TURN_MS);
    },
    onEnter: (event) => {
      if (event.pointerType !== "mouse" || drag.current !== null || !ready.current || !movesFreely()) return;
      takeOver();
      const end = endOf(regionAt(now.current));
      leaning.current = true;
      animate(end === BACK ? end + LEAN : end - LEAN, LEAN_MS * 3);
    },
    // Only a lean is taken back: a figure on its way to the other side goes there
    // also when the pointer that sent it has left.
    onLeave: () => {
      if (!leaning.current) return;
      leaning.current = false;
      animate(endOf(regionAt(now.current)), LEAN_MS * 3);
    },
    onDown: (event) => {
      if (event.button !== 0) return;
      takeOver();
      cancelAnimationFrame(frame.current);
      leaning.current = false;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointer: event.pointerId, x: event.clientX, from: now.current, width: event.currentTarget.getBoundingClientRect().width, moved: false };
    },
    onMove: (event) => {
      const held = drag.current;
      if (held === null || held.pointer !== event.pointerId) return;
      const distance = event.clientX - held.x;
      held.moved ||= Math.abs(distance) > PRESS;
      if (held.moved) show(dragged(held.from, distance, held.width));
    },
    onUp: (event) => {
      const held = drag.current;
      if (held === null || held.pointer !== event.pointerId) return;
      drag.current = null;
      animate(held.moved ? endOf(regionAt(now.current)) : otherEnd(held.from), TURN_MS);
    },
    // The browser took the finger for a scroll. The figure goes back to a side.
    onCancel: () => {
      drag.current = null;
      animate(endOf(regionAt(now.current)), TURN_MS);
    },
  };
}

/**
 * The plaster figure in its niche. A picture of what the card beside it says,
 * so it is hidden from assistive technology. It turns by pointer drag; the
 * segmented buttons under it (Welcome) do the same turn from a keyboard.
 */
export function TurningFigure({ turn }: { turn: Turn }): ReactElement {
  const [x, y] = pointAt(turn.step);
  const place = { "--x": x, "--y": y } as CSSProperties;
  return (
    <div className="entry-figure" style={place} data-turning={isTurning(turn.step)} aria-hidden="true">
      <div className="entry-niche" onPointerEnter={turn.onEnter} onPointerLeave={turn.onLeave} onPointerDown={turn.onDown} onPointerMove={turn.onMove} onPointerUp={turn.onUp} onPointerCancel={turn.onCancel}>
        <div className="entry-cast">
          <img src={STILLS[Math.round(turn.step)]} alt="" width="900" height="1800" fetchPriority="high" decoding="sync" draggable="false" />
          <span className="entry-spot" />
        </div>
      </div>
      <span className="entry-thread" />
    </div>
  );
}
