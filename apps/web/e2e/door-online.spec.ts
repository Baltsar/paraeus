import { expect, test, type Locator, type Page } from "@playwright/test";

// The door: the story a visitor without an invite gets at "/" in the online build.
// These flows run only in the online projects, against the stub in tools/online.

const STUB_INVITE = "stub-invite-0123456789abcdef0123456789abcdef";
const DEMO_BUTTON = "Prova med en påhittad journal";

test.beforeEach(async ({ request }) => {
  const reset = await request.post("/__stub/reset");
  expect(reset.status()).toBe(204);
});

const doorHeading = (page: Page): Locator => page.getByRole("heading", { level: 1, name: "Din journal från 1177." });
const appChildren = (page: Page): Locator => page.locator("#root > *");
// The story's own button has the same words, so the app's is looked for inside #root.
const appDemoButton = (page: Page): Locator => page.locator("#root").getByText(DEMO_BUTTON).first();

async function openWithInvite(page: Page): Promise<void> {
  await page.goto(`/?inbjudan=${STUB_INVITE}`);
  await expect(appDemoButton(page)).toBeVisible();
}

test("door: without an invite the story shows, and no app script loads", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(new URL(request.url()).pathname);
  });
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  await expect(appChildren(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  // Named by what they are: boot.js, the entry and the door's motion, nothing of the app.
  expect(scripts).toHaveLength(3);
  expect(scripts).toContain("/boot.js");
  expect(scripts.filter((path) => /^\/assets\/index-[\w-]+\.js$/.test(path))).toHaveLength(1);
  expect(scripts.filter((path) => /^\/assets\/door-[\w-]+\.js$/.test(path))).toHaveLength(1);
});

test("door: without boot.js the door stays, and the page never reloads", async ({ page }) => {
  await page.route("**/boot.js", (route) => route.abort());
  let navigations = 0;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigations += 1;
  });
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  await expect(appChildren(page)).toHaveCount(0);
  await page.waitForTimeout(3000);
  expect(navigations).toBe(1);
});

test("door: the story is in the HTML itself, for a reader without JavaScript", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain("Paraeus förklarar orden. Inte din hälsa. Det gör vården.");
  expect(html).toContain("Klar för");
  expect(html).toContain("Varför ska<br />de ha den?");
  // The mono labels are written in sentence case and set in capitals by CSS.
  expect(html).toContain("Varför heter det Paraeus?");
  expect(html).toContain('<meta http-equiv="Content-Security-Policy"');
});

for (const route of ["#/klistra-in", "#/hamta"]) {
  test(`door: ${route} without an invite gives the door and leaves the address`, async ({ page }) => {
    await page.goto(`/${route}`);
    await expect(doorHeading(page)).toBeVisible();
    expect(page.url()).not.toContain("#/");
  });
}

test("door: the invite link boots the app before the first paint, and the door never shows", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = { boot: "", doorShown: false };
    Object.assign(window, { doorSeen: seen });
    document.addEventListener("DOMContentLoaded", () => {
      seen.boot = document.documentElement.dataset.boot ?? "";
    });
    const look = (): void => {
      const door = document.getElementById("door");
      if (door !== null && getComputedStyle(door).display !== "none") seen.doorShown = true;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await openWithInvite(page);
  const seen = await page.evaluate(() => (window as unknown as { doorSeen: { boot: string; doorShown: boolean } }).doorSeen);
  expect(seen).toEqual({ boot: "app", doorShown: false });
});

test("door: a stored invite opens the app without asking the server", async ({ page }) => {
  await openWithInvite(page);
  const asked: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/invite") asked.push(request.url());
  });
  await page.reload();
  await expect(appDemoButton(page)).toBeVisible();
  await expect(page.locator("#door")).toBeHidden();
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual([]);
});

test("door: an invited reviewer offline still gets the app", async ({ page, context }) => {
  await openWithInvite(page);
  // Offline straight after the first visit, so only what the worker installed is
  // there: a load the worker controls would also cache boot.js on the way past.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(appDemoButton(page)).toBeVisible();
  await expect(page.locator("#door")).toBeHidden();
  await context.setOffline(false);
});

