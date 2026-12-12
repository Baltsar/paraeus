import { defineConfig, devices } from "@playwright/test";

// The end-to-end flows run against the production build, so the CSP, the
// service worker and the hashed assets are the ones a person would get.
const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
const mobile = { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } };
const LOCAL_MODEL_FLOWS = /local-model\.spec\.ts$/;
const ONLINE_FLOWS = /online\.spec\.ts$/;
// The two review builds have a server of their own, so the plain build must not
// pick their flows up.
const NOT_PLAIN_FLOWS = /(?:local-model|online)\.spec\.ts$/;
const LOCAL_MODEL_URL = "http://localhost:4174";
const ONLINE_URL = "http://localhost:4175";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    locale: "sv-SE",
    timezoneId: "Europe/Stockholm",
    reducedMotion: "reduce",
  },
  projects: [
    { name: "desktop", testIgnore: NOT_PLAIN_FLOWS, use: desktop },
    { name: "mobile", testIgnore: NOT_PLAIN_FLOWS, use: mobile },
    // The build made for a model on this computer, with its own CSP, in its own
    // folder and on its own port, so it never mixes with the normal build.
    { name: "local-desktop", testMatch: LOCAL_MODEL_FLOWS, use: { ...desktop, baseURL: LOCAL_MODEL_URL } },
    { name: "local-mobile", testMatch: LOCAL_MODEL_FLOWS, use: { ...mobile, baseURL: LOCAL_MODEL_URL } },
    // The invite-only build, with its functions faked by the stub in
    // tools/online, in its own folder and on its own port.
    { name: "online-desktop", testMatch: ONLINE_FLOWS, use: { ...desktop, baseURL: ONLINE_URL } },
    { name: "online-mobile", testMatch: ONLINE_FLOWS, use: { ...mobile, baseURL: ONLINE_URL } },
  ],
  webServer: [
    {
      command: "pnpm exec vite build && pnpm exec vite preview --port 4173 --strictPort",
      url: "http://localhost:4173",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    // Vite refuses a second preview of the same project while the first runs;
    // this one serves another folder on another port, so the lock is passed.
    {
      command: "pnpm exec vite build --outDir dist-local && pnpm exec vite preview --outDir dist-local --port 4174 --strictPort --bypass-lock",
      url: LOCAL_MODEL_URL,
      env: { PARAEUS_BUILD: "local" },
      reuseExistingServer: true,
      timeout: 120_000,
    },
    // The invite-only build is served by tools/online, which fakes the three
    // functions it would have on Vercel and never reaches a model.
    {
      command:
        "pnpm exec vite build --outDir dist-online && node ../../tools/online/stub-server.mjs --dir dist-online --port 4175",
      url: ONLINE_URL,
      // Tests run before every provider has passed the quality gate.
      env: { PARAEUS_BUILD: "online", PARAEUS_ALLOW_UNMEASURED: "1" },
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
