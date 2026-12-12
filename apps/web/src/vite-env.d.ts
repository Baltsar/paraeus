/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Written by vite.config.ts in every build from PARAEUS_BUILD: "local", "online"
  // or "" for the normal build. The local build's CSP alone lets http://127.0.0.1:8099 through.
  readonly VITE_PARAEUS_BUILD?: string;
  // Written by vite.config.ts: the folder, beside the app, that holds the OCR engine and its Swedish model.
  readonly VITE_PARAEUS_OCR?: string;
}