const DEMO_BAND = "Det här är en påhittad journal. Din egen ser likadan ut.";
const INVITE_ONLY = "Din egen journal kräver en inbjudan än så länge.";
const DEMO_NOTE = "Röntgensvar, 12 februari 2025";

// Opens the made-up X-ray note from the left hip and the explanation of "coxartros".
async function openCoxartros(page: Page): Promise<Locator> {
  await page.locator('.atlas-slot[data-region="hip-left"]').getByRole("link", { name: DEMO_NOTE, exact: true }).click();
  const sheet = page.locator("dialog.note-sheet");
  await expect(sheet).toBeVisible();
  await sheet.locator(".record").getByRole("button", { name: "coxartros", exact: true }).click();
  const explanation = page.locator(".explain");
  await expect(explanation).toBeVisible();
  return explanation;
}

test("door: #/demo without an invite opens the made-up record, with nothing that sends or rates", async ({ page }) => {
  const paths: string[] = [];
  page.on("request", (request) => paths.push(new URL(request.url()).pathname));
  await page.goto("/#/demo");
  await expect(page).toHaveURL(/#\/kropp\/hip-left$/);
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await expect(page.locator(".test-band")).toHaveCount(0);
  const explanation = await openCoxartros(page);
  await expect(explanation.getByRole("button", { name: "Rätt", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Förklara med AI" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(paths.filter((path) => path.startsWith("/api/"))).toEqual([]);
});

test("door: in the demo without an invite, the own record asks for the invite link", async ({ page }) => {
  await page.goto("/#/demo");
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await page.getByRole("link", { name: "Prova med din egen" }).click();
  await expect(page.getByText(INVITE_ONLY)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Klistra in en anteckning" })).toHaveCount(0);
});

test("door: leaving the demo without an invite goes back to the door", async ({ page }) => {
  await page.goto("/#/demo");
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await page.getByRole("button", { name: "Lämna demon" }).click();
  await expect(doorHeading(page)).toBeVisible();
  const url = new URL(page.url());
  expect(url.pathname).toBe("/");
  expect(url.hash).toBe("");
});

test("door: #/demo with an invite keeps the reviewer's marks and the test band", async ({ page }) => {
  await openWithInvite(page);
  await page.goto("/#/demo");
  await expect(page).toHaveURL(/#\/kropp\/hip-left$/);
  await expect(page.locator(".test-band")).toBeVisible();
  const explanation = await openCoxartros(page);
  await expect(explanation.getByRole("button", { name: "Rätt", exact: true })).toBeVisible();
});

// The door's own motion. The config runs with reduced motion; the motion test turns it off.

// Where a screen starts on the page, and how tall it is, in CSS pixels.
const screenBox = (page: Page, id: string): Promise<{ top: number; height: number; vh: number }> =>
  page.evaluate((selector) => {
    const rect = document.getElementById(selector)?.getBoundingClientRect();
    if (rect === undefined) throw new Error(`no #${selector}`);
    return { top: rect.top + window.scrollY, height: rect.height, vh: window.innerHeight };
  }, id);

// Scrolls, then waits two frames so the door's one measure per frame has run.
const scrollToY = (page: Page, y: number): Promise<void> =>
  page.evaluate(async (top) => {
    window.scrollTo({ top, behavior: "instant" });
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  }, y);

const stillShown = (page: Page): Promise<number> =>
  page.evaluate(() => Array.from(document.querySelectorAll("#door img.still")).findIndex((still) => still.classList.contains("on")));

test("door: with reduced motion the figure shows only its back and its front", async ({ page }) => {
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  const turn = await screenBox(page, "s4");
  const seen = new Set<number>();
  for (let y = turn.top - turn.vh; y <= turn.top + turn.height; y += 30) {
    await scrollToY(page, y);
    seen.add(await stillShown(page));
  }
  expect([...seen].sort((a, b) => a - b)).toEqual([0, 12]);
  await expect(page.locator("#door img.atlas")).toHaveCSS("transition-duration", "0s");
});

// The view screen's travel: the part of its height past one window that changes the figure.
const viewAt = async (page: Page, share: number): Promise<void> => {
  const view = await screenBox(page, "vyn");
  await scrollToY(page, view.top + (view.height - view.vh) * 0.8 * share);
};

const atlasLoaded = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const atlas = document.querySelector<HTMLImageElement>("#door img.atlas");
    return atlas !== null && atlas.complete && atlas.naturalWidth > 0;
  });

test("door: a view that has not loaded keeps the figure", async ({ page }) => {
  await page.route("**/door/atlas.webp", (route) => route.abort());
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  await page.waitForLoadState("load");
  await viewAt(page, 0.7);
  await expect(page.locator("#door .fig")).toHaveAttribute("data-change", "bone");
  await expect(page.locator("#door .fig .imgs")).toHaveCSS("opacity", "1");
});

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("door: the figure turns through s4, and the second note waits for the end of the turn", async ({ page }) => {
    await page.goto("/");
    await expect(doorHeading(page)).toBeVisible();
    const turn = await screenBox(page, "s4");
    const travel = (turn.height - turn.vh) * 0.8;
    const noteB = page.locator("#door .note.east");

    await scrollToY(page, turn.top + travel / 2);
    await expect.poll(() => stillShown(page)).toBeGreaterThanOrEqual(3);
    expect(await stillShown(page)).toBeLessThanOrEqual(9);
    await expect(noteB).toHaveCSS("opacity", "0");

    await scrollToY(page, turn.top + travel + 10);
    await expect.poll(() => stillShown(page)).toBe(12);
    await expect(noteB).toHaveCSS("opacity", "1");
    await expect(noteB.getByText("Förslitning i höftleden.")).toBeVisible();

    const last = await screenBox(page, "s6");
    await scrollToY(page, last.top);
    await expect(page.locator("#door .page")).toHaveClass(/\bink\b/);
  });

  test("door: past the promises a bone appears, then the app's view, and it stays to the end", async ({ page }) => {
    await page.goto("/");
    await expect(doorHeading(page)).toBeVisible();
    await expect.poll(() => atlasLoaded(page)).toBe(true);
    const fig = page.locator("#door .fig");

    await viewAt(page, 0.4);
    await expect(fig).toHaveAttribute("data-change", "bone");
    await expect(fig.locator("img.bone")).toHaveCSS("opacity", "1");

    await viewAt(page, 0.7);
    await expect(fig).toHaveAttribute("data-change", "view");
    await expect(fig.locator(".imgs")).toHaveCSS("opacity", "0");
    await expect(fig.locator("img.atlas")).toHaveCSS("opacity", "1");

    const last = await screenBox(page, "s6");
    await scrollToY(page, last.top);
    await expect(fig).toHaveAttribute("data-change", "view");
    await expect(page.locator("#door .page")).toHaveClass(/\bink\b/);
  });
});

const openDemoFromStory = async (page: Page): Promise<void> => {
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  const last = await screenBox(page, "s6");
  await scrollToY(page, last.top);
  await page.locator("#door").getByRole("link", { name: DEMO_BUTTON }).click();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
};

test("door: the story's button opens the made-up record on the left hip", async ({ page }) => {
  await openDemoFromStory(page);
  await expect(page).toHaveURL(/#\/kropp\/hip-left$/);
});

test("door: Back from the made-up record gives the door again", async ({ page }) => {
  await openDemoFromStory(page);
  await page.goBack();
  await expect(doorHeading(page)).toBeVisible();
  await expect(page.getByText(DEMO_BAND)).toHaveCount(0);
});

test("door: after leaving the demo, Back gives the door once and then leaves the site", async ({ page }) => {
  await page.goto("about:blank");
  await openDemoFromStory(page);
  await page.getByRole("button", { name: "Lämna demon" }).click();
  await expect(doorHeading(page)).toBeVisible();
  await page.goBack();
  await expect(doorHeading(page)).toBeVisible();
  await expect(page.getByText(DEMO_BAND)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("door: Back from the made-up record after the skip link gives the door at its end", async ({ page }) => {
  await page.goto("about:blank");
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  await page.locator("#door").getByRole("link", { name: "Eller prova direkt" }).click();
  await expect(page).toHaveURL(/\/#s6$/);
  await page.locator("#door").getByRole("link", { name: DEMO_BUTTON }).click();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/#s6$/);
  await expect(page.locator("#door").getByRole("link", { name: DEMO_BUTTON })).toBeInViewport();
  await page.goBack();
  await expect(doorHeading(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// Safari keeps pages in its back-forward cache, and Playwright's Chromium turns that cache
// off, so the restore is told to the page as the browser would tell it.
// The load is a new one, and the tab remembers the open demo, so it is the made-up record again.
test("door: a made-up record the browser restores from its cache loads again as the made-up record", async ({ page }) => {
  await page.goto("/#/demo");
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  const loaded = page.waitForEvent("load");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))).catch(() => undefined);
  await loaded;
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await expect(page.locator("#door")).toHaveCount(0);
});

test("door: a reload inside the made-up record keeps it and the questions, and the start page is still the door", async ({ page }) => {
  await page.goto("/#/demo");
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await page.goto("/#/fragor");
  await page.reload();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await expect(page).toHaveURL(/#\/fragor$/);
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
});

test("door: your own record without an invite says what opens it and leads back to the made-up record", async ({ page }) => {
  await page.goto("/#/demo");
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await page.getByRole("link", { name: "Prova med din egen", exact: true }).click();
  await expect(page.getByRole("heading", { name: INVITE_ONLY })).toBeVisible();
  await page.getByRole("link", { name: "Tillbaka till den påhittade journalen", exact: true }).click();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await expect(page).toHaveURL(/#\/oversikt$/);
});

// Holds one script until the test lets it through, to stand for a slow phone.
const holdScript = async (page: Page, pattern: RegExp): Promise<() => void> => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(pattern, async (route) => {
    await held;
    await route.continue();
  });
  return release;
};

test("door: a tap on the button before the door's script has loaded still opens the made-up record", async ({ page }) => {
  const release = await holdScript(page, /\/assets\/door-[\w-]+\.js$/);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator("#door").getByRole("link", { name: DEMO_BUTTON }).click();
  await expect(page).toHaveURL(/#\/demo$/);
  release();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
});

test("door: while the app loads after the button, the door stays on screen", async ({ page }) => {
  const release = await holdScript(page, /\/assets\/mount-[\w-]+\.js$/);
  await page.goto("/");
  await expect(page.locator("#door .still.on")).toBeVisible();
  // The door's script is running once the stills it loads after `load` have a source.
  await expect(page.locator('#door img[src$="/door/stills/12.webp"]')).toHaveCount(1);
  await page.locator("#door").getByRole("link", { name: DEMO_BUTTON }).click();
  await expect(page).toHaveURL(/#\/demo$/);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(page.locator("#door")).toBeVisible();
  release();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
});

const QUESTIONS = [
  "Vad är Paraeus?",
  "Hur får jag in min journal?",
  "Skickas min journal någonstans?",
  "Äger jag min journal?",
  "Ställer Paraeus diagnoser?",
  "Kostar det något?",
  "Kan jag använda min egen journal nu?",
  "Är Paraeus öppen källkod?",
];

test("one-pager: the page itself carries the heading, every question and the structured data", async ({ request }) => {
  const response = await request.get("/forsta-din-journal");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain("<h1");
  expect(html).toContain("Förstå din journal från topp till tå.");
  for (const question of QUESTIONS) expect(html).toContain(question);
  expect(html).toContain("application/ld+json");
  expect(html).toContain('<meta http-equiv="Content-Security-Policy"');
});

test("one-pager: its button opens the made-up record", async ({ page }) => {
  await page.goto("/forsta-din-journal");
  await expect(page.getByRole("heading", { level: 1, name: "Förstå din journal från topp till tå." })).toBeVisible();
  const cta = page.getByRole("link", { name: DEMO_BUTTON }).first();
  await expect(cta).toHaveAttribute("href", "/#/demo");
  await cta.click();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await expect(page).toHaveURL(/#\/kropp\/hip-left$/);
});

test("search files: robots.txt, sitemap.xml and llms.txt are served as text", async ({ request }) => {
  const expected = [
    ["/robots.txt", "User-agent: *"],
    ["/sitemap.xml", "<loc>https://paraeus.com/</loc>"],
    ["/llms.txt", "# Paraeus"],
  ] as const;
  for (const [path, marker] of expected) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const type = response.headers()["content-type"] ?? "";
    expect(type.startsWith("text/") || type === "application/xml", type).toBe(true);
    // A missing file is answered with index.html, whose type also starts with text/.
    expect(await response.text(), path).toContain(marker);
  }
});
