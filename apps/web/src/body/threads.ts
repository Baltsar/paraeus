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

// Straight out from the slot to the middle of the gap, then straight to the
// place, so every thread on a side turns on the same line.
export const threadPath = (start: Point, figureEdge: number, end: Point): string => {
  const px = (value: number): string => value.toFixed(1);
  const elbow = (start.x + figureEdge) / 2;
  return `M${px(start.x)} ${px(start.y)}H${px(elbow)}L${px(end.x)} ${px(end.y)}`;
};
