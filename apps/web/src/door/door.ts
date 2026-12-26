import { stopLanding } from "./landing";

// The door's own script. Importing landing.js starts the scene: the camera, the words and
// the live body. This file hands the page to the app on "#/demo" and keeps a reader's place.
const DEMO_HASH = "#/demo";

export function startDoor(startApp: () => Promise<void>): void {
  if (document.getElementById("door") === null) return;

  // The door's buttons are links to "#/demo" on this same page, so no load starts the app.
  const onHash = (): void => {
    if (window.location.hash !== DEMO_HASH) return;
    window.removeEventListener("hashchange", onHash);
    // The door stays on screen until the app has mounted, so a slow phone never shows a
    // blank page between the tap and the made-up record.
    void startApp().then(() => {
      stopLanding();
      document.documentElement.dataset.boot = "app";
      window.scrollTo({ top: 0 });
    });
  };

  // The app loads the door again at an anchor such as "#prova" by a reload, with the
  // browser's scroll restoring off; a reload does not go to the anchor by itself.
  const anchor = window.location.hash.startsWith("#/") ? null : document.getElementById(window.location.hash.slice(1));
  if (anchor !== null && window.scrollY === 0) anchor.scrollIntoView({ behavior: "instant", block: "start" });
  // A reload of the door itself keeps the reader's place.
  window.history.scrollRestoration = "auto";
  window.addEventListener("hashchange", onHash);
  // A tap on the button before this script arrived changed the hash with nobody listening.
  onHash();
}
