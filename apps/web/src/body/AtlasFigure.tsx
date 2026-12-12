import { Component, lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import type { AtlasPlace } from "../model/atlasPlaces";
import { useCopy } from "../ui";
import type { Facing } from "./BodyModel";
import { Figure2D } from "./Figure2D";
import { isBackPlace, placesOf, type Place } from "./places";
import type { Projected } from "./threads";

const BodyModel = lazy(() => import("./BodyModel").then((module) => ({ default: module.BodyModel })));

type Side = "front" | "back";

const SIDES: readonly Side[] = ["front", "back"];

// The side the body turns to the viewer, read from where its places are, so
// that it says what is seen also while the body turns.
const sideOf = (points: Projected): Side =>
  (Object.entries(points) as [Place, { away: boolean }][]).some(([place, { away }]) => away !== isBackPlace(place)) ? "back" : "front";

// Asked once, and not before the first figure. three draws with WebGL 2 only.
// The context is let go of, because a browser only keeps so many. Some answer
// with an error, and this is asked in the middle of drawing the screen.
let drawable: boolean | null = null;
const canDraw3d = (): boolean => {
  if (drawable === null) {
    try {
      const context = document.createElement("canvas").getContext("webgl2");
      drawable = context !== null;
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      drawable = false;
    }
  }
  return drawable;
};

// The choice of the flat figure holds for the visit and is saved nowhere.
let flatChosen = false;

// The code, the model and the renderer each fail in a place of their own, and
// all of them end up here.
class ModelBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    this.props.onFail();
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

type AtlasFigureProps = {
  places: AtlasPlace[];
  selected: string | null;
  frameRef: RefObject<HTMLDivElement | null>;
  /** Null means that the flat figure is shown and can be measured. */
  onPoints: (points: Projected | null) => void;
  onPick: (place: Place) => void;
};

/**
 * The figure in the middle of the body screen. The flat one is there at once,
 * and the 3D body takes its place when it has drawn itself. The frame is only
 * a picture of what the slots say, so it is hidden from assistive technology,
 * and everything a person can read or press stands outside it.
 *
 * Memoised because a body that turns gives its screen new points in every
 * frame, and none of them changes anything in here.
 */
export const AtlasFigure = memo(function AtlasFigure({ places, selected, frameRef, onPoints, onPick }: AtlasFigureProps): ReactElement {
  const { copy } = useCopy();
  const [usable, setUsable] = useState(canDraw3d);
  const [flat, setFlat] = useState(() => flatChosen);
  // Which side the 3D body shows; null until it has drawn itself.
  const [side, setSide] = useState<Side | null>(null);
  const [facing, setFacing] = useState<Facing>("auto");
  const [facedFor, setFacedFor] = useState(selected);
  const regions = useMemo(() => places.map((place) => place.region), [places]);
  const wants3d = usable && !flat;
  const shows3d = wants3d && side !== null;

  // A side that was pressed holds until the next choice, wherever it is made.
  if (facedFor !== selected) {
    setFacedFor(selected);
    setFacing("auto");
  }

  // A canvas on its way out can draw one more frame, and the points in it must
  // not be put on the flat figure. Leaving shuts them out at once: a frame can
  // come before the commit that takes the canvas away.
  const drawing = useRef(wants3d);
  useLayoutEffect(() => {
    drawing.current = wants3d;
  }, [wants3d]);

  // The figure and its points change in the same breath, so the threads never
  // run to a figure that is not there.
  const onProject = useCallback(
    (points: Projected): void => {
      if (!drawing.current) return;
      setSide(sideOf(points));
      onPoints(points);
    },
    [onPoints],
  );
  const leave3d = useCallback((): void => {
    drawing.current = false;
    setSide(null);
    onPoints(null);
  }, [onPoints]);
  const fail = useCallback((): void => {
    setUsable(false);
    leave3d();
  }, [leave3d]);

  // A browser may take the drawing context back at any time, and what is left
  // then is an empty arch. The event does not bubble, but it can be heard on
  // its way down. The canvas is out of the document before fiber drops its
  // context itself, so leaving is never taken for a failure.
  useEffect(() => {
    const frame = frameRef.current;
    if (frame === null) return;
    frame.addEventListener("webglcontextlost", fail, true);
    return () => frame.removeEventListener("webglcontextlost", fail, true);
  }, [frameRef, fail]);

  const toggleFlat = (): void => {
    flatChosen = !flat;
    setFlat(flatChosen);
    leave3d();
  };
  // Picking the place that is already chosen is also a choice.
  const pick = useCallback(
    (place: Place): void => {
      setFacing("auto");
      onPick(place);
    },
    [onPick],
  );

  return (
    <div className="atlas-figure no-print">
      <div className="atlas-frame" ref={frameRef} data-view={shows3d ? "3d" : "2d"} aria-hidden="true">
        {!shows3d && <Figure2D regions={regions} selected={selected} />}
        {wants3d && (
          <div className="atlas-body">
            <ModelBoundary onFail={fail}>
              <Suspense fallback={null}>
                <BodyModel
                  regions={regions}
                  selected={selected}
                  facing={facing}
                  onProject={onProject}
                  onPick={pick}
                />
              </Suspense>
            </ModelBoundary>
          </div>
        )}
      </div>
      <div className="atlas-controls">
        {shows3d && (
          <div className="segmented" role="group" aria-label={copy.atlas.facing}>
            {SIDES.map((option) => (
              <button key={option} type="button" aria-pressed={side === option} onClick={() => setFacing(option)}>
                {copy.atlas[option]}
              </button>
            ))}
          </div>
        )}
        {!shows3d && regions.flatMap(placesOf).some(isBackPlace) && <p className="muted">{copy.body.backHint}</p>}
        {usable && (
          <button type="button" className="btn btn-quiet" onClick={toggleFlat}>
            {flat ? copy.body.show3d : copy.body.showFlat}
          </button>
        )}
      </div>
    </div>
  );
});
