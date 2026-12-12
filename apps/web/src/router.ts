import { useEffect, useState } from "react";
import { reviewBuild } from "./build";
import { isRegion } from "./body/places";

/** The page a note opens over, and returns to when it closes. */
export type Behind = { name: "overview" } | { name: "body"; region: string | null } | { name: "questions" };

export type Route =
  | { name: "home" }
  | { name: "demo" }
  | { name: "paste" }
  | { name: "import" }
  | { name: "overview" }
  | { name: "body"; region: string | null }
  | { name: "note"; id: string; behind: Behind }
  | { name: "key"; noteId: string }
  | { name: "questions" }
  | { name: "about" }
  | { name: "review" };

export type BodyRoute = Extract<Route, { name: "body" }>;

/** A route that is a page of its own: anything but a note, which lies over one. */
export type PageRoute = Exclude<Route, { name: "note" }>;

/**
 * Hash routes keep the app a static site: no server ever sees a path. The
 * review of explanations exists only in the build made for a model on this
 * computer; anywhere else its address opens the start.
 */
const NOTE_ID = /^[0-9a-f]{16}$/;

// "<page>/anteckning/<id>": the note opens as a sheet over that page.
const noteOver = (behind: Behind, rest: readonly string[]): Route | null =>
  rest[0] === "anteckning" && rest[1] !== undefined && NOTE_ID.test(rest[1]) ? { name: "note", id: rest[1], behind } : null;

