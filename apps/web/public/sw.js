// Plain JavaScript on purpose: Vite copies this file unchanged, and the build
// replaces the version placeholder in dist/sw.js with "<version>-<commit>" so
// every release gets a fresh cache and never reuses another release's shell.
const VERSION = "__PARAEUS_VERSION__";
const CACHE_NAME = `paraeus-shell-${VERSION}`;
const CACHE_PREFIX = "paraeus-shell-";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  // boot.js decides between the door and the app before the first paint. Without it,
  // an invited reviewer offline would get the door over an empty app.
  "./boot.js",
  "./version.json",
  "./manifest.webmanifest",
  "./fonts/newsreader.woff2",
  "./fonts/newsreader-italic.woff2",
  "./fonts/atkinson-hyperlegible-next.woff2",
  "./fonts/geist.woff2",
  "./fonts/geist-mono.woff2",
  "./brand/paraeus-mark.svg",
  "./THIRD-PARTY-LICENSES.txt",
  // The body is 1.3 MB; cached once so the 3D view also works offline.
  "./models/body.glb",
];
// The build writes the hashed JS and CSS files of this release here, so the
// cached shell never points at files that only a newer release on the server has.
const BUILD_ASSETS = /* __PARAEUS_ASSETS__ */ [];

self.addEventListener("install", (event) => {
  // No skipWaiting here: a waiting worker only activates when the person
  // chooses to reload.
  event.waitUntil(
    // "reload" skips the HTTP cache, so a new worker never stores the previous
    // release's index.html next to this release's assets.
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll([...SHELL_ASSETS, ...BUILD_ASSETS].map((url) => new Request(url, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      ),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Off-origin and non-GET requests are left to the browser and never cached.
  // The normal build makes none. The build made for a model on this computer
  // asks llama-server on 127.0.0.1 only when the person presses the switch, and
  // that answer, made from a note, stays out of every cache.
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  // Our own functions answer per request and per invite. The worker never
  // touches them, so no answer is served from or written to a cache.
  if (url.pathname.startsWith("/api/")) {
    return;
  }
  // The one-pager and the English door are pages of their own for people online. A
  // navigation to one must never get the app shell, and they are not kept for offline.
  if (
    url.pathname === "/forsta-din-journal" ||
    url.pathname === "/forsta-din-journal.html" ||
    url.pathname === "/english" ||
    url.pathname === "/english.html"
  ) {
    return;
  }
  // Holding pages proxied from the old project never get the app shell and are never cached.
  if (
    url.pathname === "/vantelista" ||
    url.pathname === "/tack" ||
    url.pathname === "/integritet" ||
    url.pathname === "/styles.css" ||
    url.pathname === "/form.js" ||
    url.pathname === "/body.webp" ||
    /^\/(?:en|es|ar)(?:\/|$)/.test(url.pathname) ||
    url.pathname.startsWith("/og/") ||
    url.pathname.startsWith("/_og/")
  ) {
    return;
  }

  // Only app pages get the app shell; a navigation to a file such as the
  // licence texts gets that file.
  const isAppPage = !/\.[a-z0-9]+$/i.test(url.pathname) || url.pathname.endsWith("/index.html");
  if (request.mode === "navigate" && isAppPage) {
    // Cache first: the code a person runs only changes when they accept the
    // "Ny version finns" prompt. The network is used before anything is cached.
    event.respondWith(
      caches.match("./index.html").then((cached) => cached || fetch(request)),
    );
    return;
  }

  event.respondWith(
    // The cache holds one release's static files from the app's own origin, the
    // same for whoever asks. A server's "Vary: Origin" would otherwise hide them
    // from module scripts and fonts, which ask with an Origin.
    caches.match(request, { ignoreVary: true }).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request).then((response) => {
        if (response.status === 200) {
          const copy = response.clone();
          // A failed put (for example quota) must not stop the response.
          event.waitUntil(
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined),
          );
        }
        return response;
      });
    }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "apply-update") {
    self.skipWaiting();
  }
});
