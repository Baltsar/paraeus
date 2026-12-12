// Renders tools/door/og.html to apps/web/public/door/og.png at 1200 x 630.
// Run from anywhere with Node 22: node tools/door/og.mjs
// Playwright's Chromium reads the woff2 fonts, which ImageMagick cannot.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("@playwright/test");

const page = new URL("./og.html", import.meta.url);
const out = fileURLToPath(new URL("../../apps/web/public/door/og.png", import.meta.url));

const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await tab.goto(page.href);
  await tab.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));
  });
  await tab.locator(".card").screenshot({ path: out });
  console.log(`wrote ${out}`);
} finally {
  await browser.close();
}