export function parseRoute(hash: string, review: boolean = reviewBuild): Route {
  const path = hash.replace(/^#\/?/, "");
  const parts = path.split("/");
  const [first, second] = parts;
  if (first === "oversikt") {
    const note = noteOver({ name: "overview" }, parts.slice(1));
    if (note !== null) return note;
  }
  if (first === "fragor") {
    const note = noteOver({ name: "questions" }, parts.slice(1));
    if (note !== null) return note;
  }
  if (first === "kropp") {
    const withoutPlace = noteOver({ name: "body", region: null }, parts.slice(1));
    if (withoutPlace !== null) return withoutPlace;
    // A place the app does not know still opens the note, over the body with nothing chosen.
    const withPlace = noteOver({ name: "body", region: second !== undefined && isRegion(second) ? second : null }, parts.slice(2));
    if (withPlace !== null) return withPlace;
  }
  switch (first) {
    case "demo":
      return { name: "demo" };
    case "klistra-in":
      return { name: "paste" };
    case "hamta":
      return { name: "import" };
    case "oversikt":
      return { name: "overview" };
    case "anteckning":
      // The address from before notes opened as sheets: over Översikt.
      return second !== undefined && NOTE_ID.test(second) ? { name: "note", id: second, behind: { name: "overview" } } : { name: "overview" };
    case "nyckel":
      return second !== undefined && NOTE_ID.test(second) ? { name: "key", noteId: second } : { name: "overview" };
    case "kropp":
      // Only a place the app knows may come from an address; anything else
      // still opens the screen, with nothing chosen.
      return { name: "body", region: second !== undefined && isRegion(second) ? second : null };
    case "fragor":
      return { name: "questions" };
    case "om":
      return { name: "about" };
    case "granska":
      return review ? { name: "review" } : { name: "home" };
    default:
      return { name: "home" };
  }
}

const behindHref = (behind: Behind): string => {
  switch (behind.name) {
    case "overview":
      return "#/oversikt";
    case "questions":
      return "#/fragor";
    case "body":
      return behind.region === null ? "#/kropp" : `#/kropp/${behind.region}`;
  }
};

// The same page: the same screen, and on the body the same place.
const samePage = (route: Route, behind: Behind): boolean =>
  route.name === behind.name && (route.name !== "body" || behind.name !== "body" || route.region === behind.region);

/** A sheet opening or closing over the page it lies on leaves that page where it was. */
export const keepsScroll = (previous: Route, next: Route): boolean =>
  (next.name === "note" && samePage(previous, next.behind)) || (previous.name === "note" && samePage(next, previous.behind));

/** The note was opened from the very page it lies over, so closing it can go Back. */
export const opensSheetOver = (previous: Route, next: Route): boolean => next.name === "note" && samePage(previous, next.behind);

/** The page a route shows: a note's page behind it, or the route itself. */
export const pageOf = (route: Route): PageRoute => {
  if (route.name !== "note") return route;
  const { behind } = route;
  switch (behind.name) {
    case "overview":
      return { name: "overview" };
    case "questions":
      return { name: "questions" };
    case "body":
      return { name: "body", region: behind.region };
  }
};

/** What decides that the screen changed: a sheet belongs to the page behind it. */
export const screenKey = (route: Route): string => {
  const shown: Route = route.name === "note" ? route.behind : route;
  return shown.name === "body" ? `body-${shown.region ?? ""}` : shown.name;
};

// Kept with the history entry of a note opened from its page, so closing it can
// step Back to that page instead of adding an entry that Back would reopen.
type SheetMark = { paraeusSheet?: boolean };

/** Closes a note: Back to the page it was opened from, or to that page's address. */
export function closeSheet(behind: Behind): void {
  const state = window.history.state as SheetMark | null;
  if (state?.paraeusSheet === true) {
    window.history.back();
    return;
  }
  window.location.replace(behindHref(behind));
}

// Where the key screen returns to: the note over the page it lay on, and that
// page's scroll, read once. In memory only, like everything else about a tab.
const returns = new Map<string, string>();
const scrolls = new Map<string, number>();

export const noteReturn = {
  set(noteId: string, href: string, scrollY: number): void {
    returns.set(noteId, href);
    scrolls.set(href, scrollY);
  },
  href(noteId: string): string {
    return returns.get(noteId) ?? `#/anteckning/${noteId}`;
  },
  takeScroll(href: string): number | null {
    const y = scrolls.get(href);
    scrolls.delete(href);
    return y ?? null;
  },
};

export const hrefFor = {
  home: "#/",
  demo: "#/demo",
  paste: "#/klistra-in",
  import: "#/hamta",
  overview: "#/oversikt",
  body: "#/kropp",
  bodyAt: (region: string) => `#/kropp/${region}`,
  note: (id: string) => `#/anteckning/${id}`,
  noteOn: (behind: Behind, id: string): string => `${behindHref(behind)}/anteckning/${id}`,
  behind: (behind: Behind): string => behindHref(behind),
  key: (noteId: string) => `#/nyckel/${noteId}`,
  questions: "#/fragor",
  about: "#/om",
  aboutBerget: "#/om/berget",
  review: "#/granska",
};

/**
 * The route, and the page it shows. A sheet opening or closing over its page
 * keeps that page's route object as it was, so the page does not take it for
 * an arrival: the body screen opens and scrolls to a place on a new route.
 */
export type Shown = { route: Route; page: PageRoute };

export function useRoute(): Shown {
  const [shown, setShown] = useState<Shown>(() => {
    const route = parseRoute(window.location.hash);
    return { route, page: pageOf(route) };
  });
  useEffect(() => {
    const onChange = (event: HashChangeEvent): void => {
      const next = parseRoute(window.location.hash);
      // The address as it stood, not the last route: the body screen rewrites
      // it without a hashchange when a place is chosen.
      const before = parseRoute(new URL(event.oldURL).hash);
      const overPage = keepsScroll(before, next);
      if (opensSheetOver(before, next)) {
        window.history.replaceState({ ...(window.history.state as object | null), paraeusSheet: true } satisfies SheetMark, "");
      }
      setShown((current) => {
        const page = pageOf(next);
        return { route: next, page: overPage && current.page.name === page.name ? current.page : page };
      });
      const restored = noteReturn.takeScroll(window.location.hash);
      if (restored !== null) {
        // The page behind renders first, then the sheet over it.
        window.requestAnimationFrame(() => window.scrollTo({ top: restored }));
      } else if (!overPage) {
        window.scrollTo({ top: 0 });
      }
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return shown;
}

export function go(href: string): void {
  window.location.hash = href.replace(/^#/, "");
}

// Kept with the entry in the history, so that Back and Forward open it the same way.
type Arrival = { top?: boolean };

/** Opens an address at the top of its screen: the place it names is chosen, but not scrolled to. */
export function goToTop(href: string): void {
  go(href);
  window.history.replaceState({ top: true } satisfies Arrival, "");
}

/** As goToTop, but in place of the current entry, so the address left behind is never in history. */
export function goToTopInstead(href: string): void {
  window.location.replace(href);
  window.history.replaceState({ top: true } satisfies Arrival, "");
}

export const opensAtTop = (): boolean => (window.history.state as Arrival | null)?.top === true;
