import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type APIRequestContext, type Locator, type Page, type Request } from "@playwright/test";

// These flows run only in the online-desktop and online-mobile projects,
// against the build made with PARAEUS_BUILD=online and served by the stub in
// tools/online on localhost:4175. Its state is shared, so every flow starts
// from a clean one, and the projects run with one worker.

const API = "/api/";
const STUB_INVITE = "stub-invite-0123456789abcdef0123456789abcdef";

test.beforeEach(async ({ request }) => {
  const reset = await request.post("/__stub/reset");
  expect(reset.status()).toBe(204);
});

const DEMO_BUTTON = "Prova med en påhittad journal";
const WRONG_INVITE = "wrong-invite-0123456789abcdef0123456789abcdef";

const DOOR_HEADING = "Din journal. På din kropp.";

test("online: without an invite the door shows, not the app", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: DOOR_HEADING })).toBeVisible();
  await expect(page.locator("#root > *")).toHaveCount(0);
  // The door has a language switch of its own; the app's navigation is not there.
  await expect(page.getByRole("navigation")).toHaveCount(1);
  await expect(page.getByRole("navigation", { name: "Språk" })).toBeVisible();
});

test("online: the invite link opens the app, leaves the address bar and survives a reload", async ({ page }) => {
  await page.goto(`/?inbjudan=${STUB_INVITE}`);
  await expect(page.getByText(DEMO_BUTTON).first()).toBeVisible();
  await expect(page.locator("#door")).toHaveCount(0);
  expect(page.url()).not.toContain("inbjudan");
  await page.reload();
  await expect(page.getByText(DEMO_BUTTON).first()).toBeVisible();
  await expect(page.locator("#door")).toHaveCount(0);
});

test("online: a wrong invite gives the door, leaves the address bar and is not kept", async ({ page }) => {
  await page.goto(`/?inbjudan=${WRONG_INVITE}`);
  await expect(page.getByRole("heading", { level: 1, name: DOOR_HEADING })).toBeVisible();
  await expect(page.locator("#root > *")).toHaveCount(0);
  expect(page.url()).not.toContain("inbjudan");
  expect(await page.evaluate(() => window.localStorage.getItem("paraeus.invite"))).toBeNull();
  // Nothing was kept, so the next load is a visitor without an invite: the door again.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: DOOR_HEADING })).toBeVisible();
});

test("online: a new context with a wrong invite gives the door", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: "http://localhost:4175" });
  const page = await context.newPage();
  await page.goto(`/?inbjudan=${WRONG_INVITE}`);
  await expect(page.getByRole("heading", { level: 1, name: DOOR_HEADING })).toBeVisible();
  await expect(page.locator("#root").getByText(DEMO_BUTTON)).toHaveCount(0);
  await context.close();
});

test("online: cleared storage gives the door and the link opens the app again", async ({ page }) => {
  await page.goto(`/?inbjudan=${STUB_INVITE}`);
  await expect(page.getByText(DEMO_BUTTON).first()).toBeVisible();
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: DOOR_HEADING })).toBeVisible();
  await expect(page.locator("#root > *")).toHaveCount(0);
  await page.goto(`/?inbjudan=${STUB_INVITE}`);
  await expect(page.getByText(DEMO_BUTTON).first()).toBeVisible();
  await expect(page.locator("#door")).toHaveCount(0);
});

test("online: the service worker keeps the functions out of its caches", async ({ page }) => {
  // The worker registers only where the app runs, and without an invite "/" is the door.
  await page.goto(`/?inbjudan=${STUB_INVITE}`);
  // The worker takes over only from the next load, so the requests below must
  // come from a page it controls. It caches only 200s: the invite check answers
  // 204, so the stub's /api/probe is what would land in a cache without the skip.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const statuses = await page.evaluate(async (token) => {
    const invite = await fetch("/api/invite", { headers: { "X-Paraeus-Invite": token } });
    const probe = await fetch("/api/probe");
    return [invite.status, probe.status];
  }, STUB_INVITE);
  expect(statuses).toEqual([204, 200]);

  // The cache is populated by the worker's install, which runs after the
  // first load; waiting for one shell entry keeps the check below meaningful.
  await page.waitForFunction(async () => {
    const names = await caches.keys();
    if (names.length === 0) return false;
    const name = names[0];
    if (name === undefined) return false;
    const cache = await caches.open(name);
    return (await cache.keys()).length > 0;
  });

  const urls = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls: string[] = [];
    for (const name of names) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) urls.push(request.url);
    }
    return urls;
  });

  expect(urls.length).toBeGreaterThan(0);
  expect(urls.filter((url) => url.includes(API))).toEqual([]);
});

// Made-up notes in the shape a copied 1177 note has. Never real data; the
// personnummer is the made-up test one. Each holds both words the stub answers
// ("Ländrygg", "Kotkropp") and an open word the glossary cannot explain, so the
// offer has something to count. "kotkropp" is in the glossary, which keeps its
// place: of the stub's two answers only "ländrygg" is shown as the AI's.
const NOTE_A = [
  "Datum 3 november 2025, anteckningstyp Besöksanteckning, antecknad av Eva Lind",
  "Patient 19121212-1212 har värk i ländrygg sedan en månad.",
  "Lätt sänkt höjd av L1 kotkropp. Misstänkt spondylit.",
].join("\n");
const NOTE_B = [
  "Datum 10 november 2025, anteckningstyp Telefonanteckning, antecknad av Eva Lind",
  "Uppföljning av värk i ländrygg. L1 kotkropp utan ändring på röntgen.",
  "Radikulit kan inte uteslutas.",
].join("\n");
// The note itself is 8001 characters, one more than AI in Sweden takes.
const LONG_BODY = "Värk i ländrygg och misstänkt spondylit. ".repeat(200).slice(0, 8001);
const LONG_NOTE = ["Datum 17 november 2025, anteckningstyp Journalanteckning, antecknad av Eva Lind", LONG_BODY].join("\n");

const OFFER = /^(\d+) ord saknar förklaring\.$/;
const SHOW = "Förklara med AI";
const CHOICE_TITLE = "Vem ska förklara orden?";
const SHEET_TITLE = "Skicka till Berget AI?";
const SHEET_SIGNALS = ["Personnumret är dolt", "Går via Paraeus server hos amerikanska Vercel", "Namn, vårdenheter, datum och orter följer med"];
const SHEET_FINAL = 'Det som skickats går inte att ta tillbaka. Svaret märks "AI · Berget · kan vara fel".';
const SHEET_LINK = "Läs vart texten går.";
const CLOUD_TAG = "AI · Berget · kan vara fel";
const GLOSSARY_TAG = "Ur Paraeus ordlista · inte granskad";
const AI_NOTICE = "Den här förklaringen är gjord av AI och är ett test.";
const PAUSED_LINE = "Testet med vår nyckel är pausat för i dag.";
const TOO_LONG_LINE = "Anteckningen är för lång för AI (högst 8 000 tecken).";
const TEST_PERSONNUMMER = "19121212-1212";
const SLOW_MS = 3000;

// Every request that would carry a note to AI in Sweden.
function watchExplain(page: Page): Request[] {
  const sent: Request[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/explain") sent.push(request);
  });
  return sent;
}

// A screen that throws can still look right, so a flow fails on any error.
function guardErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function setExplainMode(request: APIRequestContext, explain: "ok" | "slow" | "paused"): Promise<void> {
  const answer = await request.post("/__stub/mode", { data: { explain } });
  expect(answer.status()).toBe(204);
}

async function openWithInvite(page: Page): Promise<void> {
  await page.goto(`/?inbjudan=${STUB_INVITE}`);
  await expect(page.getByText(DEMO_BUTTON).first()).toBeVisible();
}

