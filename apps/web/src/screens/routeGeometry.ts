/**
 * Where a route drawing's parts go, in pixels of the box it is drawn in. The
 * drawing is always as wide as its box (1:1), so the arch's stroke starts on
 * the text edge on the left and the end mark's stroke ends on it on the right,
 * and the drawing lines up with the text above and below it.
 */

export type RouteSize = "mini" | "full";

export type RouteGeometry = {
  width: number;
  height: number;
  arch: string;
  record: string;
  dot: { cx: number; cy: number };
  // Two when the note goes direct (a closed channel), one when via our server.
  threads: string[];
  end: { cx: number; cy: number; r: number };
  server: { x: number; y: number } | null;
  // x of "krypterat" or of the server, halfway between the note and the end.
  mid: number;
  text: { mid: number; destination: number; place: number; device: number };
};

// Half of the 1.5 px strokes: the visible edge sits on the box edge.
const HALF_STROKE = 0.75;
const NOTE_X = 16.75;
const SERVER = 14;

const SIZES = {
  mini: { height: 54, r: 6, gap: 3.5, top: 10, dotY: 28, archTop: 32, archFoot: 52, rec: [40, 46], text: { mid: 25, destination: 31, place: 45, device: 0 } },
  full: { height: 84, r: 7, gap: 4, top: 14, dotY: 42, archTop: 46, archFoot: 68, rec: [54, 60], text: { mid: 32, destination: 40, place: 55, device: 81 } },
} as const;

const fmt = (n: number): string => String(Math.round(n * 100) / 100);

export const routeGeometry = (width: number, size: RouteSize, via: boolean): RouteGeometry => {
  const s = SIZES[size];
  const cx = width - HALF_STROKE - s.r;
  const mid = (NOTE_X + cx) / 2;
  const half = s.gap / 2;
  const threads = via
    ? [`M${fmt(NOTE_X)} ${s.dotY} V${s.top} H${fmt(cx - s.r)}`]
    : [
        `M${fmt(NOTE_X - half)} ${s.dotY} V${fmt(s.top - half)} H${fmt(cx)}`,
        `M${fmt(NOTE_X + half)} ${s.dotY} V${fmt(s.top + half)} H${fmt(cx)}`,
      ];
  return {
    width,
    height: s.height,
    arch: `M${HALF_STROKE} ${s.archFoot} V${s.archTop} A16 16 0 0 1 32.75 ${s.archTop} V${s.archFoot} Z`,
    record: `M8.75 ${s.rec[0]} H24.75 M8.75 ${s.rec[1]} H24.75`,
    dot: { cx: NOTE_X, cy: s.dotY },
    threads,
    end: { cx, cy: s.top, r: s.r },
    server: via ? { x: mid - SERVER / 2, y: s.top - SERVER / 2 } : null,
    mid,
    text: s.text,
  };
};
