import type { BuildKind } from "../build";

// index.html carries the door only for the online build. What only that build keeps
// sits between <!-- door --> and <!-- /door -->; what only the other builds keep sits
// between <!-- no-door --> and <!-- /no-door -->. The markers never reach a page.
const BLOCK = /<!-- (no-door|door) -->([\s\S]*?)<!-- \/\1 -->/g;
const MARKER = /<!-- \/?(?:no-)?door -->/;

export const stripBlocks = (html: string, kind: BuildKind): string => {
  const keep = kind === "online" ? "door" : "no-door";
  const stripped = html.replace(BLOCK, (_block: string, name: string, body: string) => (name === keep ? body : ""));
  // A lone marker means a block was cut in half, and half a door would ship.
  if (MARKER.test(stripped)) {
    throw new Error("index.html has a door marker without its pair.");
  }
  return stripped;
};
