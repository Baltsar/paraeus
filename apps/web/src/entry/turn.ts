// How the plaster figure on the first screen turns. Pure, so that what a drag or
// a press does can be tested without a browser.

/** The back is the first still and the front is the last one. */
export const STEPS = 13;
export const BACK = 0;
export const FRONT = STEPS - 1;

export type EntryRegion = "spine-lumbar" | "hip-left";

/** The place each side opens, the first one as the screen opens. */
export const ENTRY_REGIONS: readonly EntryRegion[] = ["spine-lumbar", "hip-left"];

export const endOf = (region: EntryRegion): number => (region === "spine-lumbar" ? BACK : FRONT);

/** The figure says which place is read: whatever side is nearer. */
export const regionAt = (step: number): EntryRegion => (step < FRONT / 2 ? "spine-lumbar" : "hip-left");

export const otherEnd = (step: number): number => (step < FRONT / 2 ? FRONT : BACK);

/** Both places face away from the camera in the middle of the turn, and no window is open. */
export const isTurning = (step: number): boolean => step > 2.5 && step < FRONT - 2.5;

const clamp = (value: number): number => Math.min(FRONT, Math.max(BACK, value));

// A drag across this much of the figure's width turns it half a turn.
const HALF_TURN = 0.85;

/**
 * Where a drag takes the figure. There is half a turn and no more, so from either
 * side a drag in any direction leads to the other: nobody has to find out which
 * way it goes.
 */
export const dragged = (from: number, distance: number, width: number): number => {
  const steps = (Math.abs(distance) / (width * HALF_TURN)) * FRONT;
  return clamp(from < FRONT / 2 ? from + steps : from - steps);
};

/** Eased at both ends, from 0 to 1. */
export const eased = (part: number): number => {
  const t = Math.min(1, Math.max(0, part));
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};

// Where the two places are in each still, as parts of its width and height.
// Written by tools/body/render_turn.py.
type Point = readonly [number, number];
export const TRACK: readonly Record<EntryRegion, Point>[] = [
  { "spine-lumbar": [0.5006, 0.3693], "hip-left": [0.4257, 0.4997] },
  { "spine-lumbar": [0.4847, 0.3693], "hip-left": [0.4206, 0.4994] },
  { "spine-lumbar": [0.4698, 0.3693], "hip-left": [0.4209, 0.4992] },
  { "spine-lumbar": [0.4571, 0.3694], "hip-left": [0.4266, 0.4989] },
  { "spine-lumbar": [0.4474, 0.3695], "hip-left": [0.4372, 0.4987] },
  { "spine-lumbar": [0.4413, 0.3696], "hip-left": [0.452, 0.4985] },
  { "spine-lumbar": [0.4392, 0.3697], "hip-left": [0.47, 0.4984] },
  { "spine-lumbar": [0.4413, 0.3698], "hip-left": [0.49, 0.4983] },
  { "spine-lumbar": [0.4473, 0.3699], "hip-left": [0.5106, 0.4983] },
  { "spine-lumbar": [0.4569, 0.37], "hip-left": [0.5305, 0.4984] },
  { "spine-lumbar": [0.4694, 0.3701], "hip-left": [0.5484, 0.4985] },
  { "spine-lumbar": [0.4839, 0.3701], "hip-left": [0.5631, 0.4987] },
  { "spine-lumbar": [0.4995, 0.3702], "hip-left": [0.5736, 0.4989] },
];

export const pointAt = (step: number): Point => {
  const spot = TRACK[Math.round(clamp(step))]?.[regionAt(step)];
  if (spot === undefined) throw new Error(`The turn has no still ${step}.`);
  return spot;
};
