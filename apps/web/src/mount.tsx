import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, UPDATE_EVENT } from "./App";
import { demoOnly } from "./online/invite";
import { registerServiceWorker } from "./pwa/register";
import "./styles/fonts.css";
import "./styles/app.css";

// The app itself: loaded only when this page boots the app, so a visitor at the
// online build's door never downloads React, the app or its styles.
export const mount = (): void => {
  const root = document.getElementById("root");
  if (root === null) {
    throw new Error("Missing #root element.");
  }

  // Once the app runs, this document never shows the door again: every way back to
  // it loads "/" anew. A hidden copy would keep a second "Prova med en påhittad
  // journal" and the story's ids in the app's page.
  document.getElementById("door")?.remove();
  // A browser may show this page again from its back-forward cache, without a load and
  // so without the door. A visitor gets a fresh load instead, which boot.js decides.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && demoOnly()) window.location.reload();
  });

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  // Offline after the first visit, and the code you ran yesterday is the code
  // you run today until you choose to update. Only in a real build: a service
  // worker in dev would cache the dev server.
  if (import.meta.env.PROD) {
    registerServiceWorker(() => window.dispatchEvent(new Event(UPDATE_EVENT)));
  }
};
