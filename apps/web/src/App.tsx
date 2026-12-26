import { useEffect, useRef, useState, type ReactElement } from "react";
import { cloudBuild, reviewBuild } from "./build";
import { ReviewProvider } from "./ai/review";
import { LanguageMenu } from "./LanguageMenu";
import { applyUpdate } from "./pwa/register";
import { go, hrefFor, screenKey, useRoute, type PageRoute, type Route } from "./router";
import { About } from "./screens/About";
import { BodyAtlas } from "./screens/BodyAtlas";
import { ImportGuide } from "./screens/ImportGuide";
import { InviteOnly } from "./screens/InviteOnly";
import { KeyScreen } from "./screens/KeyScreen";
import { DeviceIcon } from "./screens/signals";
import { demoOnly, useInviteGate } from "./online/invite";
import { markDemo } from "./state/demoSession";
import { DemoStart } from "./screens/DemoStart";
import { Gate } from "./screens/Gate";
import { NoteSheet } from "./screens/NoteSheet";
import { Overview } from "./screens/Overview";
import { Paste } from "./screens/Paste";
import { Questions } from "./screens/Questions";
import { Review } from "./screens/Review";
import { Welcome } from "./screens/Welcome";
import { AppProvider, useApp } from "./state/app";
import { canSaveToDirectory } from "./storage/directory";
import { LanguageProvider, LockIcon, useCopy, Wordmark } from "./ui";

// The service worker reports a waiting update from outside React; the shell
// listens for this event so the prompt can show on any screen.
export const UPDATE_EVENT = "paraeus:update-ready";

// Online without an invite the start is the door, and only a full load of "/" shows it.
// The load replaces this entry, so Back never meets the door twice, and an anchor such
// as "#prova" (the door's last picture) is kept, so Back lands where the visitor left it.
function ToDoor(): null {
  useEffect(() => {
    const anchor = window.location.hash.startsWith("#/") ? "" : window.location.hash;
    // The same address with its anchor would only scroll this page, so it loads again.
    // The browser would put that load back at this page's scroll, the top; the door goes
    // to the anchor itself when it starts, and turns restoring on again.
    if (anchor !== "" && window.location.pathname === "/") {
      window.history.scrollRestoration = "manual";
      window.location.reload();
    } else {
      window.location.replace(`/${anchor}`);
    }
  }, []);
  return null;
}

// The page itself. It stands at the same place in the tree whether or not a
// note lies over it, so opening a note never mounts the page again.
function Page({ page, hasIndex }: { page: PageRoute; hasIndex: boolean }): ReactElement | null {
  const { state } = useApp();
  // Online without an invite only the made-up record opens: the pages for one's own
  // record, and the review of what a reviewer marked, say what opens them instead.
  const visitor = demoOnly();
  switch (page.name) {
    case "demo":
      return <DemoStart />;
    case "paste":
      return visitor ? <InviteOnly /> : <Paste />;
    case "import":
      return visitor ? <InviteOnly /> : <ImportGuide />;
    case "about":
      return <About />;
    case "overview":
      return hasIndex ? <Overview /> : <Welcome />;
    case "key":
      if (visitor) return <InviteOnly />;
      return cloudBuild && hasIndex ? <KeyScreen noteId={page.noteId} /> : <Welcome />;
    case "body":
      return hasIndex ? <BodyAtlas route={page} /> : <Welcome />;
    case "questions":
      return hasIndex ? <Questions /> : <Welcome />;
    case "review":
      return visitor ? <InviteOnly /> : <Review />;
    case "home":
      if (visitor) return <ToDoor />;
      // A returning person goes straight to their own record.
      return state.mode === "own" ? <Overview /> : <Welcome />;
  }
}

function Screen({ route, page }: { route: Route; page: PageRoute }): ReactElement {
  const { copy } = useCopy();
  const { state } = useApp();
  if (state.phase === "loading") return <p className="wrap muted">{copy.app.loading}</p>;
  const hasIndex = state.index !== null;
  return (
    <>
      <Page page={page} hasIndex={hasIndex} />
      {route.name === "note" && hasIndex && <NoteSheet key={route.id} id={route.id} behind={route.behind} />}
    </>
  );
}

