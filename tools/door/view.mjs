#!/usr/bin/env node
// Takes a still of the app's own body view for the end of the door, and measures where it
// lies over still 12 so the two bodies cover each other. It opens the made-up record on the
// left hip, screenshots the body frame twice (as it is, then the body alone), and matches the
// body's width from hand to hand, its middle and the top of its head to still 12's.
//
// Usage: node tools/door/view.mjs --base <origin of an online build>
// Writes tools/door/source/atlas.png and atlas-check.png,
// apps/web/public/door/atlas.webp and tools/door/view.json. Needs ImageMagick and cwebp.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const require = createRequire(join(root, "apps/web/package.json"));
const { chromium } = require("@playwright/test");

const FIG = { width: 900, height: 1600 };
const STILL_12 = join(root, "tools/door/stills/12.png");
const SOURCE_DIR = join(root, "tools/door/source");
const ATLAS_PNG = join(SOURCE_DIR, "atlas.png");
const CHECK_PNG = join(SOURCE_DIR, "atlas-check.png");
const ATLAS_WEBP = join(root, "apps/web/public/door/atlas.webp");
const VIEW_JSON = join(root, "tools/door/view.json");
const VIEWPORT = { width: 1280, height: 900 };
const SCALE = 4;
const FRAME = '.atlas-frame[data-view="3d"]';
// Everything around the frame is cleared, so the corners outside the arch stay transparent. The
// threads go: they lead to notes beside the frame, which the still leaves out.
const CLEAR_PAGE =
  "html,body,#root,#root *:not(.atlas-frame):not(.atlas-frame *){background:transparent!important} .atlas-threads{display:none!important}";
const CLEAR_FRAME = ".atlas-frame{background:none!important}";

const base = (() => {
  const at = process.argv.indexOf("--base");
  const value = at === -1 ? undefined : process.argv[at + 1];
  if (value === undefined) throw new Error("Usage: node tools/door/view.mjs --base <origin>");
  return value;
})();

const magick = (...args) => execFileSync("magick", args, { encoding: "utf8" }).trim();

// The box around what is drawn. %@ is the trim box with its offsets; trimming first would zero them.
const drawnBox = (png) => {
  const box = magick(png, "-alpha", "extract", "-format", "%@", "info:");
  const match = box.match(/^(\d+)x(\d+)\+(\d+)\+(\d+)$/);
  if (match === null) throw new Error(`no drawn box in ${png}: ${box}`);
  const [width, height, x, y] = match.slice(1).map(Number);
  return { x, y, width, height };
};

const sizeOf = (png) => {
  const [width, height] = magick(png, "-format", "%w %h", "info:").split(" ").map(Number);
  return { width, height };
};

const round2 = (value) => Number(value.toFixed(2));
const offset = (value) => (value >= 0 ? `+${Math.round(value)}` : `${Math.round(value)}`);

const work = mkdtempSync(join(tmpdir(), "door-view-"));
try {
  const shotA = join(work, "a.png");
  const shotB = join(work, "b.png");
  const browser = await chromium.launch();
  // The page's CSP refuses inline styles; this capture adds two of its own, so it alone bypasses it.
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: SCALE, bypassCSP: true });
  const page = await context.newPage();
  await page.goto(`${base}/#/demo`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.location.hash = "#/kropp/hip-left";
  });
  const frame = page.locator(FRAME);
  await frame.locator("canvas").waitFor({ state: "visible", timeout: 30_000 });
  await frame.scrollIntoViewIfNeeded();
  // The bone turns green over a short ease; the model draws on demand.
  await page.waitForTimeout(2000);
  await page.addStyleTag({ content: CLEAR_PAGE });
  await page.waitForTimeout(300);
  await frame.screenshot({ path: shotA, omitBackground: true });
  await page.addStyleTag({ content: CLEAR_FRAME });
  await page.waitForTimeout(300);
  await frame.screenshot({ path: shotB, omitBackground: true });
  await browser.close();

  const corner = magick(shotA, "-format", "%[fx:p{2,2}.a]", "info:");
  if (Number(corner) !== 0) throw new Error(`the arch's corner is not transparent (alpha ${corner})`);

  const body = drawnBox(shotB);
  const still = drawnBox(STILL_12);
  const shot = sizeOf(shotA);
  // Same body, same pose: hand to hand sets the scale, the middles and the head tops line up.
  const k = still.width / body.width;
  const leftPx = still.x + still.width / 2 - (body.x + body.width / 2) * k;
  const topPx = still.y - body.y * k;
  const widthPx = shot.width * k;
  const placed = {
    left: round2((leftPx / FIG.width) * 100),
    top: round2((topPx / FIG.height) * 100),
    width: round2((widthPx / FIG.width) * 100),
  };

  magick(shotA, "-strip", "-define", "png:color-type=6", ATLAS_PNG);
  execFileSync("cwebp", ["-quiet", "-q", "88", "-alpha_q", "100", ATLAS_PNG, "-o", ATLAS_WEBP]);
  writeFileSync(VIEW_JSON, `${JSON.stringify(placed, null, 2)}\n`);
  // For the eye: still 12 at half strength over the placed view, on the door's ground.
  magick(
    "-size", `${FIG.width}x${FIG.height}`, "xc:#9a4b33",
    "(", ATLAS_PNG, "-resize", `${Math.round(widthPx)}x`, ")",
    "-geometry", `${offset(leftPx)}${offset(topPx)}`, "-composite",
    "(", STILL_12, "-channel", "A", "-evaluate", "multiply", "0.5", "+channel", ")",
    "-composite", CHECK_PNG,
  );
  console.log(`body ${JSON.stringify(body)} still ${JSON.stringify(still)} k ${k.toFixed(3)}`);
  console.log(`view.json ${JSON.stringify(placed)}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
