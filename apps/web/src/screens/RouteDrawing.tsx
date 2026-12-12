import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { A2, houseEase, playedInTab, playOnce, reducedMotion } from "../motion/once";
import { useCopy } from "../ui";
import { routeGeometry, type RouteSize } from "./routeGeometry";

// A2, "Vart?": the arch is drawn (ARCH_MS), then the thread from the note
// through the top of the arch to the AI service (THREAD_MS), and it stops
// there. Nothing travels along the thread: the sheet asks first.
const ARCH_MS = 400;
const THREAD_MS = 600;

const drawn = (from: Keyframe = {}, to: Keyframe = {}): Keyframe[] => [
  { strokeDasharray: "1 1", strokeDashoffset: 1, ...from },
  { strokeDasharray: "1 1", strokeDashoffset: 0, ...to },
];

// Measures its own box and draws at 1:1 in it, so the arch's stroke starts on
// the text edge and the end mark ends on it. Until the box is measured it keeps
// the drawing's height, so nothing below it jumps.
const useWidth = (): [React.RefObject<HTMLDivElement | null>, number | null] => {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const measure = (): void => setWidth(element.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [box, width];
};

/**
 * Where a note would go. The arch is the edge of this device. A double thread
 * marked "krypterat" goes straight to the AI service; a single thread through a
 * square goes via our server, which reads the text. No padlock: the drawing
 * itself says who is on the way.
 */
export function RouteDrawing({
  size,
  via,
  destination,
  place,
  animate = false,
}: {
  size: RouteSize;
  via: boolean;
  destination: string;
  place: string;
  animate?: boolean;
}): ReactElement {
  const c = useCopy().copy.route;
  const [box, width] = useWidth();
  const svg = useRef<SVGSVGElement>(null);
  // Decided once per drawing, so a second run of the effect plays the same answer.
  const plays = useRef<boolean | null>(null);
  const ready = width !== null && width > 0;

  useEffect(() => {
    if (!animate || !ready) return;
    if (plays.current === null) plays.current = playOnce(A2, playedInTab);
    const still = svg.current;
    const easing = houseEase();
    if (!plays.current || still === null || easing === null || reducedMotion()) return;
    const timing = { easing, fill: "backwards" } as const;
    const arch = still.querySelector<SVGElement>(".a2-arch");
    const threads = [...still.querySelectorAll<SVGElement>(".a2-thread")];
    const animations = [
      ...(arch === null ? [] : [arch.animate(drawn({ fillOpacity: 0 }, { fillOpacity: 1 }), { ...timing, id: "a2-arch", duration: ARCH_MS })]),
      ...threads.map((thread) => thread.animate(drawn(), { ...timing, id: "a2-thread", duration: THREAD_MS, delay: ARCH_MS })),
    ];
    return () => {
      for (const animation of animations) animation.cancel();
    };
  }, [animate, ready]);

  const geometry = routeGeometry(ready ? width : 0, size, via);
  return (
    <div ref={box} className="route-box" data-size={size} style={{ height: geometry.height }}>
      {ready && (
        <svg
          ref={svg}
          className="route a2"
          data-route={via ? "via" : "direct"}
          width={width}
          height={geometry.height}
          viewBox={`0 0 ${width} ${geometry.height}`}
          aria-hidden="true"
          focusable="false"
        >
          <path className="a2-arch" d={geometry.arch} pathLength={1} />
          <path className="a2-record" d={geometry.record} />
          {geometry.threads.map((d) => (
            <path key={d} className="a2-thread" d={d} pathLength={1} />
          ))}
          <circle className="a2-note" cx={geometry.dot.cx} cy={geometry.dot.cy} r={3.5} />
          {geometry.server === null ? (
            <text x={geometry.mid} y={geometry.text.mid} textAnchor="middle" className="route-encrypted">
              {c.encrypted}
            </text>
          ) : (
            <>
              <rect className="a2-server" x={geometry.server.x} y={geometry.server.y} width={14} height={14} rx={2} />
              <text x={geometry.mid} y={geometry.text.destination} textAnchor="middle">
                {c.server}
              </text>
              <text x={geometry.mid} y={geometry.text.place} textAnchor="middle" className="route-place">
                {c.serverPlace}
              </text>
            </>
          )}
          <circle className="a2-berget" cx={geometry.end.cx} cy={geometry.end.cy} r={geometry.end.r} />
          <text x={width} y={geometry.text.destination} textAnchor="end" className="route-destination">
            {destination}
          </text>
          <text x={width} y={geometry.text.place} textAnchor="end" className="route-place">
            {place}
          </text>
          {size === "full" && (
            <text x={0} y={geometry.text.device} className="route-place">
              {c.device}
            </text>
          )}
        </svg>
      )}
    </div>
  );
}
