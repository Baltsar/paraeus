/** The explaining animations, by name: where (A1), what (B1) and where to (A2). */
export const A1 = "a1";
export const B1 = "b1";
export const A2 = "a2";

/**
 * The animations that have played in this tab. In memory only and written
 * nowhere, so a new tab or a reload plays each of them once more.
 */
export const playedInTab: Set<string> = new Set<string>();

/** True the first time a key is asked for, and false after that. */
export const playOnce = (key: string, seen: Set<string>): boolean => {
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
};

/** Whether the person has asked for less motion. Asked each time, because it can change. */
export const reducedMotion = (): boolean => typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The house easing, read from the stylesheet, so that a script never keeps a
 * curve of its own. Null when the stylesheet has none, and then nothing moves.
 */
export const houseEase = (): string | null => {
  const ease = getComputedStyle(document.documentElement).getPropertyValue("--ease").trim();
  return ease === "" ? null : ease;
};
