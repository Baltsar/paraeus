// Decides, before the first paint, whether this load shows the door or boots the app.
// It runs as a classic script in <head>, so an invited reviewer never sees the door
// flash, and a visitor without an invite never downloads the app.
// The parameter and storage key must match src/online/invite.ts; boot.test.ts holds them equal.
(function () {
  "use strict";
  var INVITE_PARAM = "inbjudan";
  var INVITE_KEY = "paraeus.invite";

  var stored = null;
  try {
    stored = window.localStorage.getItem(INVITE_KEY);
  } catch {
    // Blocked storage (private mode, a strict setting) counts as no invite.
    stored = null;
  }

  var location = window.location;
  var invited = new URLSearchParams(location.search).has(INVITE_PARAM) || (stored !== null && stored !== "");
  var hash = location.hash;
  var boot = invited || hash === "#/demo" ? "app" : "door";

  // Without an invite an app address shows the door, so it should not stay in the address bar or in history.
  // Anchors on the door itself, such as #s6, are not app routes and stay.
  if (boot === "door" && hash.indexOf("#/") === 0) {
    window.history.replaceState(null, "", location.pathname + location.search);
  }

  document.documentElement.setAttribute("data-boot", boot);
})();
