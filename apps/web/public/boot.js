// Decides, before the first paint, whether this load shows the door or boots the app.
// It runs as a classic script in <head>, so an invited reviewer never sees the door
// flash, and a visitor without an invite never downloads the app.
// The parameter and storage keys must match src/online/invite.ts and src/state/demoSession.ts;
// boot.test.ts holds them equal.
(function () {
  "use strict";
  var INVITE_PARAM = "inbjudan";
  var INVITE_KEY = "paraeus.invite";
  var DEMO_KEY = "paraeus.demo";

  var stored = null;
  try {
    stored = window.localStorage.getItem(INVITE_KEY);
  } catch {
    // Blocked storage (private mode, a strict setting) counts as no invite.
    stored = null;
  }

  // The tab remembers an open demo, so a reload inside it opens the made-up record
  // again in place of the door. A new tab has no such memory and gets the door.
  var inDemo = false;
  try {
    inDemo = window.sessionStorage.getItem(DEMO_KEY) === "1";
  } catch {
    inDemo = false;
  }

  var location = window.location;
  var invited = new URLSearchParams(location.search).has(INVITE_PARAM) || (stored !== null && stored !== "");
  var hash = location.hash;
  var onAppRoute = hash.indexOf("#/") === 0 && hash !== "#/";
  var boot = invited || hash === "#/demo" || (inDemo && onAppRoute) ? "app" : "door";

  // Without an invite an app address shows the door, so it should not stay in the address bar or in history.
  // Anchors on the door itself, such as #s6, are not app routes and stay.
  if (boot === "door" && hash.indexOf("#/") === 0) {
    window.history.replaceState(null, "", location.pathname + location.search);
  }

  document.documentElement.setAttribute("data-boot", boot);
})();
