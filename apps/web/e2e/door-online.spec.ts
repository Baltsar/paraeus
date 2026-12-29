import { expect, test, type Locator, type Page } from "@playwright/test";

// The door: the page a visitor without an invite gets at "/" in the online build.
// These flows run only in the online projects, against the stub in tools/online.

const STUB_INVITE = "stub-invite-0123456789abcdef0123456789abcdef";
const DEMO_BUTTON = "Prova med en påhittad journal";

test.beforeEach(async ({ request }) => {
  const reset = await request.post("/__stub/reset");
  expect(reset.status()).toBe(204);
});

const doorHeading = (page: Page): Locator => page.getByRole("heading", { level: 1, name: "Din journal. På din kropp." });
const appChildren = (page: Page): Locator => page.locator("#root > *");
// The door's own button has the same words, so the app's is looked for inside #root.
const appDemoButton = (page: Page): Locator => page.locator("#root").getByText(DEMO_BUTTON).first();

async function openWithInvite(page: Page): Promise<void> {
  await page.goto(`/?inbjudan=${STUB_INVITE}`);
  await expect(appDemoButton(page)).toBeVisible();
}

test("door: without an invite the door shows, and no app script loads", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(new URL(request.url()).pathname);
  });
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  await expect(appChildren(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  // Named by what they are: boot.js, the entry, the door and its scene, nothing of the app.
  expect(scripts).toContain("/boot.js");
  expect(scripts.filter((path) => /^\/assets\/landing-[\w-]+\.js$/.test(path))).toHaveLength(1);
  expect(scripts.filter((path) => /^\/assets\/mount-[\w-]+\.js$/.test(path))).toEqual([]);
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

test("door: the page is in the HTML itself, for a reader without JavaScript", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain("Paraeus förklarar ord, inte hälsa.");
  expect(html).toContain("De svåra orden, förklarade där de sitter.");
  expect(html).toContain("Vårdens AI säljs till kliniken. Paraeus tillhör den som är sjuk.");
  // Every explanation is in the page, so it reads without the script that shows one at a time.
  expect(html).toContain("Ett benbrott där en ryggkota har tryckts ihop och blivit lägre.");
  expect(html).toContain("Det vi inte vet än.");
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

// The door's own scene. The config runs with reduced motion, where the stills do the work.

test("door: a word opens its explanation, one at a time, and Escape closes it", async ({ page }) => {
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  const door = page.locator("#door");
  await expect(door).toHaveClass(/\bis-js\b/);
  const word = door.getByRole("button", { name: "kompressionsfraktur", exact: true });
  const careful = door.getByRole("button", { name: "misstänkt", exact: true });
  await word.click();
  await expect(word).toHaveAttribute("aria-pressed", "true");
  await expect(door.getByText("Ett benbrott där en ryggkota har tryckts ihop och blivit lägre.")).toBeVisible();
  await careful.click();
  await expect(word).toHaveAttribute("aria-pressed", "false");
  await expect(door.getByText("Vården är inte säker än. Det är inget besked.")).toBeVisible();
  await expect(door.getByText("Ett benbrott där en ryggkota har tryckts ihop och blivit lägre.")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(careful).toHaveAttribute("aria-pressed", "false");
  await expect(door.getByText("Tryck på ett ord.")).toBeVisible();
});

test("door: scrolling through the moment opens the words in the order they are written", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#door")).toHaveClass(/\bis-js\b/);
  await page.waitForLoadState("load");
  const pressed = page.locator('#door .word[aria-pressed="true"]');
  const scrollInto = (share: number): Promise<void> =>
    page.evaluate((part) => {
      const moment = document.querySelector<HTMLElement>("#door .moment");
      if (moment === null) throw new Error("no moment");
      window.scrollTo({ top: moment.offsetTop + (moment.offsetHeight - window.innerHeight) * part, behavior: "instant" });
    }, share);
  await scrollInto(0.02);
  await expect(pressed).toHaveCount(0);
  for (const [share, word] of [[0.2, "L1"], [0.42, "kotkropp"], [0.66, "misstänkt"], [0.9, "kompressionsfraktur"]] as const) {
    // The page can still be settling under a slow load, and the words are read on a scroll.
    await expect(async () => {
      await scrollInto(share);
      await expect(pressed).toHaveText(word, { timeout: 500 });
    }).toPass();
  }
  // A press chooses a word, and it holds while the page stays in the same stretch.
  await page.locator("#door").getByRole("button", { name: "L1", exact: true }).click();
  await expect(pressed).toHaveText("L1");
  await scrollInto(0.02);
  await expect(pressed).toHaveCount(0);
  await expect(page.locator("#door").getByText("Tryck på ett ord.")).toBeVisible();
});

test("door: the papers fall when the pile is reached, and are set again on the way back up", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.waitForLoadState("load");
  const webgl = await page.evaluate(() => document.createElement("canvas").getContext("webgl2") !== null);
  test.skip(!webgl, "the papers lie on the live scene, which needs WebGL");
  await expect(page.locator("#door")).toHaveClass(/\bis-live\b/, { timeout: 20_000 });
  const papers = page.locator("#door .stage__papers");
  await expect(papers).toHaveClass(/\bis-ready\b/);
  // Nobody who stays at the opening downloads the film.
  await expect(papers).not.toHaveAttribute("src");
  const time = (): Promise<number> => papers.evaluate((film) => (film as HTMLVideoElement).currentTime);
  const scrollToPile = (screens: number): Promise<void> =>
    page.evaluate((part) => {
      const pile = document.querySelector<HTMLElement>("#door .pile");
      if (pile === null) throw new Error("no pile");
      window.scrollTo({ top: pile.offsetTop + window.innerHeight * part, behavior: "instant" });
    }, screens);
  await scrollToPile(0.1);
  await expect.poll(time, { timeout: 15_000 }).toBeGreaterThan(0.5);
  await scrollToPile(-1.2);
  await expect.poll(time).toBe(0);
});

test("door: with reduced motion the figure is the stills, and no live body or film starts", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  await expect(page.locator('#door .stage__still[src*="/door/still-"]')).toHaveCount(1);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#door")).not.toHaveClass(/\bis-live\b/);
  expect(asked.filter((path) => path === "/door/body.bin" || path.endsWith(".mp4"))).toEqual([]);
});

test("door: the language switch leads to the English door and back", async ({ page }) => {
  await page.goto("/");
  await page.locator("#door").getByRole("link", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(/\/english$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your record. On your body." })).toBeVisible();
  const demo = page.getByRole("link", { name: "Try it with a made-up record" });
  await expect(demo).toHaveAttribute("href", "/#/demo");
  await page.getByRole("link", { name: "Svenska", exact: true }).click();
  await expect(doorHeading(page)).toBeVisible();
});

test("door: the English door's button opens the made-up record", async ({ page }) => {
  await page.goto("/english");
  await page.getByRole("link", { name: "Try it with a made-up record" }).click();
  await expect(page).toHaveURL(/#\/kropp\/hip-left$/);
  await expect(page.locator("#door")).toHaveCount(0);
});

const openDemoFromStory = async (page: Page): Promise<void> => {
  await page.goto("/");
  await expect(doorHeading(page)).toBeVisible();
  await page.locator("#door").getByRole("link", { name: DEMO_BUTTON }).click();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
};

test("door: the door's button opens the made-up record on the left hip", async ({ page }) => {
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

test("door: Back from the made-up record opened at the door's end gives the door at its end", async ({ page }) => {
  await page.goto("about:blank");
  await page.goto("/#prova");
  const last = page.locator("#door").getByRole("link", { name: "Prova demon" });
  await expect(last).toBeInViewport();
  await last.click();
  await expect(page.getByText(DEMO_BAND)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/#prova$/);
  await expect(page.locator("#door").getByRole("link", { name: "Prova demon" })).toBeInViewport();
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
  // The door's script is running once it has marked the door.
  await expect(page.locator("#door.is-js")).toBeVisible();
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
