// What a thread is made of: where the body's places are and how the line runs
// from a slot to one of them. Pure, so the flat figure and the 3D body draw
// the same threads.

import type { Place } from "./places";

export type Point = { x: number; y: number };

/**
 * Where each place is, from 0 to 1 across the figure's box. Away means that it
 * sits on the side of the body turned from the viewer.
 */
export type Projected = Partial<Record<Place, { x: number; y: number; away: boolean }>>;

// Half of the smallest target a finger hits without aiming, in CSS pixels.
export const FINGER_REACH = 24;

/**
 * The place a press was meant for: the nearest one within a finger's reach of
 * it, measured on the screen and not on the body, so that a small figure on a
 * phone is as easy to hit as a large one. Of two that are as near, the one on
 * the side turned to the viewer.
 */
export const placeNear = (points: Projected, press: Point, box: { width: number; height: number }, reach: number = FINGER_REACH): Place | null => {
  let best: { place: Place; distance: number; away: boolean } | null = null;
  for (const [place, point] of Object.entries(points) as [Place, { x: number; y: number; away: boolean }][]) {
    const distance = Math.hypot(point.x * box.width - press.x, point.y * box.height - press.y);
    if (distance > reach) continue;
    if (best === null || distance < best.distance - 0.5 || (Math.abs(distance - best.distance) <= 0.5 && best.away && !point.away)) {
      best = { place, distance, away: point.away };
    }
  }
  return best?.place ?? null;
};

// Straight out from the slot to the middle of the gap, then straight to the
// place, so every thread on a side turns on the same line.
export const threadPath = (start: Point, figureEdge: number, end: Point): string => {
  const px = (value: number): string => value.toFixed(1);
  const elbow = (start.x + figureEdge) / 2;
  return `M${px(start.x)} ${px(start.y)}H${px(elbow)}L${px(end.x)} ${px(end.y)}`;
};