function SaveBar(): ReactElement | null {
  const { copy } = useCopy();
  const { state, actions } = useApp();
  if (state.index === null) return null;
  const s = copy.save;
  const words =
    state.mode === "demo" ? s.demo : state.persistence === "persisted" ? s.persisted : state.persistence === "best-effort" ? s.bestEffort : s.memory;
  return (
    <div className="savebar no-print" role="region" aria-label={s.region}>
      <div className="wrap">
        <span className="status" data-state={state.mode === "demo" ? "demo" : state.persistence}>
          <LockIcon size={16} />
          <span>{words}</span>
        </span>
        <span className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-small btn-secondary" onClick={actions.downloadZip}>
            {s.zip}
          </button>
          {state.mode === "own" && canSaveToDirectory() && (
            <button type="button" className="btn btn-small btn-secondary" onClick={() => void actions.saveDirectory()}>
              {s.folder}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

function Shell(): ReactElement {
  const { copy } = useCopy();
  const { state, actions } = useApp();
  const { route, page } = useRoute();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    const onUpdate = (): void => setUpdateReady(true);
    window.addEventListener(UPDATE_EVENT, onUpdate);
    return () => window.removeEventListener(UPDATE_EVENT, onUpdate);
  }, []);

  // A new screen moves focus to its content, so keyboard and screen reader
  // users start where sighted users look; the first load leaves focus alone.
  // A note opening over its page is not a new screen.
  const routeKey = screenKey(route);
  useEffect(() => {
    // "#/demo" is passed on to the body at once, and that screen names the tab.
    if (route.name === "demo") return;
    const title = copy.app.titles[route.name];
    document.title = route.name === "home" ? `Paraeus · ${title}` : `${title} · Paraeus`;
  }, [route.name, copy]);
  // Focus moves only when the screen changes, never on a language switch.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // The router has scrolled to the top, and what stands there is part of the
    // screen: the menu, and the band that says that a record is made up.
    main.current?.focus({ preventScroll: true });
  }, [routeKey]);

  // While a note is open, the page it lies over is the one the menu marks.
  const current = (name: PageRoute["name"]): "page" | undefined => (page.name === name ? "page" : undefined);

  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(event) => { event.preventDefault(); main.current?.focus(); }}>
        {copy.app.skip}
      </a>
      {/* The build for a model on this computer shows unreviewed short forms and
          what a model says, so every screen of it, and its paper, says so first. */}
      {reviewBuild && !demoOnly() && (
        <div className="test-band" role="note">
          <div className="wrap">{copy.testBand.text}</div>
        </div>
      )}
      <header className="topbar no-print">
        <div className="wrap">
          <span className="brand">
            <Wordmark />
            {/* The record lives only in this browser, in every build. Hidden while
                the save bar says nothing is kept, so the two never disagree. */}
            {state.mode !== "demo" && state.persistence !== "memory" && (
              <span className="saved-here">
                <DeviceIcon />
                {copy.app.savedHere}
              </span>
            )}
          </span>
          <nav aria-label="Paraeus" data-record={state.index !== null ? "" : undefined}>
            {state.index !== null && (
              <>
                <a href={hrefFor.overview} aria-current={current("overview") ?? (state.mode === "own" ? current("home") : undefined)}>
                  {copy.nav.overview}
                </a>
                <a href={hrefFor.body} aria-current={current("body")}>
                  {copy.nav.body}
                </a>
                <a href={hrefFor.questions} aria-current={current("questions")}>
                  {copy.nav.questions}
                </a>
              </>
            )}
            <a className="nav-about" href={hrefFor.about} aria-current={current("about")}>
              {copy.nav.about}
            </a>
            <LanguageMenu />
          </nav>
        </div>
      </header>
      <div className="no-print">
        {state.mode === "demo" && (
          <div className="demo-band" role="note">
            <div className="wrap">
              <span>{copy.demoBand.text}</span>
              <span className="row" style={{ gap: 8 }}>
                <a className="btn btn-small" href={hrefFor.paste}>
                  {copy.demoBand.own}
                </a>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    // A visitor without an invite leaves for the door itself, in place of
                    // this entry, and never sees the app's start on the way.
                    if (demoOnly()) {
                      markDemo(false);
                      window.location.replace("/");
                      return;
                    }
                    actions.leaveDemo();
                    go(hrefFor.home);
                  }}
                >
                  {copy.demoBand.leave}
                </button>
              </span>
            </div>
          </div>
        )}
        {/* One status area that is always there, so a screen reader hears each
            new message instead of missing the region appearing. */}
        <div role="status" aria-live="polite" className="wrap stack" style={{ gap: 8 }}>
          {updateReady && (
            <div className="notice" data-tone="info" style={{ marginTop: "var(--s-4)" }}>
              <span>{copy.about.update}</span>
              <button type="button" className="btn btn-small btn-secondary" onClick={() => applyUpdate()}>
                {copy.about.updateNow}
              </button>
            </div>
          )}
          {state.notice !== null && (
            <div className="notice" data-tone={state.notice.tone} style={{ marginTop: "var(--s-4)" }}>
              <span>{state.notice.text}</span>
              <button type="button" className="btn btn-quiet" onClick={actions.dismissNotice}>
                {copy.app.close}
              </button>
            </div>
          )}
        </div>
      </div>
      <main id="main" ref={main} tabIndex={-1}>
        <Screen route={route} page={page} />
      </main>
      <SaveBar />
      <footer className="footer no-print">
        <div className="wrap">
          <span>{copy.app.footer}</span>
          <a href={hrefFor.about}>{copy.nav.about}</a>
        </div>
      </footer>
    </div>
  );
}

// In the online build nothing of the app shows, and nothing of a record loads,
// until the invite is checked. A visitor without one gets the made-up record only.
function Guarded(): ReactElement {
  const gate = useInviteGate();
  // A refused invite is already forgotten, so a fresh load of "/" gives the door.
  useEffect(() => {
    if (cloudBuild && gate === "closed") window.location.replace("/");
  }, [gate]);
  if (cloudBuild && (gate === "checking" || gate === "closed")) return <Gate />;
  return (
    <AppProvider>
      <ReviewProvider>
        <Shell />
      </ReviewProvider>
    </AppProvider>
  );
}

export function App(): ReactElement {
  return (
    <LanguageProvider>
      <Guarded />
    </LanguageProvider>
  );
}
