import { measure, shown, type Shown } from "./measure";

// The door's motion, as the canvas drew it: the figure turns while s4 scrolls, the notes,
// tags and ink come and go by screen, and after the promises the figure becomes the app's
// body view. It runs only while the door shows, and on "#/demo" it hands the page to the app.
const SCREENS = 8;
const DEMO_HASH = "#/demo";

type Parts = {
  page: HTMLElement;
  fig: HTMLElement;
  atlas: HTMLImageElement;
  tagsA: HTMLElement;
  tagsB: HTMLElement;
  noteA: HTMLElement;
  noteB: HTMLElement;
  stills: HTMLImageElement[];
  screens: HTMLElement[];
};

const partsOf = (door: HTMLElement): Parts | null => {
  const one = (selector: string): HTMLElement | null => door.querySelector<HTMLElement>(selector);
  const page = one(".page");
  const fig = one(".fig");
  const atlas = door.querySelector<HTMLImageElement>("img.atlas");
  const tagsA = one(".tags-a");
  const tagsB = one(".tags-b");
  const noteA = one(".note.west");
  const noteB = one(".note.east");
  // In page order: s0 to s5, the view, then s6.
  const screens = Array.from(door.querySelectorAll<HTMLElement>("section.screen"));
  if (page === null || fig === null || atlas === null) return null;
  if (tagsA === null || tagsB === null || noteA === null || noteB === null) return null;
  if (screens.length !== SCREENS) return null;
  return {
    page,
    fig,
    atlas,
    tagsA,
    tagsB,
    noteA,
    noteB,
    stills: Array.from(door.querySelectorAll<HTMLImageElement>("img.still")),
    screens,
  };
};

const apply = (parts: Parts, state: Shown): void => {
  parts.page.classList.toggle("ink", state.ink);
  parts.tagsA.classList.toggle("on", state.tagsA);
  parts.tagsB.classList.toggle("on", state.tagsB);
  parts.noteA.classList.toggle("on", state.noteA !== "off");
  parts.noteA.classList.toggle("sel", state.noteA === "selected");
  parts.noteB.classList.toggle("on", state.noteB);
  parts.stills.forEach((still, index) => still.classList.toggle("on", index === state.still));
  // A view that has not loaded would leave an empty arch, so the figure keeps its bone.
  const ready = parts.atlas.complete && parts.atlas.naturalWidth > 0;
  parts.fig.dataset.change = state.change === "view" && !ready ? "bone" : state.change;
};

// Only still 00 loads with the page; the turn's frames, the bone and the view come once
// everything else is in.
const loadLater = (images: readonly HTMLImageElement[]): void => {
  for (const image of images) {
    const source = image.dataset.src;
    if (source === undefined) continue;
    image.src = source;
    delete image.dataset.src;
  }
};

export function startDoor(startApp: () => Promise<void>): void {
  const door = document.getElementById("door");
  if (door === null) return;
  const parts = partsOf(door);
  if (parts === null) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  let pending = 0;
  const update = (): void => {
    pending = 0;
    const rects = parts.screens.map((screen) => screen.getBoundingClientRect());
    const tops = rects.map((rect) => rect.top);
    const heights = rects.map((rect) => rect.height);
    apply(parts, shown(measure(tops, heights, window.innerHeight, reduced.matches)));
  };
  // One measure per frame, however many scroll events arrive in it.
  const tick = (): void => {
    if (pending === 0) pending = window.requestAnimationFrame(update);
  };

  // The story's button is a link to "#/demo" on this same page, so no load starts the app.
  const onHash = (): void => {
    if (window.location.hash !== DEMO_HASH) return;
    window.removeEventListener("scroll", tick);
    window.removeEventListener("resize", tick);
    window.removeEventListener("hashchange", onHash);
    if (pending !== 0) window.cancelAnimationFrame(pending);
    // The door stays on screen until the app has mounted, so a slow phone never shows a
    // blank page between the tap and the made-up record.
    void startApp().then(() => {
      document.documentElement.dataset.boot = "app";
      window.scrollTo({ top: 0 });
    });
  };

  // The app loads the door again at an anchor such as "#s6" by a reload, with the
  // browser's scroll restoring off; a reload does not go to the anchor by itself.
  const anchor = window.location.hash.startsWith("#/") ? null : document.getElementById(window.location.hash.slice(1));
  if (anchor !== null && window.scrollY === 0) anchor.scrollIntoView({ behavior: "instant", block: "start" });
  // A reload of the door itself keeps the reader's place.
  window.history.scrollRestoration = "auto";
  window.addEventListener("scroll", tick, { passive: true });
  window.addEventListener("resize", tick);
  window.addEventListener("hashchange", onHash);
  // The view may arrive after the reader got there; show it then.
  parts.atlas.addEventListener("load", tick);
  update();
  // A tap on the button before this script arrived changed the hash with nobody listening.
  onHash();

  const later = Array.from(door.querySelectorAll<HTMLImageElement>("img[data-src]"));
  if (document.readyState === "complete") loadLater(later);
  else window.addEventListener("load", () => loadLater(later), { once: true });
}
