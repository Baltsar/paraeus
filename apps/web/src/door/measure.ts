// Which screen of the door holds the middle of the window, which still the figure shows,
// and how far it has become the app's body view. Ported from the canvas's measure()
// (story.dc.html), without its early return for windows over 1400 px: that was for the
// canvas frame, and here it would hold a tall monitor on the first screen.

// After the promises the figure changes: first the hip bones show, then the app's view.
export type Change = "none" | "bone" | "view";

export type Measured = { act: number; frame: number; change: Change };

export type Shown = {
  tagsA: boolean;
  noteA: "off" | "on" | "selected";
  noteB: boolean;
  tagsB: boolean;
  ink: boolean;
  still: number;
  change: Change;
};

const TURN = 4;
const VIEW = 6;
const LAST_ACT = 7;
const LAST_FRAME = 12;
// The share of a long screen's extra height that moves the figure; the rest holds it.
const TURNING = 0.8;
// How far through the view screen the bone shows, and then the view.
const BONE_AT = 0.25;
const VIEW_AT = 0.6;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export const measure = (tops: readonly number[], heights: readonly number[], vh: number, reducedMotion: boolean): Measured => {
  let act = 0;
  tops.forEach((top, index) => {
    if (top <= vh * 0.5) act = index;
  });
  // How far through the long screen at `index` the window has come, from 0 to 1.
  const through = (index: number): number => clamp01(-(tops[index] ?? 0) / Math.max(1, ((heights[index] ?? 0) - vh) * TURNING));

  let frame = act > TURN ? LAST_FRAME : 0;
  if (act === TURN) frame = Math.round(through(TURN) * LAST_FRAME);
  // Without motion the figure only shows its back or its front, never the frames between.
  if (reducedMotion) frame = frame >= LAST_FRAME / 2 ? LAST_FRAME : 0;

  let change: Change = act > VIEW ? "view" : "none";
  if (act === VIEW) {
    const p = through(VIEW);
    change = p >= VIEW_AT ? "view" : p >= BONE_AT ? "bone" : "none";
  }
  return { act, frame, change };
};

export const shown = ({ act, frame, change }: Measured): Shown => ({
  tagsA: act === 1,
  noteA: act === 3 ? "selected" : act === 2 ? "on" : "off",
  noteB: act === TURN && frame === LAST_FRAME,
  tagsB: act === 5,
  ink: act === LAST_ACT,
  still: frame,
  change,
});
