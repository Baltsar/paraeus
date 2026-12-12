type AddLoadListener = (listener: () => void) => void;

// The load event has usually not fired yet when the app module runs, but a
// late import must still register.
function listenForLoad(listener: () => void): void {
  if (document.readyState === "complete") {
    listener();
    return;
  }
  globalThis.addEventListener("load", listener, { once: true });
}

function notifyWhenInstalled(
  sw: ServiceWorkerContainer,
  registration: ServiceWorkerRegistration,
  onUpdateReady: () => void,
): void {
  const installing = registration.installing;
  if (!installing) {
    return;
  }
  let notified = false;
  installing.addEventListener("statechange", () => {
    // A controller existing means the page was already running an older
    // worker, so this install is an update rather than a first visit.
    if (!notified && installing.state === "installed" && sw.controller) {
      notified = true;
      onUpdateReady();
    }
  });
}

/**
 * Registers the service worker after the page has loaded. It only asks the
 * person to reload when an update is actually waiting; a first install never
 * prompts.
 */
export function registerServiceWorker(
  onUpdateReady: () => void,
  sw: ServiceWorkerContainer | undefined = globalThis.navigator?.serviceWorker,
  addLoadListener: AddLoadListener = listenForLoad,
): void {
  if (!sw) {
    return;
  }
  const container = sw;

  addLoadListener(() => {
    void container
      .register("/sw.js")
      .then((registration) => {
        if (registration.waiting && container.controller) {
          onUpdateReady();
        }

        registration.addEventListener("updatefound", () => {
          notifyWhenInstalled(container, registration, onUpdateReady);
        });
      })
      .catch(() => {
        // A failed registration (unsupported or insecure context) must leave
        // the app usable online instead of breaking it.
      });
  });
}

/**
 * Tells the waiting worker to take over, then reloads exactly once when the
 * new worker controls the page.
 */
export function applyUpdate(
  sw: ServiceWorkerContainer | undefined = globalThis.navigator?.serviceWorker,
  reload: () => void = () => globalThis.location.reload(),
): void {
  if (!sw) {
    return;
  }
  const container = sw;

  let reloaded = false;
  container.addEventListener("controllerchange", () => {
    // controllerchange can fire more than once in some browsers.
    if (reloaded) {
      return;
    }
    reloaded = true;
    reload();
  });

  // The waiting worker belongs to the registration, not the container.
  void container.ready
    .then((registration) => {
      const waiting = registration.waiting;
      if (waiting) {
        waiting.postMessage({ type: "apply-update" });
      }
    })
    .catch(() => {
      // Without a registration there is nothing to update.
    });
}
