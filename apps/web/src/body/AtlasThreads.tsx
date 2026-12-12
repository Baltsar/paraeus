import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { flushSync } from "react-dom";
import type { AtlasPlace } from "../model/atlasPlaces";
import { isBackPlace, placesOf, type Place } from "./places";
import { threadPath, type Point, type Projected } from "./threads";

type Thread = { region: string; place: Place; away: boolean; path: string; end: Point };
type Drawing = { threads: Thread[]; clipPath: string };
type Tone = "chosen" | "hover" | "base";

type AtlasThreadsProps = {
  places: AtlasPlace[];
  selected: string | null;
  emphasis: string | null;
  points: Projected | null;
  /** A1 draws the chosen thread from its slot to its place. */
  drawing: boolean;
  stageRef: RefObject<HTMLDivElement | null>;
  frameRef: RefObject<HTMLDivElement | null>;
};

const NOTHING: Drawing = { threads: [], clipPath: "none" };

// There is one stage at a time, so one name is enough.
const DRAW_MASK = "atlas-a1-draw";

// Only the stylesheet knows whether the slots stand beside the figure.
const drawsThreads = (stage: HTMLElement): boolean => getComputedStyle(stage).getPropertyValue("--atlas-lines").trim() === "on";

// Where the flat figure has drawn its places, in the same form as the 3D body
// reports its own, so that the drawing below never knows which one it was.
const flatPoints = (frame: HTMLElement, places: readonly AtlasPlace[]): Projected => {
  const box = frame.getBoundingClientRect();
  const points: Projected = {};
  if (box.width === 0 || box.height === 0) return points;
  for (const place of places.flatMap(({ region }) => placesOf(region))) {
    const spot = frame.querySelector(`[data-place="${place}"]`)?.getBoundingClientRect();
    if (spot === undefined) continue;
    points[place] = {
      x: (spot.left + spot.width / 2 - box.left) / box.width,
      y: (spot.top + spot.height / 2 - box.top) / box.height,
      away: isBackPlace(place),
    };
  }
  return points;
};

const threadsOf = (stage: HTMLElement, frame: HTMLElement, places: readonly AtlasPlace[], points: Projected): Thread[] => {
  const origin = stage.getBoundingClientRect();
  const box = frame.getBoundingClientRect();
  return places.flatMap(({ region, column }): Thread[] => {
    const slot = stage.querySelector(`.atlas-slot[data-region="${CSS.escape(region)}"]`);
    const header = slot?.querySelector("h2 > button")?.getBoundingClientRect();
    if (slot === null || header === undefined) return [];
    const edges = slot.getBoundingClientRect();
    const start: Point = { x: (column === "left" ? edges.right : edges.left) - origin.left, y: header.top + header.height / 2 - origin.top };
    const figureEdge = (column === "left" ? box.left : box.right) - origin.left;
    return placesOf(region).flatMap((place): Thread[] => {
      const point = points[place];
      if (point === undefined) return [];
      const end: Point = { x: box.left + point.x * box.width - origin.left, y: box.top + point.y * box.height - origin.top };
      return [{ region, place, away: point.away, path: threadPath(start, figureEdge, end), end }];
    });
  });
};

// The words under the figure are in the way of threads from slots further down
// the page. The sticky figure is one layer, so a thread cannot run over the body
// and behind the words; instead the drawing leaves the words out.
const aroundWords = (stage: HTMLElement): string => {
  const air = 4;
  const { left, top, width, height } = stage.getBoundingClientRect();
  const holes = [...stage.querySelectorAll(".atlas-controls > *")].map((element) => {
    const box = element.getBoundingClientRect();
    const across = box.width + 2 * air;
    return `M${box.left - left - air} ${box.top - top}h${across}v${box.height}h${-across}z`;
  });
  return `path(evenodd, "M0 0H${width}V${height}H0z${holes.join("")}")`;
};

/**
 * One thread from every slot to each place it names, drawn over the whole
 * stage. A picture only: the slots say everything in words.
 */
export function AtlasThreads({ places, selected, emphasis, points, drawing, stageRef, frameRef }: AtlasThreadsProps): ReactElement {
  const [{ threads, clipPath }, setDrawing] = useState<Drawing>(NOTHING);

  const measure = useCallback((): void => {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (stage === null || frame === null) return;
    setDrawing(drawsThreads(stage) ? { threads: threadsOf(stage, frame, places, points ?? flatPoints(frame, places)), clipPath: aroundWords(stage) } : NOTHING);
  }, [places, points, stageRef, frameRef]);

  // Before the paint, so a choice and its threads are seen at the same time.
  // On arrival the stage is not there yet; the observer below draws that once.
  const latest = useRef(measure);
  useLayoutEffect(() => {
    latest.current = measure;
    measure();
  }, [measure, selected]);

  // The listeners go through the ref, so that a body that turns, with new
  // points in every frame, does not set them all up again each time.
  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;
    let pending = 0;
    // The figure is sticky: drawn a frame late, the threads would trail it.
    const redraw = (): void => flushSync(() => latest.current());
    const redrawOnce = (): void => {
      if (pending !== 0) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        redraw();
      });
    };
    const observer = new ResizeObserver(redraw);
    // The body too: whatever appears above the stage moves it under the figure.
    // And the words the threads go around, each by itself, because they can
    // change width without any box around them doing so.
    const observe = (): void => {
      observer.disconnect();
      for (const element of [document.body, stage, ...stage.querySelectorAll(".atlas-slot, .atlas-figure, .atlas-frame, .atlas-controls > *")]) observer.observe(element);
    };
    observe();
    // Those words come and go. Observing a box also reports it once, and that
    // draws the threads around the new ones.
    const words = new MutationObserver(observe);
    for (const controls of stage.querySelectorAll(".atlas-controls")) words.observe(controls, { childList: true });
    window.addEventListener("scroll", redrawOnce, { passive: true });
    // The chosen slot is measured before its lift, and has moved after it.
    stage.addEventListener("transitionend", redrawOnce);
    return () => {
      words.disconnect();
      observer.disconnect();
      window.removeEventListener("scroll", redrawOnce);
      stage.removeEventListener("transitionend", redrawOnce);
      cancelAnimationFrame(pending);
    };
  }, [places, stageRef]);

  const toneOf = (region: string): Tone => (region === selected ? "chosen" : region === emphasis ? "hover" : "base");
  const drawn = (region: string): boolean => drawing && region === selected;

  // The chosen thread is drawn through a mask, which follows the thread as the
  // body turns. A dash of the thread itself would fight the dashes of a place
  // on the back, and a thread whose length changes in every frame.
  return (
    <svg className="atlas-threads no-print" aria-hidden="true" style={{ clipPath }}>
      {drawing && (
        <defs>
          <mask id={DRAW_MASK} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            {threads
              .filter(({ region }) => drawn(region))
              .map(({ region, place, path }) => (
                <path key={`${region}-${place}`} className="atlas-draw" d={path} pathLength={1} />
              ))}
          </mask>
        </defs>
      )}
      {threads.map(({ region, place, away, path, end }) => (
        <g key={`${region}-${place}`} className="atlas-thread" data-region={region} data-place={place} data-away={away} data-tone={toneOf(region)}>
          <path d={path} mask={drawn(region) ? `url(#${DRAW_MASK})` : undefined} />
          <circle cx={end.x} cy={end.y} r="3" />
        </g>
      ))}
    </svg>
  );
}
