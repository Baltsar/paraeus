// Three kinds of build, chosen when the app is built and never at run time:
//   normal  the build everyone gets: nothing leaves the device
//   local   a demo on one Mac, may reach llama-server on the loopback address
//   online  the invite-only review build, may reach Paraeus's own server only
export type BuildKind = "normal" | "local" | "online";

export const buildKindFrom = (value: string | undefined): BuildKind =>
  value === "local" || value === "online" ? value : "normal";

// Set by vite.config.ts from PARAEUS_BUILD in every build, never from a .env file.
// Plain Node, as when an eval imports this module, has no import.meta.env. The
// expression stays literal so that Vite still replaces it in a build.
export const buildKind: BuildKind = buildKindFrom(import.meta.env?.VITE_PARAEUS_BUILD);

// Both review builds carry the short-form pack, the Rätt/Fel/Ändra marks, the test
// band and the review route.
export const reviewBuild: boolean = buildKind !== "normal";

export const cloudBuild: boolean = buildKind === "online";