// Pastes a made-up note the way a person would, and lands on it.
async function pasteNote(page: Page, note: string, title: string): Promise<void> {
  await page.goto("/#/klistra-in");
  await page.getByLabel("Text från din anteckning").fill(note);
  await page.getByRole("button", { name: "Läs anteckningen" }).click();
  await page.getByRole("button", { name: "Spara och visa" }).click();
  await expect(page).toHaveURL(/#\/anteckning\/[0-9a-f]{16}$/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

const offerLine = (page: Page): Locator => page.locator(".note-sheet .ai-box-line").filter({ hasText: OFFER });
const showButton = (page: Page): Locator => page.getByRole("button", { name: SHOW, exact: true });
const sheet = (page: Page): Locator => page.getByRole("dialog", { name: SHEET_TITLE });
const sendButton = (page: Page): Locator => sheet(page).getByRole("button", { name: "Skicka", exact: true });
const notNowButton = (page: Page): Locator => sheet(page).getByRole("button", { name: "Inte nu", exact: true });
const aiWord = (page: Page, word: string): Locator => page.getByRole("button", { name: `${word} (förklarat av AI)`, exact: true });
const choiceSheet = (page: Page): Locator => page.getByRole("dialog", { name: CHOICE_TITLE });
// The note is a dialog of its own; these are the dialogs opened over it.
const overNote = (page: Page): Locator => page.getByRole("dialog").and(page.locator(":not(.note-sheet)"));

// Closes the note to the page it lay over, Översikt for a pasted note.
async function closeNote(page: Page): Promise<void> {
  await page.locator(".note-sheet").getByRole("button", { name: "← Översikt" }).click();
  await expect(page.locator(".note-sheet")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/oversikt$/);
}

// "Förklara med AI" opens the choice the first time in a browser; "Prova nu"
// takes our test path, and from then on the press goes straight to the yes.
async function openYes(page: Page): Promise<void> {
  await showButton(page).click();
  // The note is itself a dialog now: wait for the one the press opens.
  await expect(choiceSheet(page).or(sheet(page))).toBeVisible();
  if (await choiceSheet(page).isVisible()) {
    await choiceSheet(page).getByRole("button", { name: /^Prova nu/ }).click();
  }
  await expect(sheet(page)).toBeVisible();
}

test("online: the offer counts the words, and the sheet shows exactly the text that is sent", async ({ page }) => {
  const sent = watchExplain(page);
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_A, "Besöksanteckning");

  await expect(offerLine(page)).toBeVisible();
  const count = Number(OFFER.exec((await offerLine(page).textContent()) ?? "")?.[1] ?? "0");
  expect(count).toBeGreaterThan(0);

  // The first time, the person chooses the way; nothing is sent by choosing.
  await showButton(page).click();
  await expect(choiceSheet(page)).toBeVisible();
  expect(sent).toEqual([]);
  await choiceSheet(page).getByRole("button", { name: /^Prova nu/ }).click();
  const dialog = sheet(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".signals li")).toHaveText(SHEET_SIGNALS);
  await expect(dialog.locator(".consent-foot")).toContainText(SHEET_FINAL);
  await expect(dialog.getByRole("link", { name: SHEET_LINK })).toHaveAttribute("href", "#/om/berget");
  // The still: one thread from the arch, through the server, to Berget.
  await expect(dialog.locator(".a2 .a2-thread")).toHaveCount(1);
  await expect(dialog.locator(".a2")).toBeVisible();

  // The two answers look the same and neither is chosen for the person.
  await expect(sendButton(page)).toBeVisible();
  await expect(notNowButton(page)).toBeVisible();
  expect(await sendButton(page).getAttribute("class")).toBe(await notNowButton(page).getAttribute("class"));
  await expect(sendButton(page)).not.toBeFocused();
  await expect(notNowButton(page)).not.toBeFocused();

  // What is shown is masked, draws what was masked as a bar that names it, and is what goes.
  const shown = (await dialog.locator(".consent-text").textContent()) ?? "";
  expect(shown).toContain("värk i ländrygg");
  expect(shown).not.toContain(TEST_PERSONNUMMER);
  await expect(dialog.locator(".consent-text .redact")).toHaveText(["personnummer"]);
  expect(sent).toEqual([]);

  const request = page.waitForRequest((candidate) => new URL(candidate.url()).pathname === "/api/explain");
  await sendButton(page).click();
  const body = JSON.parse((await request).postData() ?? "null") as { text: string };
  expect(Object.keys(body)).toEqual(["text"]);
  expect(body.text).toContain("[personnummer]");
  expect(body.text.replace("[personnummer]", "personnummer")).toBe(shown);
  await expect(dialog).toHaveCount(0);

  // Both lines arrive: "ländrygg" as the AI's, "kotkropp" stays the glossary's.
  await expect(page.locator(".ai-line")).toHaveText("AI förklarade 1 ord. 1 svar visades inte. Se granskningen");
  await expect(showButton(page)).toHaveCount(0);
  const explanation = page.locator(".explain");
  await aiWord(page, "ländrygg").click();
  await expect(explanation.locator("p").first()).toHaveText("ländrygg: Den nedre delen av ryggen.");
  await expect(explanation.getByText(CLOUD_TAG, { exact: true })).toBeVisible();
  // The first AI explanation opened in the tab says what AI gets wrong, inline.
  await expect(explanation.getByText(AI_NOTICE, { exact: false })).toBeVisible();

  await page.locator(".note-sheet .record").getByRole("button", { name: "kotkropp", exact: true }).click();
  await expect(explanation.getByText(GLOSSARY_TAG, { exact: true })).toBeVisible();
  await expect(explanation.getByText(CLOUD_TAG)).toHaveCount(0);
  await expect(explanation.getByText(AI_NOTICE, { exact: false })).toHaveCount(0);

  expect(sent).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("online: the review names the AI as AI in Sweden, not AI on your computer", async ({ page }) => {
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_A, "Besöksanteckning");
  await openYes(page);
  await sendButton(page).click();
  await expect(page.locator(".ai-line")).toHaveText("AI förklarade 1 ord. 1 svar visades inte. Se granskningen");

  const explanation = page.locator(".explain");
  const marks = explanation.getByRole("group", { name: "Stämmer förklaringen?" });
  await aiWord(page, "ländrygg").click();
  await expect(explanation.getByText(CLOUD_TAG, { exact: true })).toBeVisible();
  await marks.getByRole("button", { name: "Rätt", exact: true }).click();
  await expect(marks.getByRole("button", { name: "Vald: Rätt" })).toHaveAttribute("aria-pressed", "true");

  // The marks live in the tab, so the review is reached by its link, not a reload.
  await page.getByRole("link", { name: "Se granskningen" }).click();
  await expect(page).toHaveURL(/#\/granska$/);
  const rows = page.locator(".review-table tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.getByRole("rowheader")).toHaveText("AI · Berget");
  await expect(rows.getByRole("cell")).toHaveText(["Nej", "1", "0", "0"]);
  await expect(page.getByText("AI på din dator")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("online: Inte nu and Escape close the sheet and send nothing", async ({ page }) => {
  const sent = watchExplain(page);
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_A, "Besöksanteckning");
  const record = await page.locator(".note-sheet .record").innerText();

  await openYes(page);
  await notNowButton(page).click();
  await expect(sheet(page)).toHaveCount(0);

  await openYes(page);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);

  await expect(offerLine(page)).toBeVisible();
  await expect(page.locator(".ai-term")).toHaveCount(0);
  expect(await page.locator(".note-sheet .record").innerText()).toBe(record);
  expect(sent).toEqual([]);

  // The watcher sees a request when one is sent, so the empty list above means nothing went.
  await openYes(page);
  await sendButton(page).click();
  await expect(aiWord(page, "ländrygg")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("online: consent is asked for each note", async ({ page }) => {
  const sent = watchExplain(page);
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_A, "Besöksanteckning");
  await openYes(page);
  await sendButton(page).click();
  await expect(aiWord(page, "ländrygg")).toBeVisible();
  await aiWord(page, "ländrygg").click();
  await expect(page.locator(".explain").getByText(AI_NOTICE, { exact: false })).toBeVisible();
  expect(sent).toHaveLength(1);

  // A second note waits for its own Skicka.
  await pasteNote(page, NOTE_B, "Telefonanteckning");
  await expect(offerLine(page)).toBeVisible();
  await expect(page.locator(".ai-term")).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(sent).toHaveLength(1);

  await openYes(page);
  await sendButton(page).click();
  await expect(aiWord(page, "ländrygg")).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(JSON.parse(sent[1]?.postData() ?? "null")).toEqual({ text: expect.stringContaining("Radikulit kan inte uteslutas.") });

  // The paragraph on what AI gets wrong came with the first explanation of the tab only.
  await aiWord(page, "ländrygg").click();
  await expect(page.locator(".explain").getByText(CLOUD_TAG, { exact: true })).toBeVisible();
  await expect(page.locator(".explain").getByText(AI_NOTICE, { exact: false })).toHaveCount(0);
  expect(errors).toEqual([]);
});

// The thread in the sheet, what runs on the still and which parts it moves,
// read in one go.
type Route = { running: string[]; moving: string[]; dash: string };
const DRAWN: Route = { running: [], moving: [], dash: "none" };
async function routeOf(page: Page): Promise<Route> {
  return sheet(page)
    .locator(".a2")
    .evaluate((figure) => {
      const thread = figure.querySelector(".a2-thread");
      if (thread === null) throw new Error("The still has no thread.");
      const running = figure.getAnimations({ subtree: true }).filter((animation) => animation.playState === "running");
      return {
        running: running.map((animation) => animation.id),
        moving: running.map((animation) => {
          const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
          return target === null ? "" : (target.getAttribute("class") ?? "");
        }),
        dash: getComputedStyle(thread).strokeDasharray,
      };
    });
}

for (const motion of ["reduce", "no-preference"] as const) {
  test(`online: the sheet draws where the note would go and sends nothing along it, once in the tab, motion ${motion}`, async ({ page }) => {
    const sent = watchExplain(page);
    const errors = guardErrors(page);
    await page.emulateMedia({ reducedMotion: motion });
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    // Measured once the note's own sheet has slid in.
    await page.locator(".note-sheet").evaluate((dialog) => Promise.all(dialog.getAnimations().map((animation) => animation.finished)));
    const record = await page.locator(".note-sheet .record").boundingBox();

    await openYes(page);
    const first = await routeOf(page);
    if (motion === "reduce") {
      // The thread is drawn at once, and nothing moves.
      expect(first).toEqual(DRAWN);
    } else {
      // Only the arch and then the thread are drawn. Before the yes nothing
      // travels: the note stays inside the arch, and no dot rides the thread.
      expect(first.running).toEqual(["a2-arch", "a2-thread"]);
      expect(first.moving).toEqual(["a2-arch", "a2-thread"]);
      await sheet(page).evaluate((dialog) => Promise.all(dialog.getAnimations({ subtree: true }).map((animation) => animation.finished)));
      expect(await routeOf(page)).toEqual(DRAWN);
    }
    // One note, where it is: the still has no second dot that could travel.
    await expect(sheet(page).locator(".a2 circle")).toHaveCount(2);
    // Nothing moved the text into focus order before the answers.
    await expect(sendButton(page)).not.toBeFocused();
    await expect(notNowButton(page)).not.toBeFocused();
    await notNowButton(page).click();
    await expect(sheet(page)).toHaveCount(0);
    expect(await page.locator(".note-sheet .record").boundingBox()).toEqual(record);

    // The second time in the tab the still is there at once.
    await openYes(page);
    expect(await routeOf(page)).toEqual(DRAWN);
    expect(sent).toEqual([]);
    expect(errors).toEqual([]);
  });
}

// A made-up note with a word from the glossary, a short form and a word only the AI explains.
const NOTE_EDGES = [
  "Datum 4 november 2025, anteckningstyp Besöksanteckning, antecknad av Eva Lind",
  "Värk i ländrygg sedan en månad. BT ua.",
  "Lätt sänkt höjd av L1 kotkropp. Misstänkt spondylit.",
].join("\n");

test("online: each source arrives with its own edge, solid for the glossary, double for a short form, dashed for AI", async ({ page }) => {
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_EDGES, "Besöksanteckning");
  const record = page.locator(".note-sheet .record");
  const source = page.locator(".explain > small");

  await record.getByRole("button", { name: "kotkropp", exact: true }).click();
  await expect(source).toHaveText(GLOSSARY_TAG);
  await expect(source).toHaveCSS("border-left-style", "solid");
  await record.getByRole("button", { name: "BT", exact: true }).click();
  await expect(source).toHaveCSS("border-left-style", "double");

  await openYes(page);
  await sendButton(page).click();
  await aiWord(page, "ländrygg").click();
  await expect(source).toHaveText(CLOUD_TAG);
  await expect(source).toHaveCSS("border-left-style", "dashed");
  expect(errors).toEqual([]);
});

test("online: when AI in Sweden is paused, the note stays as it was with one calm line", async ({ page, request }) => {
  await setExplainMode(request, "paused");
  const sent = watchExplain(page);
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_A, "Besöksanteckning");
  const record = await page.locator(".note-sheet .record").innerText();

  await openYes(page);
  await sendButton(page).click();
  await expect(page.locator(".ai-line")).toHaveText(PAUSED_LINE);
  await expect(showButton(page)).toHaveCount(0);
  await expect(page.locator(".ai-term")).toHaveCount(0);
  expect(await page.locator(".note-sheet .record").innerText()).toBe(record);
  expect(sent).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("online: a note over 8000 characters says it is too long and never opens the sheet", async ({ page }) => {
  expect(LONG_BODY).toHaveLength(8001);
  const sent = watchExplain(page);
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, LONG_NOTE, "Journalanteckning");

  await expect(page.locator(".ai-line")).toHaveText(TOO_LONG_LINE);
  await expect(offerLine(page)).toBeVisible();
  await expect(showButton(page)).toHaveCount(0);
  await expect(sheet(page)).toHaveCount(0);
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});

test("online: leaving the note while it streams keeps nothing the AI said", async ({ page, request }) => {
  await setExplainMode(request, "slow");
  const sent = watchExplain(page);
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_A, "Besöksanteckning");

  await openYes(page);
  await sendButton(page).click();
  const pressedAt = Date.now();
  // The first line is on the note at once, tagged, while the second is still on its way.
  await expect(aiWord(page, "ländrygg")).toBeVisible();
  await aiWord(page, "ländrygg").click();
  await expect(page.locator(".explain").getByText(CLOUD_TAG, { exact: true })).toBeVisible();
  await expect(page.locator(".ai-line")).toHaveText("Berget AI läser anteckningen …");
  expect(Date.now() - pressedAt).toBeLessThan(SLOW_MS);

  const aborted = page.waitForEvent("requestfailed", (failed) => new URL(failed.url()).pathname === "/api/explain");
  await page.locator(".note-sheet").getByRole("button", { name: "← Översikt" }).click();
  await expect(page).toHaveURL(/#\/oversikt$/);
  await aborted;

  await page.locator("ol.timeline").getByRole("link", { name: /Besöksanteckning/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
  await expect(offerLine(page)).toBeVisible();
  await expect(page.locator(".ai-term")).toHaveCount(0);

  // Past the time the stub would have sent its second line, nothing it said turns up.
  const left = pressedAt + SLOW_MS + 500 - Date.now();
  if (left > 0) await page.waitForTimeout(left);
  await expect(page.locator(".ai-term")).toHaveCount(0);
  await expect(page.locator(".ai-mark")).toHaveCount(0);
  await expect(offerLine(page)).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(errors).toEqual([]);
});

// The reviewer's shelf and closing question. The shelf's notes are set M's,
// made up by models; the file is written by tools/online/shelf.mjs.
type ShelfNote = { id: string; type: string; text: string };
const here = dirname(fileURLToPath(import.meta.url));
const SHELF: readonly ShelfNote[] = JSON.parse(readFileSync(join(here, "../src/review/shelf.json"), "utf8")) as ShelfNote[];

const TEST_BAND = "Testversion för granskning. Visa den inte för patienter.";
const SHELF_TITLE = "Påhittade anteckningar att granska";
const SHELF_WARNING = "Klistra aldrig in en patients anteckning. Använd de påhittade, eller skriv en egen påhittad.";
const CLOSING_CARD = "En fråga till dig, sedan är du klar.";
const CLOSING_QUESTION = "Tror du att det här flyger i Sverige eller Norden?";
const ANSWERS = ["Ja, det flyger", "Det kan flyga, om något ändras", "Nej, inte så här", "Vet inte"];
const WHY_LABEL = "Varför? Och vad skulle du ändra först?";
const WHY_HELP = "Skriv som du skulle säga det till en kollega. Skriv inga patientuppgifter.";
const GOES_TO = "Ditt svar och dina markeringar skickas till den som bygger Paraeus.";
const SEND_ANSWER = "Skicka svaret";
const SKIP = "Hoppa över";
const THANKS = "Tack för att du tog dig tid.";
const REVIEW_FAILED = "Svaret kom inte fram. Försök igen, eller spara granskningen som fil.";
const INVITE_LINE = "Inbjudan gäller inte längre.";
const SAVE_CSV = "Spara granskningen (CSV)";
const STORY_TITLE = "Din journal är det nya latinet.";
const STORY_TEXT = "Vården skriver den för vården. När läkarna skrev på latin valde kirurgen Ambroise Paré ett annat språk. Därav namnet.";
const STORY_SIGNATURE = "Han skrev på franska, så att folk förstod.";
// The reviewer's words about the product, never a patient's.
const SENTENCE = "Lätt att följa, men visa tydligare var varje förklaring kommer ifrån.";
const READ_DONE = "AI förklarade 1 ord. 1 svar visades inte. Se granskningen";

async function setReviewMode(request: APIRequestContext, review: "ok" | "fail"): Promise<void> {
  const answer = await request.post("/__stub/mode", { data: { review } });
  expect(answer.status()).toBe(204);
}

async function storedReviews(request: APIRequestContext): Promise<unknown[]> {
  const answer = await request.get("/__stub/reviews");
  expect(answer.status()).toBe(200);
  return (await answer.json()) as unknown[];
}

// Every request that would carry the reviewer's answer.
function watchReview(page: Page): Request[] {
  const sent: Request[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/review") sent.push(request);
  });
  return sent;
}

// Lets AI in Sweden read the pasted note to its end.
async function readWithAi(page: Page): Promise<void> {
  await openYes(page);
  await sendButton(page).click();
  await expect(page.locator(".ai-line")).toHaveText(READ_DONE);
}

// Marks the AI's "ländrygg" right, so the review carries one mark.
async function markLandryggRight(page: Page): Promise<void> {
  await aiWord(page, "ländrygg").click();
  const marks = page.locator(".explain").getByRole("group", { name: "Stämmer förklaringen?" });
  await marks.getByRole("button", { name: "Rätt", exact: true }).click();
  await expect(marks.getByRole("button", { name: "Vald: Rätt" })).toHaveAttribute("aria-pressed", "true");
}

const closingCard = (page: Page): Locator => page.getByRole("button", { name: CLOSING_CARD, exact: true });
const closingSheet = (page: Page): Locator => page.getByRole("dialog", { name: CLOSING_QUESTION });
const answerGroup = (page: Page): Locator => closingSheet(page).getByRole("group", { name: CLOSING_QUESTION });
const answerRadio = (page: Page, answer: string): Locator => answerGroup(page).getByRole("radio", { name: answer, exact: true });
const whyField = (page: Page): Locator => closingSheet(page).getByLabel(WHY_LABEL);
const sendAnswer = (page: Page): Locator => closingSheet(page).getByRole("button", { name: SEND_ANSWER, exact: true });
const skipAnswer = (page: Page): Locator => closingSheet(page).getByRole("button", { name: SKIP, exact: true });

test("online: the test band shows on the welcome, a note and Om", async ({ page }) => {
  const errors = guardErrors(page);
  await openWithInvite(page);
  const band = page.locator(".test-band");
  await expect(band).toHaveText(TEST_BAND);
  await expect(band).toHaveAttribute("role", "note");

  await pasteNote(page, NOTE_A, "Besöksanteckning");
  await expect(band).toHaveText(TEST_BAND);

  await page.goto("/#/om");
  await expect(page.getByRole("heading", { level: 1, name: "Om Paraeus" })).toBeVisible();
  await expect(band).toHaveText(TEST_BAND);
  expect(errors).toEqual([]);
});

test("online: the shelf holds twelve made-up notes under its warning, and one opens as if pasted", async ({ page }) => {
  const errors = guardErrors(page);
  expect(SHELF).toHaveLength(12);
  await openWithInvite(page);
  await page.goto("/#/klistra-in");

  const shelf = page.getByRole("region", { name: SHELF_TITLE });
  await expect(shelf.getByRole("heading", { level: 2, name: SHELF_TITLE })).toBeVisible();
  await expect(shelf.getByText(SHELF_WARNING, { exact: true })).toBeVisible();
  await expect(shelf.getByRole("listitem")).toHaveCount(12);
  for (const note of SHELF) {
    await expect(shelf.getByRole("button", { name: note.type, exact: true })).toHaveCount(1);
  }

  // The shelf stands above the field.
  const shelfBox = await shelf.boundingBox();
  const fieldBox = await page.getByLabel("Text från din anteckning").boundingBox();
  expect(shelfBox !== null && fieldBox !== null && shelfBox.y + shelfBox.height <= fieldBox.y).toBe(true);

  const chosen = SHELF.find((note) => note.id === "m04");
  if (chosen === undefined) throw new Error("Set M has no m04.");
  await shelf.getByRole("button", { name: chosen.type, exact: true }).click();
  await expect(page).toHaveURL(/#\/anteckning\/[0-9a-f]{16}$/);
  const opened = page.url();
  // Pasted without a 1177 label, the note has no title of its own.
  await expect(page.getByRole("heading", { level: 1, name: "Anteckning" })).toBeVisible();
  await expect(page.locator(".note-sheet .record")).toContainText("Slätröntgen.");
  await expect(page.getByText("Anteckningen är sparad.")).toBeVisible();

  // Pasting the same text by hand lands on the very same note: one path.
  await page.goto("/#/klistra-in");
  await page.getByLabel("Text från din anteckning").fill(chosen.text);
  await page.getByRole("button", { name: "Läs anteckningen" }).click();
  await page.getByRole("button", { name: "Spara och visa" }).click();
  await expect(page).toHaveURL(opened);
  expect(errors).toEqual([]);
});

test.describe("the closing question", () => {
  // page.route must see the answer's request, which a controlling worker would hide.
  test.use({ serviceWorkers: "block" });

  test("online: the closing card waits for a finished reading, then shows at the top of Översikt for the whole tab", async ({ page }) => {
    const sent = watchExplain(page);
    const errors = guardErrors(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    // The closing card is no longer in the note.
    await expect(page.locator(".note-sheet .ai-box")).toBeVisible();
    await expect(page.locator(".note-sheet .closing-card")).toHaveCount(0);
    await closeNote(page);
    await expect(closingCard(page)).toHaveCount(0);

    await page.locator("ol.timeline").getByRole("link", { name: /Besöksanteckning/ }).click();
    await readWithAi(page);
    await expect(page.locator(".note-sheet .closing-card")).toHaveCount(0);
    await closeNote(page);
    await expect(closingCard(page)).toBeVisible();
    const [card, latest] = await Promise.all([closingCard(page).boundingBox(), page.locator("#latest-title").boundingBox()]);
    expect(card !== null && latest !== null && card.y < latest.y).toBe(true);

    // After any note opened since, without a reading of its own, it is still there.
    await pasteNote(page, NOTE_B, "Telefonanteckning");
    await expect(offerLine(page)).toBeVisible();
    await closeNote(page);
    await expect(closingCard(page)).toBeVisible();
    expect(sent).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("online: one question, nothing chosen, and one review stored however fast it is pressed", async ({ page, request }) => {
    const answers = watchReview(page);
    const errors = guardErrors(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await readWithAi(page);
    await markLandryggRight(page);
    await closeNote(page);

    await closingCard(page).click();
    await expect(closingSheet(page)).toBeVisible();
    await expect(answerGroup(page).getByRole("radio")).toHaveCount(4);
    const labels = await answerGroup(page)
      .getByRole("radio")
      .evaluateAll((radios) => radios.map((radio) => (radio as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? ""));
    expect(labels).toEqual(ANSWERS);
    for (const answer of ANSWERS) await expect(answerRadio(page, answer)).not.toBeChecked();
    await expect(whyField(page)).toHaveValue("");
    await expect(closingSheet(page).getByText(WHY_HELP, { exact: true })).toBeVisible();
    await expect(closingSheet(page).getByText(GOES_TO, { exact: true })).toBeVisible();

    // The two answers look the same, neither has focus, and the line on where it goes comes first.
    expect(await sendAnswer(page).getAttribute("class")).toBe(await skipAnswer(page).getAttribute("class"));
    await expect(sendAnswer(page)).not.toBeFocused();
    await expect(skipAnswer(page)).not.toBeFocused();
    const lineBeforeAnswers = await closingSheet(page).evaluate((node) => {
      const line = node.querySelector(".closing-goes");
      const choice = node.querySelector(".closing-choice");
      return line !== null && choice !== null && line.nextElementSibling === choice;
    });
    expect(lineBeforeAnswers).toBe(true);

    await answerRadio(page, "Det kan flyga, om något ändras").check();
    await whyField(page).fill(SENTENCE);

    // The answer is held on its way until the button has been seen disabled.
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => {
      release = done;
    });
    await page.route("**/api/review", async (route) => {
      await held;
      await route.continue();
    });
    const posted = page.waitForRequest((candidate) => new URL(candidate.url()).pathname === "/api/review");
    // Two presses in one go, before the screen can change.
    await sendAnswer(page).evaluate((button) => {
      (button as HTMLButtonElement).click();
      (button as HTMLButtonElement).click();
    });
    await expect(sendAnswer(page)).toBeDisabled();
    // The commit is read first, so the answer leaves a moment after the press.
    await posted;
    await sendAnswer(page).click({ force: true });
    expect(answers).toHaveLength(1);

    // Skipped while the answer is on its way, the sheet opened again waits for it and sends no second one.
    await skipAnswer(page).click();
    await expect(overNote(page)).toHaveCount(0);
    await closingCard(page).click();
    await expect(sendAnswer(page)).toBeDisabled();
    await sendAnswer(page).click({ force: true });
    await page.waitForTimeout(300);
    expect(answers).toHaveLength(1);
    release();

    const dialog = overNote(page);
    await expect(dialog.getByRole("heading", { name: THANKS })).toBeVisible();
    await expect(dialog.getByRole("heading", { name: STORY_TITLE })).toBeVisible();
    await expect(dialog.getByText(STORY_TEXT, { exact: true })).toBeVisible();
    await expect(dialog.getByText(STORY_SIGNATURE, { exact: true })).toBeVisible();
    await page.unroute("**/api/review");

    const version = (await (await request.get("/version.json")).json()) as { commit: string };
    const stored = await storedReviews(request);
    expect(stored).toHaveLength(1);
    const review = stored[0] as Record<string, unknown>;
    expect(Object.keys(review).sort()).toEqual(["answer", "commit", "marksCsv", "why"]);
    expect(review).toMatchObject({ answer: "maybe", why: SENTENCE, commit: version.commit });
    expect(review.marksCsv).toEqual(expect.stringContaining("ländrygg"));
    expect(answers).toHaveLength(1);

    // Once sent, the sheet says thanks wherever it is opened, and asks nothing again.
    await dialog.getByRole("button", { name: "Stäng", exact: true }).click();
    await expect(overNote(page)).toHaveCount(0);
    await closingCard(page).click();
    await expect(overNote(page).getByRole("heading", { name: THANKS })).toBeVisible();
    await expect(overNote(page).getByRole("button", { name: SEND_ANSWER })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // The same document, so the marks in the tab are still there.
    await page.goto("/#/granska");
    await expect(page).toHaveURL(/#\/granska$/);
    await closingCard(page).click();
    await expect(overNote(page).getByRole("heading", { name: THANKS })).toBeVisible();
    expect(await storedReviews(request)).toHaveLength(1);
    expect(answers).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("online: Hoppa över sends nothing, and the review screen still opens the question", async ({ page, request }) => {
    const answers = watchReview(page);
    const errors = guardErrors(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await readWithAi(page);
    await closeNote(page);

    await closingCard(page).click();
    await answerRadio(page, "Ja, det flyger").check();
    await whyField(page).fill(SENTENCE);
    await skipAnswer(page).click();
    await expect(overNote(page)).toHaveCount(0);

    await page.goto("/#/granska");
    await expect(page).toHaveURL(/#\/granska$/);
    await expect(page.getByRole("button", { name: SAVE_CSV })).toBeVisible();
    await closingCard(page).click();
    await expect(closingSheet(page)).toBeVisible();
    for (const answer of ANSWERS) await expect(answerRadio(page, answer)).not.toBeChecked();
    await page.keyboard.press("Escape");
    await expect(overNote(page)).toHaveCount(0);

    await page.waitForTimeout(300);
    expect(answers).toEqual([]);
    expect(await storedReviews(request)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("online: only the button sends: Enter on an answer or in the text sends nothing, and Escape still sends nothing", async ({ page, request }) => {
    const answers = watchReview(page);
    const errors = guardErrors(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await readWithAi(page);
    await closeNote(page);
    await closingCard(page).click();

    // By keyboard: pick an answer, then Enter out of habit.
    const chosen = answerRadio(page, "Det kan flyga, om något ändras");
    await chosen.focus();
    await page.keyboard.press("Space");
    await expect(chosen).toBeChecked();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    expect(answers).toEqual([]);
    await expect(closingSheet(page)).toBeVisible();
    await expect(chosen).toBeChecked();
    await expect(sendAnswer(page)).toBeEnabled();

    // Enter in the text starts a new line and sends nothing.
    await whyField(page).focus();
    await page.keyboard.type("Lätt att följa.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Visa källan.");
    await expect(whyField(page)).toHaveValue("Lätt att följa.\nVisa källan.");
    await page.waitForTimeout(300);
    expect(answers).toEqual([]);
    await expect(closingSheet(page)).toBeVisible();

    // Escape closes like Hoppa över, and the card still asks, since nothing went.
    await page.keyboard.press("Escape");
    await expect(overNote(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(answers).toEqual([]);
    expect(await storedReviews(request)).toEqual([]);
    await closingCard(page).click();
    await expect(sendAnswer(page)).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test("online: when the answer does not get through, it stays in the form beside the CSV, and a retry sends it", async ({ page, request }) => {
    await setReviewMode(request, "fail");
    const errors = guardErrors(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await readWithAi(page);
    await markLandryggRight(page);
    await closeNote(page);

    await closingCard(page).click();
    await answerRadio(page, "Nej, inte så här").check();
    await whyField(page).fill(SENTENCE);
    await sendAnswer(page).click();

    const failure = closingSheet(page).getByText(REVIEW_FAILED, { exact: true });
    await expect(failure).toBeVisible();
    const csv = closingSheet(page).getByRole("button", { name: SAVE_CSV });
    await expect(csv).toBeVisible();
    await expect(csv).toBeEnabled();
    await expect(answerRadio(page, "Nej, inte så här")).toBeChecked();
    await expect(whyField(page)).toHaveValue(SENTENCE);
    await expect(sendAnswer(page)).toBeEnabled();
    expect(await storedReviews(request)).toEqual([]);

    const download = page.waitForEvent("download");
    await csv.click();
    expect((await download).suggestedFilename()).toMatch(/^granskning-\d{4}-\d{2}-\d{2}\.csv$/);

    await setReviewMode(request, "ok");
    await sendAnswer(page).click();
    await expect(overNote(page).getByRole("heading", { name: THANKS })).toBeVisible();
    const stored = await storedReviews(request);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ answer: "no", why: SENTENCE });
    expect(errors).toEqual([]);
  });

  test("online: an invite that no longer holds keeps the answer in the form", async ({ page, request }) => {
    const errors = guardErrors(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await readWithAi(page);
    await closeNote(page);
    await page.route("**/api/review", (route) => route.fulfill({ status: 403 }));

    await closingCard(page).click();
    await answerRadio(page, "Vet inte").check();
    await whyField(page).fill(SENTENCE);
    await sendAnswer(page).click();
    await expect(closingSheet(page).getByText(INVITE_LINE, { exact: true })).toBeVisible();
    await expect(answerRadio(page, "Vet inte")).toBeChecked();
    await expect(whyField(page)).toHaveValue(SENTENCE);
    expect(await storedReviews(request)).toEqual([]);
    expect(errors).toEqual([]);
  });
});

// Made up, and every hard word in it is in the glossary.
const NOTE_KNOWN = ["Datum 24 november 2025, anteckningstyp Besöksanteckning, antecknad av Eva Lind", "Lätt sänkt höjd av L1 kotkropp."].join("\n");
// "Alla 1 svåra ord" is not Swedish: one word is "Det svåra ordet".
const ALL_KNOWN = /^(Alla \d+ svåra ord har|Det svåra ordet har) en förklaring\.$/;

test("online: the AI box shows the route and opens the choice from Välj, even when every word is known", async ({ page }) => {
  const sent = watchExplain(page);
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_KNOWN, "Besöksanteckning");
  const box = page.locator(".note-sheet .ai-box");
  await expect(box.locator(".ai-box-line")).toHaveText(ALL_KNOWN);
  await expect(showButton(page)).toHaveCount(0);
  await expect(box.locator(".ai-route")).toContainText("AI-förklaring: inte vald");

  await box.getByRole("button", { name: "Välj", exact: true }).click();
  await expect(choiceSheet(page)).toBeVisible();
  await choiceSheet(page).getByRole("button", { name: /^Prova nu/ }).click();
  // Choosing the way only chooses it: nothing opens to send.
  await expect(choiceSheet(page)).toHaveCount(0);
  await expect(sheet(page)).toHaveCount(0);
  await expect(box.locator(".ai-route")).toContainText("Med vår testnyckel");

  await box.getByRole("button", { name: "Ändra", exact: true }).click();
  await expect(choiceSheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(choiceSheet(page)).toHaveCount(0);
  await expect(page.locator(".note-sheet")).toBeVisible();
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});

test("online: Välj and the Ja, Delvis, Nej buttons are at least 44 px tall", async ({ page }) => {
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_KNOWN, "Besöksanteckning");
  const heights = (locator: Locator): Promise<number[]> => locator.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
  const choose = page.locator(".note-sheet .ai-box").getByRole("button", { name: "Välj", exact: true });
  await expect(choose).toBeVisible();
  expect(await heights(choose)).toEqual([expect.any(Number)]);
  for (const height of await heights(choose)) expect(height).toBeGreaterThanOrEqual(44);
  const answers = usefulGroup(page).getByRole("button");
  await expect(answers).toHaveCount(3);
  for (const height of await heights(answers)) expect(height).toBeGreaterThanOrEqual(44);
  expect(errors).toEqual([]);
});

const USEFUL_QUESTION = "Hjälpte det här dig att förstå?";
const usefulGroup = (page: Page): Locator => page.locator(".note-sheet").getByRole("group", { name: USEFUL_QUESTION });

test.describe("did it help", () => {
  // page.route must see the answer's request, which a controlling worker would hide.
  test.use({ serviceWorkers: "block" });

  test("online: Hjälpte det här sends one answer however fast it is pressed, and says Tack", async ({ page, request }) => {
    const errors = guardErrors(page);
    const posts: Request[] = [];
    page.on("request", (candidate) => {
      if (new URL(candidate.url()).pathname === "/api/useful") posts.push(candidate);
    });
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    const group = usefulGroup(page);
    await expect(group.getByRole("button")).toHaveText(["Ja", "Delvis", "Nej"]);

    // The answer is held on its way until the buttons have been seen disabled.
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => {
      release = done;
    });
    await page.route("**/api/useful", async (route) => {
      await held;
      await route.continue();
    });
    const posted = page.waitForRequest((candidate) => new URL(candidate.url()).pathname === "/api/useful");
    // Two presses in one go, before the screen can change, then a third on another answer.
    await group.getByRole("button", { name: "Ja", exact: true }).evaluate((button) => {
      (button as HTMLButtonElement).click();
      (button as HTMLButtonElement).click();
    });
    await posted;
    await expect(group.getByRole("button", { name: "Ja", exact: true })).toBeDisabled();
    await group.getByRole("button", { name: "Nej", exact: true }).click({ force: true });
    await page.waitForTimeout(300);
    expect(posts).toHaveLength(1);
    release();
    await expect(page.locator(".note-sheet").getByText("Tack.", { exact: true })).toBeVisible();
    await expect(page.locator(".note-sheet").getByRole("button", { name: "Ja", exact: true })).toHaveCount(0);
    await page.unroute("**/api/useful");

    // Only the answer and the build go, nothing from the note.
    const build = (await (await request.get("/version.json")).json()) as { version: string; commit: string };
    expect(JSON.parse(posts[0]?.postData() ?? "null")).toEqual({ answer: "yes", version: `${build.version}+${build.commit}` });
    const stored = (await (await request.get("/__stub/useful")).json()) as unknown[];
    expect(stored).toEqual([{ answer: "yes", version: `${build.version}+${build.commit}` }]);

    // Closed and opened again in this tab, the note does not ask again.
    await closeNote(page);
    await page.locator("ol.timeline").getByRole("link", { name: /Besöksanteckning/ }).click();
    await expect(page.locator(".note-sheet").getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
    await expect(page.getByText(USEFUL_QUESTION)).toHaveCount(0);
    expect(posts).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("online: without an invite there is no Hjälpte det här", async ({ page }) => {
    const errors = guardErrors(page);
    await openWithInvite(page);
    // Opened by the stored invite, so the only token is the one in storage.
    await page.reload();
    await expect(page.getByText(DEMO_BUTTON).first()).toBeVisible();
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await expect(usefulGroup(page)).toBeVisible();

    await page.evaluate(() => window.localStorage.removeItem("paraeus.invite"));
    await closeNote(page);
    await page.locator("ol.timeline").getByRole("link", { name: /Besöksanteckning/ }).click();
    await expect(page.locator(".note-sheet").getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
    await expect(page.getByText(USEFUL_QUESTION)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

const NEXT_TITLE = "Se hela journalen på kroppen.";
const NEXT_COPY = "Kopiera länken till datorn";
const TRUST = "Inget skickas utan ditt ja.";
const NOT_YET = "Inget skickas än.";

test("online: 'Kopiera länken till datorn' copies a link that carries the invite", async ({ page, context }) => {
  const errors = guardErrors(page);
  await openWithInvite(page);
  // The phone's card, in both projects: only a phone gets the button.
  await page.setViewportSize({ width: 375, height: 812 });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:4175" });
  await pasteNote(page, NOTE_A, "Besöksanteckning");
  await closeNote(page);
  const card = page.getByRole("region", { name: NEXT_TITLE });
  await card.getByRole("button", { name: NEXT_COPY, exact: true }).click();
  await expect(card.getByText("Länken är kopierad.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`http://localhost:4175/?inbjudan=${STUB_INVITE}`);
  // The token is in the copied link, and still never in the address bar.
  expect(page.url()).not.toContain("inbjudan");
  expect(errors).toEqual([]);
});

test("online: the first screen, the paste screen and Om say only what is true with AI in Sweden", async ({ page }) => {
  const errors = guardErrors(page);
  await openWithInvite(page);
  // Once the invite is checked, the first screen calls nothing, also for its explained word.
  const calls: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith(API) || url.origin !== "http://localhost:4175") calls.push(request.url());
  });
  const main = page.getByRole("main");
  await expect(main.getByText(TRUST, { exact: true })).toBeVisible();
  await expect(page.locator(".entry-means")).toBeVisible();
  expect(calls).toEqual([]);

  await page.goto("/#/klistra-in");
  const notYet = main.getByText(NOT_YET, { exact: true });
  await expect(notYet).toBeVisible();
  await expect(main.getByText("Texten läses här i webbläsaren. Inget skickas.")).toHaveCount(0);
  // Said before the field, where the text would go in.
  const [line, field] = await Promise.all([notYet.boundingBox(), page.getByLabel("Text från din anteckning").boundingBox()]);
  expect(line !== null && field !== null && line.y < field.y).toBe(true);

  await page.goto("/#/om");
  await expect(main.getByRole("heading", { level: 1, name: "Om Paraeus" })).toBeVisible();
  await expect(main).toContainText("Paraeus server i Stockholm");
  await expect(main).toContainText("Berget AI i Sverige");
  // Both ways are told: the own key goes straight to the service, ours via our server.
  await expect(main).toContainText("Med din egen AI-nyckel går den direkt till tjänsten, inte via Paraeus");
  await expect(main).toContainText("Med vår nyckel går den via Paraeus server i Stockholm");
  // The marks go with the answer, as the closing sheet says, and Om says so too.
  await expect(main).toContainText("markeringar");
  await expect(main).not.toContainText("Stäng av wifi");
  await expect(main).not.toContainText("koden är öppen");
  // The licence line says the code will become open source; nothing may say it is now.
  await expect(main).toContainText("Koden: öppen källkod under AGPL-3.0.");
  await expect(main).not.toContainText("är öppen källkod");
  expect(errors).toEqual([]);
});

test("online: the consent link lands on the section of Om that says where the text goes, focused and in view", async ({ page }) => {
  const errors = guardErrors(page);
  await openWithInvite(page);
  await pasteNote(page, NOTE_A, "Besöksanteckning");
  await openYes(page);
  await sheet(page).getByRole("link", { name: SHEET_LINK }).click();
  await expect(page).toHaveURL(/#\/om\/berget$/);
  const heading = page.getByRole("heading", { name: "Vart texten går" });
  await expect(heading).toBeVisible();
  await expect(heading).toBeInViewport();
  await expect(heading).toBeFocused();
  const agreement = page.getByRole("link", { name: "Villkoren för vår testnyckel hos Berget AI (på engelska)" });
  await expect(agreement).toHaveAttribute("href", "https://berget.ai/en/dpa");
  await expect(agreement).toHaveAttribute("target", "_blank");
  expect(errors).toEqual([]);
});

// The person's own key. Berget is stubbed in the page: the browser asks it
// directly, so the answer never passes the stub server.
const KEY = "k-test";
const KEY_WORKS = "Nyckeln fungerar";
const KEY_REVOKED = "Nyckeln fungerar inte längre. Lägg in den igen.";
const KEY_WRONG = "Nyckeln fungerar inte. Kontrollera att du kopierade hela.";
const FOREIGN_KEY = "sk-proj-made-up-0123456789";
const KEY_FOREIGN = "Det här ser ut som en nyckel till en annan tjänst än Berget. Den skickades inte.";
const BERGET_CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };
const bergetEvent = (content: string, finish: string | null = null): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: finish }] })}\n\n`;
const BERGET_ANSWER = [
  bergetEvent("Ländrygg :: Den nedre delen av ryggen.\n"),
  bergetEvent("Kotkropp :: Den bärande delen av en ryggkota.\n", "stop"),
  "data: [DONE]\n\n",
].join("");

type BergetStub = { chats: Request[]; revoked: boolean };

const messagesIn = (request: Request): unknown[] => {
  const body: unknown = request.postDataJSON();
  if (typeof body !== "object" || body === null || !("messages" in body)) return [];
  return Array.isArray(body.messages) ? body.messages : [];
};

// The key check is a chat request with no messages: 400 for the right key, 401
// for any other. A reading answers with two lines, or 401 once revoked.
async function stubBerget(page: Page): Promise<BergetStub> {
  const stub: BergetStub = { chats: [], revoked: false };
  await page.route("https://api.berget.ai/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: BERGET_CORS });
      return;
    }
    const keyed = request.headers()["authorization"] === `Bearer ${KEY}`;
    if (messagesIn(request).length === 0) {
      await route.fulfill({ status: keyed ? 400 : 401, headers: BERGET_CORS, contentType: "application/json", body: "{}" });
      return;
    }
    stub.chats.push(request);
    if (stub.revoked || !keyed) {
      await route.fulfill({ status: 401, headers: BERGET_CORS, body: "" });
      return;
    }
    await route.fulfill({ status: 200, headers: { ...BERGET_CORS, "Content-Type": "text/event-stream" }, body: BERGET_ANSWER });
  });
  return stub;
}

// C1 own key, C2 paste and Klar: the yes for the note opens on its own.
async function chooseOwnKey(page: Page): Promise<void> {
  await showButton(page).click();
  await expect(choiceSheet(page)).toBeVisible();
  await choiceSheet(page).getByRole("button", { name: /^Din egen AI-nyckel/ }).click();
  await expect(page).toHaveURL(/#\/nyckel\/[0-9a-f]{16}$/);
  await page.getByLabel("Klistra in nyckeln", { exact: true }).fill(KEY);
  await expect(page.getByText(KEY_WORKS, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Klar", exact: true }).click();
  await expect(page).toHaveURL(/#\/anteckning\/[0-9a-f]{16}$/);
  await expect(sheet(page)).toBeVisible();
}

// Every request to the app's own origin, to show the key never goes there.
function watchOwnOrigin(page: Page, origin: string): Request[] {
  const seen: Request[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin === origin) seen.push(request);
  });
  return seen;
}

test.describe("the own key", () => {
  // page.route must see the browser's call to Berget, which a controlling worker would hide.
  test.use({ serviceWorkers: "block" });

  test("online: the first own-key reading goes C1, C2, C3 and straight to Berget", async ({ page }) => {
    const sent = watchExplain(page);
    const errors = guardErrors(page);
    const berget = await stubBerget(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await chooseOwnKey(page);
    expect(berget.chats).toEqual([]);

    const chat = page.waitForRequest((request) => request.url() === "https://api.berget.ai/v1/chat/completions" && messagesIn(request).length > 0);
    await sendButton(page).click();
    expect((await chat).headers()["authorization"]).toBe(`Bearer ${KEY}`);
    await expect(sheet(page)).toHaveCount(0);
    await aiWord(page, "ländrygg").click();
    await expect(page.locator(".explain").getByText(CLOUD_TAG, { exact: true })).toBeVisible();
    expect(sent).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("online: a broken key or another service's key shows its line and never reaches C3", async ({ page }) => {
    const berget = await stubBerget(page);
    const toBerget: Request[] = [];
    page.on("request", (request) => {
      if (request.url().startsWith("https://api.berget.ai/")) toBerget.push(request);
    });
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await showButton(page).click();
    await choiceSheet(page).getByRole("button", { name: /^Din egen AI-nyckel/ }).click();
    const done = page.getByRole("button", { name: "Klar", exact: true });

    await page.getByLabel("Klistra in nyckeln", { exact: true }).fill("k-wrong");
    await expect(page.getByText(KEY_WRONG, { exact: true })).toBeVisible();
    await expect(done).toBeDisabled();

    // A key that plainly belongs to another service is never sent to Berget.
    const asked = toBerget.length;
    await page.getByLabel("Klistra in nyckeln", { exact: true }).fill(FOREIGN_KEY);
    await expect(page.getByText(KEY_FOREIGN, { exact: true })).toBeVisible();
    await expect(done).toBeDisabled();
    await page.waitForTimeout(800);
    expect(toBerget.slice(asked).filter((request) => request.method() !== "OPTIONS")).toEqual([]);
    for (const request of toBerget) expect(JSON.stringify(request.headers())).not.toContain(FOREIGN_KEY);

    await page.getByRole("link", { name: "Tillbaka" }).click();
    await expect(page).toHaveURL(/#\/anteckning\/[0-9a-f]{16}$/);
    await expect(sheet(page)).toHaveCount(0);
    expect(berget.chats).toEqual([]);
  });

  test("online: the choice closes without choosing, on a phone too", async ({ page }) => {
    const berget = await stubBerget(page);
    const sent = watchExplain(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await showButton(page).click();
    await expect(choiceSheet(page)).toBeVisible();
    await choiceSheet(page).getByRole("button", { name: "Stäng", exact: true }).click();
    await expect(choiceSheet(page)).toHaveCount(0);
    // Nothing was chosen, so the next press asks again.
    await showButton(page).click();
    await expect(choiceSheet(page)).toBeVisible();
    expect(sent).toEqual([]);
    expect(berget.chats).toEqual([]);
  });

  test("online: the second note goes straight to the yes", async ({ page }) => {
    const berget = await stubBerget(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await chooseOwnKey(page);
    await notNowButton(page).click();
    // "Inte nu" sends nothing on the own route either.
    expect(berget.chats).toEqual([]);
    await pasteNote(page, NOTE_B, "Telefonanteckning");
    await showButton(page).click();
    await expect(sheet(page)).toBeVisible();
    await expect(choiceSheet(page)).toHaveCount(0);
  });

  test("online: the key is never sent to our own server", async ({ page, baseURL }) => {
    await stubBerget(page);
    const ours = watchOwnOrigin(page, new URL(baseURL ?? "http://localhost:4175").origin);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await chooseOwnKey(page);
    await sendButton(page).click();
    await expect(aiWord(page, "ländrygg")).toBeVisible();
    expect(ours.length).toBeGreaterThan(0);
    for (const request of ours) {
      expect(request.url()).not.toContain(KEY);
      expect(request.postData() ?? "").not.toContain(KEY);
      expect(JSON.stringify(await request.allHeaders())).not.toContain(KEY);
    }
  });

  test("online: a revoked key says so and asks again next time", async ({ page }) => {
    const berget = await stubBerget(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await chooseOwnKey(page);
    berget.revoked = true;
    await sendButton(page).click();
    // The refused note offers the way back to the key screen instead of the button.
    await expect(page.locator(".ai-line")).toContainText(KEY_REVOKED);
    await expect(page.locator(".ai-line").getByRole("button", { name: "Lägg in nyckeln", exact: true })).toBeVisible();
    await pasteNote(page, NOTE_B, "Telefonanteckning");
    await showButton(page).click();
    await expect(choiceSheet(page)).toBeVisible();
  });

  test("online: Radera allt removes the key and the route", async ({ page }) => {
    await stubBerget(page);
    await openWithInvite(page);
    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await chooseOwnKey(page);
    await notNowButton(page).click();

    await page.goto("/#/om");
    // Om says the key goes too, before the person presses.
    await expect(page.getByText("Din AI-nyckel och vägen du valt raderas också.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Radera allt i den här webbläsaren" }).click();
    await page.getByRole("button", { name: "Ja, radera allt" }).click();
    await expect(page.getByText("Din journal är raderad från den här webbläsaren.")).toBeVisible();
    const left = await page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const open = indexedDB.open("paraeus-settings");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            if (!db.objectStoreNames.contains("settings")) {
              db.close();
              resolve(0);
              return;
            }
            const count = db.transaction("settings").objectStore("settings").count();
            count.onsuccess = () => {
              db.close();
              resolve(count.result);
            };
            count.onerror = () => reject(count.error);
          };
        }),
    );
    expect(left).toBe(0);

    await pasteNote(page, NOTE_A, "Besöksanteckning");
    await showButton(page).click();
    await expect(choiceSheet(page)).toBeVisible();
  });

  for (const width of [375, 1440]) {
    test(`online: route drawings and signal rows sit on the text grid at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await stubBerget(page);
      await openWithInvite(page);
      await pasteNote(page, NOTE_A, "Besöksanteckning");
      await showButton(page).click();
      await expect(choiceSheet(page)).toBeVisible();
      await expectOnGrid(choiceSheet(page));
      await choiceSheet(page).getByRole("button", { name: /^Din egen AI-nyckel/ }).click();
      await expect(page.locator(".signals").first()).toBeVisible();
      await expectOnGrid(page.getByRole("main"));
      await page.getByLabel("Klistra in nyckeln", { exact: true }).fill(KEY);
      await expect(page.getByText(KEY_WORKS, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Klar", exact: true }).click();
      await expect(sheet(page)).toBeVisible();
      await expectOnGrid(sheet(page));
    });
  }
});

type GridReport = { routes: { left: number; arch: number; right: number; end: number }[]; lists: number[][] };

// As the sketches' measure.js: a stroke's edge is its box widened by half the
// stroke, scaled by the drawing's CTM. The text edge is the route's column.
async function expectOnGrid(scope: Locator): Promise<void> {
  // The route draws once it has measured its width.
  await expect(scope.locator(".route .a2-arch").first()).toBeVisible();
  const report: GridReport = await scope.evaluate((root) => {
    const strokeEdges = (element: SVGGraphicsElement): { left: number; right: number } => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const half = style.stroke === "none" ? 0 : ((Number.parseFloat(style.strokeWidth) || 0) / 2) * (element.getScreenCTM()?.a ?? 1);
      return { left: box.left - half, right: box.right + half };
    };
    const routes = [...root.querySelectorAll<HTMLElement>(".route-box")].map((box) => {
      const column = box.parentElement ?? box;
      const rect = column.getBoundingClientRect();
      const style = getComputedStyle(column);
      const left = rect.left + Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft);
      const right = rect.right - Number.parseFloat(style.borderRightWidth) - Number.parseFloat(style.paddingRight);
      const arch = box.querySelector<SVGGraphicsElement>(".a2-arch");
      const end = box.querySelector<SVGGraphicsElement>(".a2-berget");
      return {
        left,
        right,
        arch: arch === null ? Number.NaN : strokeEdges(arch).left,
        end: end === null ? Number.NaN : strokeEdges(end).right,
      };
    });
    // The promise band is a row; the signal lists are columns.
    const lists = [...root.querySelectorAll<HTMLElement>(".signals")].map((list) =>
      [...list.querySelectorAll<HTMLElement>("li > span")].map((span) => span.getBoundingClientRect().left),
    );
    return { routes, lists };
  });
  for (const route of report.routes) {
    expect(Math.abs(route.arch - route.left)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(route.end - route.right)).toBeLessThanOrEqual(0.5);
  }
  for (const lefts of report.lists) {
    for (const left of lefts) expect(Math.abs(left - (lefts[0] ?? left))).toBeLessThanOrEqual(0.5);
  }
}
