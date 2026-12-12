import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "../../../packages/core/test/fixtures");
const shots = join(here, "../e2e-shots");

// Made-up text in the shape a copied 1177 note has. Never real data.
const PASTED_NOTE = [
  "Datum 2 oktober 2025, anteckningstyp Besöksanteckning, antecknad av Eva Lind",
  "Kontaktorsak: Värk i höger knä sedan en månad.",
  "Bedömning: Misstänkt artros i höger knä. Röntgen beställd.",
].join("\n");

// A one-page PDF with a text layer, one line per entry, in Helvetica with the
// Windows encoding so å, ä and ö are single bytes. Made up, never real data.
function pdfWith(lines: readonly string[]): Buffer {
  const escaped = (line: string): string => line.replace(/[\\()]/g, (char) => `\\${char}`);
  const content = `BT /F1 12 Tf 50 780 Td ${lines.map((line, at) => `${at === 0 ? "" : "0 -18 Td "}(${escaped(line)}) Tj`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, at) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${at + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

// Nothing may leave the machine: any request to another origin fails the test,
// and so does any call to a function, which the normal build does not have.
async function guardNetwork(page: Page): Promise<string[]> {
  const offOrigin: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol === "data:" || url.protocol === "blob:") return;
    if ((url.hostname !== "localhost" && url.hostname !== "127.0.0.1") || url.pathname.startsWith("/api/")) offOrigin.push(request.url());
  });
  return offOrigin;
}

// A screen that throws can still look right, so a flow fails on any error.
function guardErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

// Which still of the turn the first screen shows, and that it is a picture that came.
const still = (page: Page): Locator => page.locator(".entry-cast img");
async function expectStill(page: Page, step: number): Promise<void> {
  await expect(still(page)).toHaveAttribute("src", new RegExp(`/${String(step).padStart(2, "0")}-[^/]+\\.webp$`));
  await expect.poll(() => still(page).evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBeGreaterThan(0);
}

// Opens the overview of the made-up record. The first press leads to the body.
async function openOverview(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await page.getByRole("link", { name: "Översikt", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
}

// Opens the body screen on the made-up record, the way a person would.
async function openBody(page: Page): Promise<void> {
  await openOverview(page);
  await page.getByRole("link", { name: "Kroppen", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Var journalen nämner kroppen" })).toBeVisible();
}

const topbar = (page: Page): Locator => page.locator("header.topbar");
// The language switch is one button that opens the list of languages.
const languageButton = (page: Page): Locator => topbar(page).getByRole("button", { name: /^(Språk|Language): / });
// The first screen's one box for whatever a person has, its button and its file picker.
const intakeText = (page: Page): Locator => page.getByRole("main").getByRole("textbox", { name: "Lägg in din journal" });
const readButton = (page: Page): Locator => page.getByRole("main").getByRole("button", { name: "Läs", exact: true });
const intakeFiles = (page: Page): Locator => page.locator('.intake input[type="file"]');
const slotOf = (page: Page, region: string): Locator => page.locator(`.atlas-slot[data-region="${region}"]`);

// On a phone the figure stays at the top, and a place opened on it or on its card
// comes up right under it. Near the end of the page it comes up as far as the
// page goes, and is then below that line.
async function expectUnderFigure(page: Page, region: string): Promise<void> {
  const at = await slotOf(page, region).evaluate((slot) => {
    const figure = document.querySelector(".atlas-figure");
    if (figure === null) throw new Error("There is no figure.");
    return {
      gap: slot.getBoundingClientRect().top - figure.getBoundingClientRect().bottom,
      end: document.documentElement.scrollHeight - window.innerHeight - window.scrollY <= 1,
    };
  });
  if (at.end) expect(at.gap).toBeGreaterThanOrEqual(8);
  else expect(Math.abs(at.gap - 12)).toBeLessThanOrEqual(4);
}
const slotButton = (page: Page, region: string): Locator => slotOf(page, region).locator("h2 > button");
const openSlots = (page: Page): Locator => page.locator('.atlas-slot[data-open="true"]');
const carefulPill = (within: Locator): Locator => within.locator('.pill[data-kind="careful"]');

// Two frames, so that every scroll the app or the browser had planned is done.
async function settled(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

type MadeUpNote = { title: string; date: string; author: string; body: string };

// Made-up notes in the shape of the demo export. Never real data.
async function importMadeUp(page: Page, notes: MadeUpNote[]): Promise<void> {
  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles({ name: "pahittad.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(notes)) });
  await expect(page).toHaveURL(/#\/oversikt$/);
}

// Twelve notes that each name eight places, so every slot is long when it opens
// and the last one starts below the first screen at both sizes.
const LONG_RECORD = Array.from({ length: 12 }, (_, month): MadeUpNote => ({
  title: "Besöksanteckning",
  date: `2024-${String(month + 1).padStart(2, "0")}-15`,
  author: "Eva Lind, leg. läkare",
  body: "Ont i huvudet. Ont i bröstryggen. Ont i höger axel. Ont i vänster axel. Ont i magen. Ont i ländryggen. Ont i vänster höft. Ont i höger knä.",
}));

const figure = (page: Page): Locator => page.locator(".atlas-frame");
const flatButton = (page: Page): Locator => page.getByRole("button", { name: "Visa enkel figur" });
const bodyButton = (page: Page): Locator => page.getByRole("button", { name: "Visa kroppen i 3D" });
const sideButton = (page: Page, side: "Framifrån" | "Bakifrån"): Locator => page.getByRole("group", { name: "Visa kroppen" }).getByRole("button", { name: side });

// The flows that need the 3D body ask for it first: a machine without WebGL
// cannot draw it. Drawing in software is slow, so they get more time as well.
async function needs3d(page: Page): Promise<void> {
  const drawn = await page.evaluate(() => {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  });
  test.skip(!drawn, "This browser has no WebGL context.");
  test.setTimeout(120_000);
}

async function expect3d(page: Page): Promise<void> {
  await expect(figure(page)).toHaveAttribute("data-view", "3d", { timeout: 20_000 });
}

// Not every version of Playwright honours use.reducedMotion, so the flows that
// depend on it ask for it themselves and check that they got it.
async function setMotion(page: Page, motion: "reduce" | "no-preference"): Promise<void> {
  await page.emulateMedia({ reducedMotion: motion });
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(motion === "reduce");
}

// Every check of the drawn spots is about the flat figure, so it is asked for
// where there is a choice. The choice holds for the visit, until a reload.
async function showFlat(page: Page): Promise<void> {
  const flat = flatButton(page);
  if ((await flat.count()) > 0) await flat.click();
  await expect(figure(page)).toHaveAttribute("data-view", "2d");
}

const threads = (page: Page): Locator => page.locator(".atlas-thread");
const threadOf = (page: Page, region: string): Locator => page.locator(`.atlas-thread[data-region="${region}"]`);

// How far each thread is from where it should start and end. Measured in one
// go, because the page may be drawn again between two questions.
async function threadErrors(page: Page): Promise<{ region: string; start: number; end: number }[]> {
  return page.evaluate(() => {
    const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
    const centre = (element: Element): { x: number; y: number } => {
      const box = element.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    };
    const find = (within: ParentNode, selector: string): Element => {
      const found = within.querySelector(selector);
      if (found === null) throw new Error(`Nothing matches ${selector}.`);
      return found;
    };
    return [...document.querySelectorAll<SVGGElement>(".atlas-thread")].map((thread) => {
      const { region = "", place = "" } = thread.dataset;
      const slot = find(document, `.atlas-slot[data-region="${region}"]`);
      const edges = slot.getBoundingClientRect();
      const path = find(thread, "path");
      if (!(path instanceof SVGPathElement)) throw new Error("A thread is not a path.");
      const svg = find(document, "svg.atlas-threads").getBoundingClientRect();
      const first = path.getPointAtLength(0);
      const start = { x: svg.left + first.x, y: svg.top + first.y };
      const edge = { x: slot.getAttribute("data-column") === "left" ? edges.right : edges.left, y: centre(find(slot, "h2 > button")).y };
      return {
        region,
        start: distance(start, edge),
        end: distance(centre(find(thread, "circle")), centre(find(document, `.atlas-frame [data-place="${place}"]`))),
      };
    });
  });
}

async function expectThreadsInPlace(page: Page, count: number): Promise<void> {
  await expect(async () => {
    const errors = await threadErrors(page);
    expect(errors).toHaveLength(count);
    expect(errors.filter(({ start, end }) => start > 2 || end > 2)).toEqual([]);
  }).toPass({ timeout: 5000 });
}

type ThreadEnd = { place: string; x: number; y: number };

// Where each thread ends, from 0 to 1 across the figure.
async function threadEnds(page: Page): Promise<ThreadEnd[]> {
  return page.evaluate(() => {
    const box = document.querySelector(".atlas-frame")?.getBoundingClientRect();
    if (box === undefined) throw new Error("There is no figure.");
    return [...document.querySelectorAll<SVGGElement>(".atlas-thread")].map((thread) => {
      const end = thread.querySelector("circle")?.getBoundingClientRect();
      if (end === undefined) throw new Error("A thread has no end.");
      return { place: thread.dataset.place ?? "", x: (end.left + end.width / 2 - box.left) / box.width, y: (end.top + end.height / 2 - box.top) / box.height };
    });
  });
}

async function expectThreadsInsideFigure(page: Page, count: number): Promise<void> {
  await expect(async () => {
    const ends = await threadEnds(page);
    expect(ends).toHaveLength(count);
    expect(ends.filter(({ x, y }) => !(x > 0 && x < 1 && y > 0 && y < 1))).toEqual([]);
  }).toPass({ timeout: 20_000 });
}

// Every child of the controls has its own hole in the drawing, 4 px wider on
// each side.
async function expectHoles(page: Page, count = 2): Promise<void> {
  await expect(async () => {
    const wrong = await page.evaluate(() => {
      const stage = document.querySelector(".atlas-stage")?.getBoundingClientRect();
      const drawing = document.querySelector<SVGElement>("svg.atlas-threads");
      if (stage === undefined || drawing === null) throw new Error("There is no drawing.");
      const holes = [...drawing.style.clipPath.matchAll(/M\s*([-\d.]+)[ ,]+([-\d.]+)\s*h\s*([-\d.]+)\s*v\s*([-\d.]+)/g)].map((hole) => hole.slice(1).map(Number));
      const words = [...document.querySelectorAll(".atlas-controls > *")].map((element) => {
        const box = element.getBoundingClientRect();
        return [box.left - stage.left - 4, box.top - stage.top, box.width + 8, box.height];
      });
      return { holes: holes.length, words: words.length, off: Math.max(...words.flatMap((word, at) => word.map((value, side) => Math.abs(value - (holes[at]?.[side] ?? Infinity))))) };
    });
    expect(wrong).toEqual({ holes: count, words: count, off: expect.any(Number) });
    expect(wrong.off).toBeLessThan(1);
  }).toPass({ timeout: 5000 });
}

// Pressed in the page itself: Playwright would scroll to the button first, and
// a scroll draws the threads again, whatever else forgot to. From the top, too,
// because further down the browser scrolls by itself to hold its place when
// something above changes height.
async function pressInPlace(button: Locator): Promise<void> {
  await button.page().evaluate(() => window.scrollTo(0, 0));
  await settled(button.page());
  await button.evaluate((element: HTMLElement) => element.click());
}

async function endOf(page: Page, place: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`.atlas-thread[data-place="${place}"] circle`).first().boundingBox();
  if (box === null) throw new Error(`No thread ends at ${place}.`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const cursor = (page: Page): Promise<string> => figure(page).locator("canvas").evaluate((canvas) => getComputedStyle(canvas).cursor);

type Frames = { drawn: number; asked: number };

const NO_FRAMES: Frames = { drawn: 0, asked: 0 };
// A turn takes two seconds. Easing that is never given an end rests as well, but
// only after ten, when the steps are too small for the computer's numbers.
const RESTS_WITHIN = 5000;

// Counts what the 3D body costs from now on: the frames it draws, each of which
// starts by clearing the canvas, and the frames anyone asks the browser for.
async function countFrames(page: Page): Promise<(during: number) => Promise<Frames>> {
  await page.addInitScript(() => {
    const frames = { drawn: 0, asked: 0 };
    const { clear } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.clear = function (mask) {
      frames.drawn += 1;
      clear.call(this, mask);
    };
    const { requestAnimationFrame } = window;
    window.requestAnimationFrame = (callback) => {
      frames.asked += 1;
      return requestAnimationFrame(callback);
    };
    Object.assign(window, { frames });
  });
  await page.reload();
  const soFar = (): Promise<Frames> => page.evaluate(() => ({ ...(window as unknown as { frames: Frames }).frames }));
  return async (during) => {
    const before = await soFar();
    await page.waitForTimeout(during);
    const after = await soFar();
    return { drawn: after.drawn - before.drawn, asked: after.asked - before.asked };
  };
}

// Frame after frame, and not only the few that a choice or a return costs.
// Counted until it is clear, because software draws slowly on a busy machine.
async function expectBreath(frames: (during: number) => Promise<Frames>): Promise<void> {
  let drawn = 0;
  await expect.poll(async () => (drawn += (await frames(500)).drawn), { timeout: 20_000 }).toBeGreaterThan(5);
}

// Motion follows this clock. Held still, it lets a flow choose how much time
// the body has seen pass.
async function holdClock(page: Page): Promise<{ later: (by: number) => Promise<void>; letGo: () => Promise<void> }> {
  await page.evaluate(() => {
    const real = performance.now.bind(performance);
    let held = real();
    performance.now = () => held;
    document.addEventListener("clock", (event) => {
      if (!(event instanceof CustomEvent)) return;
      if (event.detail === null) performance.now = real;
      else held += Number(event.detail);
    });
  });
  const tell = async (detail: number | null): Promise<void> => {
    await page.evaluate((by) => document.dispatchEvent(new CustomEvent("clock", { detail: by })), detail);
    await settled(page);
  };
  return { later: (by) => tell(by), letGo: () => tell(null) };
}

const pressUnseen = (button: Locator): Promise<void> => button.evaluate((element: HTMLElement) => element.click());

async function acrossOf(page: Page, place: string): Promise<number> {
  const end = (await threadEnds(page)).find((thread) => thread.place === place);
  if (end === undefined) throw new Error(`No thread ends at ${place}.`);
  return end.x;
}

// The threads' ends when the body has stopped turning.
async function restingEnds(page: Page): Promise<ThreadEnd[]> {
  let ends = await threadEnds(page);
  await expect(async () => {
    const before = ends;
    await page.waitForTimeout(250);
    ends = await threadEnds(page);
    expect(ends).toEqual(before);
  }).toPass({ timeout: 20_000 });
  return ends;
}

// Where the body itself is drawn, in px of the figure: its crown, and how wide
// it is across the shoulders. Read from a picture, without threads over it.
async function bodyOnFigure(page: Page): Promise<{ crown: number; shoulders: number }> {
  const threadsShown = (visibility: string): Promise<void> => page.locator(".atlas-threads").evaluate((svg: SVGElement, value) => svg.style.setProperty("visibility", value), visibility);
  await threadsShown("hidden");
  const picture = (await figure(page).screenshot()).toString("base64");
  await threadsShown("visible");
  return page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const { width, height } = bitmap;
    const context = new OffscreenCanvas(width, height).getContext("2d");
    if (context === null) throw new Error("The picture cannot be read.");
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, width, height).data;
    const at = (x: number, y: number): number[] => [0, 1, 2].map((channel) => pixels[4 * (y * width + x) + channel] ?? 0);
    // The bare arch, beside the knees.
    const ground = at(Math.round(width * 0.08), Math.round(height * 0.8));
    const isBody = (x: number, y: number): boolean => at(x, y).reduce((sum, value, channel) => sum + Math.abs(value - (ground[channel] ?? 0)), 0) > 24;
    const acrossRow = (y: number): number[] => Array.from({ length: Math.round(width * 0.6) }, (_, step) => Math.round(width * 0.2) + step).filter((x) => isBody(x, y));
    const middle = Math.round(width / 2);
    let crown = 0;
    while (crown < height && !isBody(middle, crown)) crown += 1;
    let shoulders = 0;
    for (let y = Math.round(height * 0.2); y < height * 0.26; y += 1) {
      const row = acrossRow(y);
      shoulders = Math.max(shoulders, (row.at(-1) ?? 0) - (row[0] ?? 0));
    }
    return { crown, shoulders };
  }, picture);
}

async function shot(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: join(shots, `${info.project.name}-${name}.png`), fullPage: true });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  // Each test starts with an empty browser folder.
  await page.evaluate(async () => {
    localStorage.clear();
    const databases = await indexedDB.databases();
    await Promise.all(
      databases.map(
        (database) =>
          new Promise<void>((resolve) => {
            if (database.name === undefined) return resolve();
            const request = indexedDB.deleteDatabase(database.name);
            request.onsuccess = () => resolve();
            request.onerror = () => resolve();
            request.onblocked = () => resolve();
          }),
      ),
    );
  });
  await page.reload();
});

test("demo: welcome, overview, note, copy sheet, questions and about", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Du får läsa din journal. Nu kan du förstå den.");
  await shot(page, info, "01-valkommen");

  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await expect(page).toHaveURL(/#\/kropp\/spine-lumbar$/);
  await page.getByRole("link", { name: "Översikt", exact: true }).click();
  await expect(page).toHaveURL(/#\/oversikt$/);
  await expect(page.getByText("Det här är en påhittad journal.")).toBeVisible();
  await expect(page.getByText("Påhittad journal, sparas inte")).toBeVisible();
  await shot(page, info, "02-oversikt-demo");

  await page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
  await page.getByRole("button", { name: "kotkropp" }).click();
  await expect(page.getByText("Ur Paraeus ordlista")).toBeVisible();
  await expect(page.getByRole("button", { name: "kotkropp" })).toHaveAttribute("aria-expanded", "true");
  await shot(page, info, "03-anteckning");

  await page.getByRole("button", { name: "Kopiera texten till en annan AI" }).click();
  const sheet = page.getByRole("dialog", { name: "Kopiera till din egen AI" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Det här är inte anonymt.")).toBeVisible();
  await expect(sheet.getByText("Utelämnat: författare och vårdenhet.")).toBeVisible();
  await expect(sheet.locator("pre")).not.toContainText("Röntgenavdelningen");
  await shot(page, info, "04-kopiera");
  await sheet.getByRole("button", { name: "Stäng" }).click();
  await expect(sheet).toBeHidden();

  await page.goto("/#/fragor");
  await expect(page.getByRole("heading", { level: 1, name: "Mina frågor" })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "+ Lägg till" }).first().click();
  await expect(page.getByRole("main").locator(".my-questions .ask-text")).toHaveCount(1);
  await page.getByRole("main").getByPlaceholder("Skriv en egen fråga").fill("Hur länge ska jag ta kalktabletterna?");
  await shot(page, info, "05-fragor");

  await page.goto("/#/om");
  await expect(page.getByRole("heading", { level: 1, name: "Om Paraeus" })).toBeVisible();
  await shot(page, info, "06-om");

  await page.getByRole("button", { name: "Lämna demon" }).click();
  await expect(page.getByRole("button", { name: "Prova med en påhittad journal" })).toBeVisible();
  expect(offOrigin).toEqual([]);
});

const TITLE = "Du får läsa din journal. Nu kan du förstå den.";
const LEAD = "Journalen på 1177 är skriven för läkare. Ingen förklarar den för dig. Paraeus visar den på kroppen, förklarar orden och ger dig frågor till nästa besök.";
// The made-up record's sentence as the first screen marks it: the uncertain word
// carries its calm mark, which a screen reader hears in brackets.
const SAYS = "DT ländrygg: Lätt sänkt höjd av L1 kotkropp, misstänkt (Läs noga) osteoporotisk kompressionsfraktur.";
const ASKED = "Är det bekräftat, uteslutet eller fortfarande osäkert?";
const STEPS = ["Klistra in från 1177", "Se den på kroppen", "Ta med frågor"];
const TRUST = "Inget skickas utan ditt ja.";
const STORY_TITLE = "Din journal är det nya latinet.";
const STORY_TEXT = "Vården skriver den för vården. När läkarna skrev på latin valde kirurgen Ambroise Paré ett annat språk. Därav namnet.";
const STORY_SIGNATURE = "Han skrev på franska, så att folk förstod.";
const NEXT_TITLE = "Se hela journalen på kroppen.";
const NEXT_IMPORT = "Hämta hela journalen (10–15 min, dator med Chrome)";
const NEXT_COPY = "Kopiera länken till datorn";

const entryMeans = (page: Page): Locator => page.locator(".entry-means");
const opacityOf = (page: Page, part: string): Promise<string> => page.locator(part).evaluate((element) => getComputedStyle(element).opacity);

test("normal: the top bar says Sparas bara här", async ({ page }) => {
  const topbar = page.locator(".topbar");
  await expect(topbar.locator(".saved-here")).toHaveText("Sparas bara här");
  await expect(topbar.locator(".saved-here svg")).toBeVisible();
  // The made-up record is not kept at all, and the save bar says so: the top bar does not claim otherwise.
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await expect(page.getByText("Påhittad journal, sparas inte")).toBeVisible();
  await expect(topbar.locator(".saved-here")).toHaveCount(0);
});

test("entry: the first screen says what is missing today, and shows one word before and after", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await expect(page).toHaveTitle("Paraeus · Förstå din journal från topp till tå");
  // The door is the online build's alone; this build has no trace of it.
  await expect(page.locator("#door")).toHaveCount(0);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(TITLE);
  // Today, what is missing, and what Paraeus does, in three sentences.
  await expect(main.locator(".entry-lead")).toHaveText(LEAD);
  await expect(main.getByText(TRUST, { exact: true })).toBeVisible();
  // One thing is primary. The way to one's own record is one box that takes
  // whatever a person has, and says where it is read.
  await expect(page.locator("main .btn-primary")).toHaveCount(1);
  await expect(page.locator("main .btn-primary")).toHaveText("Prova med en påhittad journal");
  await expect(main.getByRole("group", { name: "Lägg in din journal" })).toBeVisible();
  await expect(intakeText(page)).toHaveAttribute("placeholder", "Klistra in text från 1177, eller släpp en fil här");
  await expect(main.getByRole("button", { name: "Lägg till fil eller foto" })).toBeVisible();
  await expect(readButton(page)).toBeDisabled();
  await expect(main.getByText("Läses här i webbläsaren.", { exact: true })).toBeVisible();
  await expect(main.getByRole("link", { name: "Så får du ut hela journalen från 1177", exact: true })).toHaveAttribute("href", "#/hamta");

  // One line from the made-up record, with its explained word and its uncertain one marked.
  await expect(page.locator("mark.entry-word")).toHaveCount(1);
  await expect(page.locator(".entry-says")).toHaveText(SAYS);
  await expect(page.locator("mark.entry-word")).toHaveText("kompressionsfraktur");
  await expect(page.locator(".entry-says mark.careful-word")).toHaveText("misstänkt");
  // The name story waits until after the first value, and nothing claims the source is open.
  await expect(page.getByText(STORY_TITLE)).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toContainText("Paraeus är gratis.");
  await expect(page.getByRole("contentinfo")).not.toContainText("öppen källkod");

  // Before and after at once: what 1177 says, what it means with its source, and
  // the question it gives. Nothing has to be pressed to see what Paraeus does.
  await expect(page.locator(".entry-record .label")).toHaveText("Så står det i 1177");
  await expect(page.locator(".entry-record .atlas-count")).toHaveText("Röntgensvar · 6 maj 2025");
  await expect(main.getByRole("button", { name: "kompressionsfraktur" })).toHaveCount(0);
  await expect(entryMeans(page)).toBeVisible();
  await expect(entryMeans(page).locator(".label")).toHaveText("Så betyder det");
  await expect(entryMeans(page).locator("p[lang]")).toHaveText("kompressionsfraktur Ett benbrott där en ryggkota har tryckts ihop och blivit lägre.");
  await expect(entryMeans(page).locator("small")).toHaveText("Ur Paraeus ordlista · inte granskad");
  const ask = page.locator(".entry-ask");
  await expect(ask.locator(".label")).toHaveText("Fråga att ta med");
  await expect(ask.locator(".entry-question")).toHaveText(ASKED);
  await expect(ask.locator("small")).toHaveText("Från: Röntgensvar, 6 maj 2025");
  // Under it, the three steps, and still only one primary button.
  await expect(main.getByRole("heading", { level: 2, name: "Så går det till" })).toBeVisible();
  await expect(main.locator(".entry-step h3")).toHaveText(STEPS);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("entry: the question on the first screen is one the made-up record gets", async ({ page }) => {
  const errors = guardErrors(page);
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await expect(page).toHaveURL(/#\/kropp\/spine-lumbar$/);
  await page.goto("/#/fragor");
  await expect(page.getByRole("heading", { level: 1, name: "Mina frågor" })).toBeVisible();
  const suggestion = suggestionsOf(page).getByRole("listitem").filter({ hasText: "misstänkt osteoporotisk kompressionsfraktur" });
  await expect(suggestion.locator(".ask-text")).toHaveText(ASKED);
  // As seen on screen: the note's date after the title is for paper only.
  await expect(suggestion.locator(".ask-about")).toHaveText("Om ”misstänkt osteoporotisk kompressionsfraktur” · Röntgensvar", { useInnerText: true });
  expect(errors).toEqual([]);
});

test("entry: the made-up record opens on the place the line is about, whichever side the figure shows", async ({ page }) => {
  const errors = guardErrors(page);
  await expectStill(page, 0);
  // Turned to its front, the figure still sends the demo to the lower back: that is what was read.
  await page.locator(".entry-niche").click();
  await expectStill(page, 12);
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await expect(page).toHaveURL(/#\/kropp\/spine-lumbar$/);
  await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
  await settled(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByText("Det här är en påhittad journal.")).toBeInViewport();
  await expect(page.getByText("Tryck på en punkt på kroppen.", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("entry: text put in the box opens on the paste screen, ready to check", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await intakeText(page).fill(PASTED_NOTE);
  await readButton(page).click();
  await expect(page).toHaveURL(/#\/klistra-in$/);
  await expect(page.locator("main .label").first()).toHaveText("1–2 minuter");
  const found = page.getByRole("heading", { level: 2, name: "Vi hittade en anteckning. Stämmer det här?" });
  await expect(found).toBeFocused();
  await expect(page.getByLabel("Datum")).toHaveValue("2025-10-02");
  // Going back to the text shows what was put in, to change it.
  await page.getByRole("button", { name: "Ändra texten" }).click();
  await expect(page.getByLabel("Text från din anteckning")).toHaveValue(PASTED_NOTE);
  // The text is handed over once: the next visit to the paste screen starts empty.
  await page.goto("/#/");
  await page.goto("/#/klistra-in");
  await expect(page.getByLabel("Text från din anteckning")).toHaveValue("");
  // Text without a date is read too: the date is asked for, never guessed.
  await page.goto("/#/");
  await intakeText(page).fill("Kontaktorsak: Ont i ländryggen sedan en vecka.");
  await readButton(page).click();
  await expect(found).toBeFocused();
  await expect(page.getByLabel("Datum")).toHaveValue("");
  await expect(page.getByText("Datum saknas. Lägg till om du vill.", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("entry: the way to the whole record says how long it takes, in both languages", async ({ page }) => {
  for (const { language, box, name, time } of [
    { language: "sv", box: "Lägg in din journal", name: "Så får du ut hela journalen från 1177", time: "10–15 minuter" },
    { language: "en", box: "Put in your record", name: "How to get your whole record from 1177", time: "10–15 minutes" },
  ] as const) {
    await page.evaluate((value) => localStorage.setItem("paraeus-lang", value), language);
    await page.goto("/#/");
    await page.reload();
    await expect(page.getByRole("main").getByRole("textbox", { name: box })).toBeVisible();
    const way = page.getByRole("main").getByRole("link", { name, exact: true });
    await expect(way).toHaveAttribute("href", "#/hamta");
    await way.click();
    await expect(page.locator("main .label").first()).toHaveText(time);
  }
});

test("entry: the box takes a record, a saved copy and text, and keeps what it cannot read", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  const main = page.getByRole("main");
  const chips = page.locator(".intake-file");
  // Sound is kept and named, never guessed at.
  await intakeFiles(page).setInputFiles({ name: "besok.m4a", mimeType: "audio/mp4", buffer: Buffer.from([1, 2, 3]) });
  await expect(chips).toHaveText([/besok\.m4a\s*Ljud · kan inte läsas än/]);
  await expect(main.getByRole("alert")).toHaveText("Ljud kan Paraeus inte läsa än. Skriv eller klistra in texten så länge.");
  await main.getByRole("button", { name: "Ta bort besok.m4a" }).click();
  await expect(chips).toHaveCount(0);
  await expect(main.getByRole("alert")).toHaveCount(0);
  await intakeFiles(page).setInputFiles({ name: "brev.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("PK") });
  await expect(chips).toHaveText([/brev\.docx\s*Fil · okänd sort/]);
  await expect(main.getByRole("alert")).toHaveText("Paraeus känner inte igen den filen. Klistra in texten, eller lägg till en export från 1177.");
  // A text file is read into the box, ready to be read.
  await intakeFiles(page).setInputFiles({ name: "anteckning.txt", mimeType: "text/plain", buffer: Buffer.from(PASTED_NOTE) });
  await expect(intakeText(page)).toHaveValue(PASTED_NOTE);
  await expect(main.getByRole("status")).toHaveText("Texten från anteckning.txt är inläst. Kontrollera den och tryck Läs.");
  await expect(readButton(page)).toBeEnabled();
  // A file let go anywhere on the page lands in the box, and an export is read at once.
  const exported = readFileSync(join(fixtures, "victor.json"), "utf8");
  await page.locator(".entry-figure").evaluate((target, text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], "1177-journal.json", { type: "application/json" }));
    target.dispatchEvent(new DragEvent("dragenter", { dataTransfer: data, bubbles: true, cancelable: true }));
    target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
  }, exported);
  await expect(page).toHaveURL(/#\/oversikt$/);
  await expect(page.getByText("3 anteckningar är inlästa.")).toBeVisible();
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("entry: a PDF's text and a photo's text are read in the browser, from Paraeus's own files", async ({ page }) => {
  test.setTimeout(90_000);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  // The OCR engine runs in a worker; what it fetches must come from here too.
  const fetched: string[] = [];
  page.context().on("request", (request) => fetched.push(request.url()));
  const main = page.getByRole("main");
  const alert = main.getByRole("alert");

  await intakeFiles(page).setInputFiles({ name: "remiss.pdf", mimeType: "application/pdf", buffer: pdfWith(["Datum 2 oktober 2025, anteckningstyp Besöksanteckning", "Bedömning: Misstänkt artros i höger knä."]) });
  await expect(intakeText(page)).toHaveValue("Datum 2 oktober 2025, anteckningstyp Besöksanteckning\nBedömning: Misstänkt artros i höger knä.");
  await expect(main.getByRole("status")).toHaveText("Texten från remiss.pdf är inläst. Kontrollera den och tryck Läs.");
  // A scanned PDF has no text, a locked or broken one cannot be opened: each is said by name.
  await intakeFiles(page).setInputFiles({ name: "inskannad.pdf", mimeType: "application/pdf", buffer: pdfWith([]) });
  await expect(alert).toHaveText("inskannad.pdf har ingen text att läsa, den är troligen inskannad. Ta ett foto av sidorna i stället.");
  await intakeFiles(page).setInputFiles({ name: "trasig.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(alert).toHaveText("trasig.pdf gick inte att läsa. Klistra in texten i stället.");
  // A photo this browser cannot open is said so, not guessed at.
  await intakeFiles(page).setInputFiles({ name: "IMG_0412.HEIC", mimeType: "", buffer: Buffer.from([1, 2, 3]) });
  await expect(alert).toHaveText("IMG_0412.HEIC gick inte att öppna i den här webbläsaren. Spara bilden som JPEG eller ta en skärmbild av den.");

  // A photo of a note, pasted into the box as a screenshot would be, is read where it is.
  await intakeText(page).evaluate(async (field) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 220;
    const context = canvas.getContext("2d");
    if (context === null) return;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#111111";
    context.font = "44px Arial, Helvetica, sans-serif";
    context.fillText("Kontaktorsak: Värk i höger knä sedan en månad.", 40, 90);
    context.fillText("Bedömning: Misstänkt artros. Röntgen beställd.", 40, 170);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (blob === null) return;
    const data = new DataTransfer();
    data.items.add(new File([blob], "skarmbild.png", { type: "image/png" }));
    field.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(intakeText(page)).toHaveValue(/Bedömning: Misstänkt artros i höger knä\.\n\nKontaktorsak: Värk i höger knä sedan en månad\.\nBedömning: Misstänkt artros\. Röntgen beställd\./, { timeout: 60_000 });
  await expect(main.getByRole("status")).toHaveText("Texten från skarmbild.png är inläst. Kontrollera den och tryck Läs.");
  await expect(page.locator(".intake-file")).toHaveCount(0);

  // What was read goes on to be checked like pasted text.
  await readButton(page).click();
  await expect(page.getByRole("heading", { level: 2, name: /^Vi hittade (en anteckning|\d+ anteckningar)\. Stämmer det här\?$/ })).toBeVisible();
  expect(fetched.filter((url) => new URL(url).origin !== new URL(page.url()).origin && !url.startsWith("data:") && !url.startsWith("blob:"))).toEqual([]);
  expect(fetched.some((url) => /\/ocr\/[^/]+\/swe\.traineddata\.gz$/.test(url))).toBe(true);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("entry: nothing moves when the figure turns, and the plain words stand below the line", async ({ page }) => {
  for (const language of ["sv", "en"]) {
    await page.evaluate((value) => localStorage.setItem("paraeus-lang", value), language);
    await page.reload();
    await expectStill(page, 0);
    const boxes = async (): Promise<unknown[]> =>
      page.evaluate(() => ["h1", ".entry-figure", ".entry-says", ".entry-actions"].map((part) => {
        const box = document.querySelector(part)?.getBoundingClientRect();
        return [part, Math.round((box?.top ?? 0) + scrollY), Math.round(box?.left ?? 0), Math.round(box?.height ?? 0)];
      }));
    const before = await boxes();
    await page.locator(".entry-niche").click();
    await expectStill(page, 12);
    expect(await boxes(), language).toEqual(before);
    await page.locator(".entry-niche").click();
    await expectStill(page, 0);
    expect(await boxes(), language).toEqual(before);
    await expect(entryMeans(page)).toBeVisible();
    const [line, means] = await page.evaluate(() => [".entry-says", ".entry-means"].map((part) => document.querySelector(part)?.getBoundingClientRect().top ?? 0));
    expect(means ?? 0, language).toBeGreaterThan(line ?? 0);
  }
});

for (const motion of ["reduce", "no-preference"] as const) {
  test(`entry: the figure is turned by hand, motion ${motion}`, async ({ page }) => {
    const errors = guardErrors(page);
    await setMotion(page, motion);
    await page.reload();
    await expectStill(page, 0);
    await page.waitForLoadState("networkidle");
    const niche = page.locator(".entry-niche");
    await niche.scrollIntoViewIfNeeded();
    const box = await niche.boundingBox();
    if (box === null) throw new Error("The niche has no box.");
    const [middle, height] = [box.x + box.width / 2, box.y + box.height / 3];

    // A short drag lets go of a figure that has not turned far enough.
    await page.mouse.move(middle, height);
    await page.mouse.down();
    await page.mouse.move(middle - box.width * 0.2, height, { steps: 6 });
    await expect(still(page)).not.toHaveAttribute("src", /\/00-/);
    await page.mouse.up();
    await page.mouse.move(2, 2);
    await expectStill(page, 0);
    await expect.poll(() => opacityOf(page, ".entry-spot")).toBe("1");

    // A long one turns it, in whichever direction. The mark is on the lower back,
    // so it is there only while the back is.
    for (const [towards, step] of [[-1, 12], [-1, 0], [1, 12]] as const) {
      await page.mouse.move(middle, height);
      await page.mouse.down();
      await page.mouse.move(middle + towards * box.width * 0.48, height, { steps: 8 });
      await page.mouse.up();
      await page.mouse.move(2, 2);
      await expectStill(page, step);
      await expect.poll(() => opacityOf(page, ".entry-spot")).toBe(step === 0 ? "1" : "0");
      await expect.poll(() => opacityOf(page, ".entry-thread")).toBe(step === 0 ? "1" : "0");
    }

    // A press anywhere in the niche turns it too, also when the pointer leaves at once.
    await page.mouse.click(middle, height);
    await page.mouse.move(2, 2);
    await expectStill(page, 0);
    await expect.poll(() => opacityOf(page, ".entry-spot")).toBe("1");
    await expect(page.locator(".entry-says")).toHaveText(SAYS);
    expect(errors).toEqual([]);
  });
}

test("entry: the figure answers a pointer, and rests when it has gone", async ({ page }) => {
  await setMotion(page, "no-preference");
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expectStill(page, 0);
  await page.locator(".entry-niche").hover();
  await expectStill(page, 1);
  // It leans and no more: the mark stays on the lower back.
  await expect(page.locator(".entry-figure")).toHaveAttribute("data-turning", "false");
  await expect.poll(() => opacityOf(page, ".entry-spot")).toBe("1");
  await page.mouse.move(2, 2);
  await expectStill(page, 0);
});

test("entry: everything can be done from the keyboard, in the order it is read", async ({ page }) => {
  // The figure is a picture of what the line says; turning it is the buttons under it.
  await expect(page.locator(".entry-figure")).toHaveAttribute("aria-hidden", "true");
  await page.locator("main").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Framifrån" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Framifrån" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".entry")).toHaveAttribute("data-back", "false");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Bakifrån" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(intakeText(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Lägg till fil eller foto" })).toBeFocused();
  // Läs waits for text, so the next stop is the made-up record.
  await page.keyboard.press("Tab");
  await expect(page.locator("main .btn-primary")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("main").getByRole("link", { name: "Så får du ut hela journalen från 1177", exact: true })).toBeFocused();
  // With text in the box, Läs is the stop after the file button.
  await intakeText(page).fill(PASTED_NOTE);
  await page.getByRole("button", { name: "Lägg till fil eller foto" }).focus();
  await page.keyboard.press("Tab");
  await expect(readButton(page)).toBeFocused();
});

test("entry: the mark is on the bone, and its thread reaches the record's line", async ({ page }, info) => {
  await expectStill(page, 0);
  const at = await page.evaluate(() => {
    const element = (part: string): Element => document.querySelector(part) ?? document.body;
    const [cast, spot, thread, says, card] = [".entry-cast", ".entry-spot", ".entry-thread", ".entry-says", ".entry-card"].map((part) => element(part).getBoundingClientRect());
    if (cast === undefined || spot === undefined || thread === undefined || says === undefined || card === undefined) throw new Error("A part of the first screen is missing.");
    return {
      x: (spot.left + spot.width / 2 - cast.left) / cast.width,
      y: (spot.top + spot.height / 2 - cast.top) / cast.height,
      from: thread.left - spot.right,
      // The thread reaches the card the line stands in.
      to: card.left - thread.right,
      // Where the thread meets the line, from the top of the line's first row.
      into: thread.top + thread.height / 2 - says.top,
      row: Number.parseFloat(getComputedStyle(element(".entry-says")).lineHeight),
      length: thread.width,
    };
  });
  expect(Math.abs(at.x - 0.5)).toBeLessThan(0.02);
  expect(Math.abs(at.y - 0.37)).toBeLessThan(0.02);
  if (info.project.name === "desktop") {
    expect(Math.abs(at.from)).toBeLessThan(2);
    expect(Math.abs(at.to)).toBeLessThan(2);
    expect(at.into).toBeGreaterThan(at.row * 0.2);
    expect(at.into).toBeLessThan(at.row * 0.8);
  } else {
    expect(at.length).toBe(0);
  }
});

// What moves in a part of the page right now, by name, and how long the part's
// own transition is. A finished animation is no longer there to be named.
type Moving = { duration: string; running: string[] };
async function movingIn(page: Page, part: string, inside = part): Promise<Moving> {
  return page.evaluate(
    ({ own, around }) => {
      const element = document.querySelector(own);
      const container = document.querySelector(around);
      if (element === null || container === null) throw new Error(`Nothing matches ${own} in ${around}.`);
      return {
        duration: getComputedStyle(element).transitionDuration,
        running: container
          .getAnimations({ subtree: true })
          .filter((animation) => animation.playState === "running")
          .map((animation) => (animation instanceof CSSAnimation ? animation.animationName : animation instanceof CSSTransition ? animation.transitionProperty : animation.id)),
      };
    },
    { own: part, around: inside },
  );
}

// Every animation on the page has come to its end.
async function allSettled(page: Page): Promise<void> {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
}

const STILL: Moving = { duration: "0s", running: [] };

test("note: the first word opened in the tab lifts and settles, and the next one opens still", async ({ page }) => {
  const errors = guardErrors(page);
  await setMotion(page, "no-preference");
  await openOverview(page);
  await page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first().click();
  const word = page.locator(".note-sheet .record").getByRole("button", { name: "kotkropp", exact: true });
  const explanation = page.locator(".note-sheet .explain");

  await word.click();
  await expect(explanation).toBeVisible();
  // The page behind has a record of its own; the note's is the one in the sheet.
  const first = await movingIn(page, ".note-sheet .explain", ".note-sheet .record");
  expect(first.duration).toBe("0.24s");
  expect(first.running.length).toBeGreaterThan(0);
  await allSettled(page);
  await expect(word).toHaveCSS("translate", "0px -4px");
  await expect(explanation.locator("small")).toHaveText("Ur Paraeus ordlista · inte granskad");
  await expect(explanation.locator("small")).toHaveCSS("border-left-style", "solid");

  // The next word opens still, lifted at once, and the first one has settled back.
  const next = page.locator(".note-sheet .record").getByRole("button", { name: "kompressionsfraktur", exact: true });
  await next.click();
  await expect(next).toHaveAttribute("aria-expanded", "true");
  expect(await movingIn(page, ".note-sheet .explain", ".note-sheet .record")).toEqual(STILL);
  await expect(next).toHaveCSS("translate", "0px -4px");
  await expect(explanation.locator("small")).toHaveCSS("border-left-style", "solid");
  await expect(word).toHaveCSS("translate", "none");
  expect(errors).toEqual([]);
});

test("overview: after the timeline a calm card offers the next step and says where the name comes from", async ({ page, context }, info) => {
  const offOrigin = await guardNetwork(page);
  await openOverview(page);
  const card = page.getByRole("region", { name: NEXT_TITLE });
  await expect(card.getByRole("heading", { name: STORY_TITLE })).toBeVisible();
  await expect(card.getByText(STORY_TEXT, { exact: true })).toBeVisible();
  await expect(card.getByText(STORY_SIGNATURE, { exact: true })).toBeVisible();
  const [timeline, next] = await Promise.all([page.locator("ol.timeline").boundingBox(), card.boundingBox()]);
  expect(timeline !== null && next !== null && next.y > timeline.y + timeline.height).toBe(true);

  const copyLink = card.getByRole("button", { name: NEXT_COPY, exact: true });
  const importLink = card.getByRole("link", { name: NEXT_IMPORT, exact: true });
  if (info.project.name === "mobile") {
    await expect(copyLink).toBeVisible();
    await expect(importLink).toBeHidden();
    const origin = new URL(page.url()).origin;
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await copyLink.click();
    await expect(card.getByText("Länken är kopierad.", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${origin}/`);
  } else {
    await expect(importLink).toBeVisible();
    await expect(copyLink).toBeHidden();
    await expect(importLink).toHaveAttribute("href", "#/hamta");
  }
  expect(offOrigin).toEqual([]);
});

const noteSheet = (page: Page): Locator => page.locator("dialog.note-sheet");
const navLink = (page: Page, href: string): Locator => page.locator(`header nav a[href="${href}"]`);
const noteIdIn = async (link: Locator): Promise<string> => {
  const href = (await link.getAttribute("href")) ?? "";
  const id = /anteckning\/([0-9a-f]{16})$/.exec(href)?.[1];
  if (id === undefined) throw new Error(`No note id in ${href}`);
  return id;
};

test("note sheet: opening from Kroppen and closing keeps the place and the scroll", async ({ page }) => {
  const errors = guardErrors(page);
  await openBody(page);
  await page.goto("/#/kropp/hip-left");
  await expect(slotButton(page, "hip-left")).toHaveAttribute("aria-expanded", "true");
  await settled(page);
  const link = slotOf(page, "hip-left").locator(".atlas-note a").first();
  await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
  // The scroll at the moment of the press: on a phone the figure stays on top,
  // and the press may first bring a covered link into view.
  await page.evaluate(() => {
    document.addEventListener("click", () => document.documentElement.setAttribute("data-press-y", String(window.scrollY)), { capture: true, once: true });
  });
  await link.click();
  await expect(noteSheet(page)).toBeVisible();
  const scrolled = Number(await page.locator("html").getAttribute("data-press-y"));
  expect(scrolled).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
  await expect(page).toHaveURL(/#\/kropp\/hip-left\/anteckning\/[0-9a-f]{16}$/);
  await expect(navLink(page, "#/kropp")).toHaveAttribute("aria-current", "page");
  await expect(noteSheet(page).getByRole("heading", { level: 1 })).toBeVisible();

  await noteSheet(page).getByRole("button", { name: "← Kroppen" }).click();
  await expect(page).toHaveURL(/#\/kropp\/hip-left$/);
  await expect(noteSheet(page)).toHaveCount(0);
  await expect(slotButton(page, "hip-left")).toHaveAttribute("aria-expanded", "true");
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrolled)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test("note sheet: Escape and the browser's Back both close it", async ({ page }) => {
  const errors = guardErrors(page);
  await openOverview(page);
  const link = page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first();
  await link.click();
  await expect(noteSheet(page)).toBeVisible();
  await expect(page).toHaveURL(/#\/oversikt\/anteckning\/[0-9a-f]{16}$/);
  await expect(noteSheet(page).getByRole("button", { name: "← Översikt" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(noteSheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/oversikt$/);
  await expect(link).toBeFocused();

  await link.click();
  await expect(noteSheet(page)).toBeVisible();
  await page.goBack();
  await expect(noteSheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/oversikt$/);
  await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("note sheet: an old note address opens over Översikt and closes to it", async ({ page }) => {
  await openOverview(page);
  const id = await noteIdIn(page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first());
  await page.goto(`/#/anteckning/${id}`);
  await expect(noteSheet(page)).toBeVisible();
  await expect(noteSheet(page).getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
  await noteSheet(page).getByRole("button", { name: "← Översikt" }).click();
  await expect(noteSheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/oversikt$/);
});

test("note sheet: a sheet address typed into a new tab waits for the record, and an unknown id says so", async ({ page, context }) => {
  await importMadeUp(page, LONG_RECORD.slice(0, 2));
  const id = await noteIdIn(page.locator('main a[href*="/anteckning/"]').first());

  const other = await context.newPage();
  const errors = guardErrors(other);
  await other.goto(`/#/kropp/hip-left/anteckning/${id}`);
  await expect(noteSheet(other)).toBeVisible();
  await expect(noteSheet(other).getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
  await expect(other.getByRole("heading", { level: 1, name: "Var journalen nämner kroppen" })).toBeAttached();
  await expect(navLink(other, "#/kropp")).toHaveAttribute("aria-current", "page");

  await other.goto("/#/kropp/hip-left/anteckning/0000000000000000");
  await expect(noteSheet(other)).toBeVisible();
  await expect(noteSheet(other).getByText("Anteckningen saknas.")).toBeVisible();
  await noteSheet(other).getByRole("button", { name: "← Kroppen" }).click();
  await expect(noteSheet(other)).toHaveCount(0);
  await expect(other).toHaveURL(/#\/kropp\/hip-left$/);
  expect(errors).toEqual([]);
  await other.close();
});

// The distinct sizes of the text a person can see inside an element.
const textSizes = (within: Locator): Promise<string[]> =>
  within.evaluate((root) => {
    const sizes = new Set<string>();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent === null || (node.textContent ?? "").trim() === "" || parent.closest(".visually-hidden") !== null) continue;
      if (parent.getClientRects().length === 0 || getComputedStyle(parent).visibility === "hidden") continue;
      sizes.add(getComputedStyle(parent).fontSize);
    }
    return [...sizes];
  });

async function openRontgen(page: Page): Promise<Locator> {
  await openOverview(page);
  await page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first().click();
  await expect(noteSheet(page).getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
  return noteSheet(page);
}

const COPY_LINK = "Kopiera texten till en annan AI";

test("note sheet: the record, the AI box, questions, place, and a quiet copy link, in that order", async ({ page }) => {
  const errors = guardErrors(page);
  const note = await openRontgen(page);
  await expect(note.locator(".note-meta")).toHaveText("6 maj 2025 · Röntgenavdelningen");
  const parts = [
    note.getByRole("button", { name: "← Översikt" }),
    note.locator(".note-meta"),
    note.getByRole("heading", { level: 1 }),
    note.locator(".record"),
    note.locator(".note-hint"),
    note.locator(".ai-box"),
    note.getByRole("heading", { level: 2, name: /^Frågor? att ta med$/ }),
    note.locator(".place-row").first(),
    note.getByRole("button", { name: COPY_LINK, exact: true }),
  ];
  const tops: number[] = [];
  for (const part of parts) {
    await expect(part).toBeVisible();
    tops.push((await part.boundingBox())?.y ?? -1);
  }
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  await expect(note.locator(".note-hint")).toHaveText("Tryck på ett understruket ord.");

  // The legend, the next step and the unexplained words have left the note.
  await expect(note.locator(".legend")).toHaveCount(0);
  await expect(note.locator(".next-step")).toHaveCount(0);
  await expect(note.getByRole("heading", { name: "Ord vi inte kan förklara än" })).toHaveCount(0);
  await expect(note.getByText("Hjälpte det här dig att förstå?")).toHaveCount(0);

  // The box counts what the glossary explains, once per word.
  const words = (await note.locator(".record button.term").allInnerTexts()).map((word) => word.replace(/\s*\(.*\)$/, "").toLowerCase());
  const known = new Set(words).size;
  expect(known).toBeGreaterThan(0);
  await expect(note.locator(".ai-box-line")).toHaveText(`Alla ${known} svåra ord har en förklaring.`);

  // The place leads to the body, and the copy link is a quiet link, not a button.
  await expect(note.locator(".place-row").first()).toHaveText(/^Ländryggen · på kroppen/);
  await expect(note.locator(".place-row").first()).toHaveAttribute("href", "#/kropp/spine-lumbar");
  await expect(note.getByRole("button", { name: COPY_LINK, exact: true })).not.toHaveClass(/\bbtn\b/);

  // Title, record, body and small: four sizes and no more.
  const sizes = await textSizes(note);
  expect(sizes.length, sizes.join(", ")).toBeLessThanOrEqual(4);
  expect(errors).toEqual([]);
});

test("note sheet: the question rows and the place row share one rule, with no empty band between", async ({ page }) => {
  const note = await openRontgen(page);
  const lastAsk = note.locator(".ask-row").last();
  const place = note.locator(".place-row").first();
  await place.scrollIntoViewIfNeeded();
  const ask = await lastAsk.boundingBox();
  const row = await place.boundingBox();
  if (ask === null || row === null) throw new Error("the question row or the place row has no box");
  expect(Math.abs(row.y - (ask.y + ask.height))).toBeLessThanOrEqual(1);
  expect(await place.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("0px");
});

const TWO_HEDGES: MadeUpNote = { title: "Besöksanteckning", date: "2025-11-04", author: "Eva Lind, leg. läkare", body: "Misstänkt artros i höger knä. Sannolikt liten ledvätska." };

test("note sheet: two questions with the same ask are told apart by what they are about", async ({ page }) => {
  const errors = guardErrors(page);
  await importMadeUp(page, [TWO_HEDGES]);
  await page.locator('main a[href*="/anteckning/"]').first().click();
  const note = noteSheet(page);
  await expect(note.getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
  const toggles = note.locator("button.ask-toggle");
  await expect(toggles).toHaveCount(2);
  await expect(toggles.nth(0)).toHaveAccessibleDescription(/artros/);
  await expect(toggles.nth(1)).toHaveAccessibleDescription(/ledvätska/);
  await toggles.nth(0).click();
  await toggles.nth(1).click();
  await expect(toggles.nth(1)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(noteSheet(page)).toHaveCount(0);

  await openMyQuestions(page);
  const removes = myList(page).getByRole("button", { name: /^Ta bort: / });
  await expect(removes).toHaveCount(2);
  await expect(removes.nth(0)).toHaveAccessibleName(/artros/);
  await expect(removes.nth(1)).toHaveAccessibleName(/ledvätska/);
  expect(errors).toEqual([]);
});

test("note sheet: + Mina frågor adds and removes, and stays chosen when the note opens again", async ({ page }) => {
  const errors = guardErrors(page);
  const note = await openRontgen(page);
  const add = note.getByRole("button", { name: "+ Mina frågor" }).first();
  await expect(add).toHaveAttribute("aria-pressed", "false");
  await add.click();
  const added = note.getByRole("button", { name: "✓ I mina frågor" });
  await expect(added).toHaveCount(1);
  await expect(added).toHaveAttribute("aria-pressed", "true");

  await note.getByRole("button", { name: "← Översikt" }).click();
  await expect(noteSheet(page)).toHaveCount(0);
  await page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first().click();
  await expect(noteSheet(page).getByRole("button", { name: "✓ I mina frågor" })).toHaveCount(1);

  await noteSheet(page).getByRole("button", { name: "✓ I mina frågor" }).click();
  await expect(noteSheet(page).getByRole("button", { name: "✓ I mina frågor" })).toHaveCount(0);
  await expect(noteSheet(page).getByRole("button", { name: "+ Mina frågor" }).first()).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("note sheet: Back after the place row reopens the note, and closing then goes to the page behind", async ({ page }) => {
  const errors = guardErrors(page);
  await openOverview(page);
  // Read from well down Översikt, so its place is worth keeping.
  const link = page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first();
  await link.evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 300));
  const behind = await page.evaluate(() => window.scrollY);
  expect(behind).toBeGreaterThan(100);
  await link.click();
  const note = noteSheet(page);
  await expect(note.getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
  await note.locator(".place-row").first().click();
  await expect(page).toHaveURL(/#\/kropp\/spine-lumbar$/);
  await expect(noteSheet(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Var journalen nämner kroppen" })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/#\/oversikt\/anteckning\/[0-9a-f]{16}$/);
  await expect(noteSheet(page).getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
  await noteSheet(page).getByRole("button", { name: "← Översikt" }).click();
  await expect(noteSheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/oversikt$/);
  await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
  // And where it was: closing lands on the place the note was opened from.
  await page.waitForTimeout(300);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - behind)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

for (const size of [
  { width: 375, height: 667 },
  { width: 667, height: 375 },
]) {
  test(`note sheet: a long note scrolls inside the sheet on a short phone and its last row is reachable (${size.width}×${size.height})`, async ({ page }) => {
    const errors = guardErrors(page);
    const body = Array.from({ length: 12 }, () => "Ont i huvudet. Ont i bröstryggen. Ont i höger axel. Ont i vänster axel. Ont i magen. Ont i ländryggen. Ont i vänster höft. Ont i höger knä.").join("\n");
    await importMadeUp(page, [{ title: "Lång anteckning", date: "2024-06-15", author: "Eva Lind, leg. läkare", body }]);
    await page.setViewportSize(size);
    await page.locator('main a[href*="/anteckning/"]').first().click();
    const note = noteSheet(page);
    await expect(note.getByRole("heading", { level: 1, name: "Lång anteckning" })).toBeVisible();
    const pageScroll = await page.evaluate(() => window.scrollY);

    const last = note.getByRole("button", { name: COPY_LINK, exact: true });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    // The sheet scrolled itself, and the page behind stayed where it was.
    expect(await note.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
    // Nothing lies over the link where a finger would press it.
    const box = await last.boundingBox();
    if (box === null) throw new Error("The copy link has no box.");
    const onTop = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.textContent ?? "", { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(onTop).toBe(COPY_LINK);
    await last.click();
    await expect(page.getByRole("dialog", { name: "Kopiera till din egen AI" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test(`note sheet: the way back stays in view while a long note scrolls (${size.width}×${size.height})`, async ({ page }) => {
    const errors = guardErrors(page);
    const body = Array.from({ length: 12 }, () => "Ont i huvudet. Ont i bröstryggen. Ont i höger axel. Ont i vänster axel. Ont i magen. Ont i ländryggen. Ont i vänster höft. Ont i höger knä.").join("\n");
    await importMadeUp(page, [{ title: "Lång anteckning", date: "2024-06-15", author: "Eva Lind, leg. läkare", body }]);
    await page.setViewportSize(size);
    await page.locator('main a[href*="/anteckning/"]').first().click();
    const note = noteSheet(page);
    await expect(note.getByRole("heading", { level: 1, name: "Lång anteckning" })).toBeVisible();
    await note.getByRole("button", { name: COPY_LINK, exact: true }).scrollIntoViewIfNeeded();
    expect(await note.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

    // The title went by, the back button did not.
    await expect(note.getByRole("heading", { level: 1, name: "Lång anteckning" })).not.toBeInViewport();
    const back = note.locator(".note-sheet-back");
    await expect(back).toBeInViewport();
    const box = await back.boundingBox();
    if (box === null) throw new Error("The back button has no box.");
    const onTop = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("button")?.className ?? "", { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(onTop).toBe("note-sheet-back");
    await back.click();
    await expect(noteSheet(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("note sheet: the wheel over the dimmed page leaves the page behind where it was", async ({ page }) => {
  const errors = guardErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRontgen(page);
  const behind = await page.evaluate(() => window.scrollY);
  // The page could move this far, so staying put is the sheet's doing.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight - window.scrollY)).toBeGreaterThan(600);
  await page.mouse.move(200, 450);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY)).toBe(behind);
  expect(errors).toEqual([]);
});

const MY_EMPTY = "Inga frågor än. Lägg till förslag nedan eller skriv en egen.";
const OWN_QUESTION = "Hur länge ska jag ta kalktabletterna?";
const myList = (page: Page): Locator => page.getByRole("main").locator(".my-questions");
const suggestionsOf = (page: Page): Locator => page.getByRole("main").getByRole("region", { name: /^Förslag från journalen \(\d+\)$/ });
const ownField = (page: Page): Locator => page.getByRole("main").getByPlaceholder("Skriv en egen fråga");

async function openMyQuestions(page: Page): Promise<void> {
  await navLink(page, "#/fragor").click();
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Mina frågor" })).toBeVisible();
}

test("questions: your list, your own question, suggestions and print", async ({ page }) => {
  const errors = guardErrors(page);
  await openOverview(page);
  await openMyQuestions(page);
  const main = page.getByRole("main");
  await expect(navLink(page, "#/fragor")).toHaveAttribute("aria-current", "page");
  await expect(main.getByText("Ta med dem till vården. Visa listan på mobilen eller skriv ut den.", { exact: true })).toBeVisible();

  // Nothing is chosen for you.
  await expect(myList(page).getByText(MY_EMPTY, { exact: true })).toBeVisible();
  const print = main.getByRole("button", { name: "Skriv ut", exact: true });
  await expect(print).toBeDisabled();
  const suggestions = suggestionsOf(page);
  const total = await suggestions.getByRole("listitem").count();
  expect(total).toBeGreaterThan(1);
  await expect(suggestions.getByRole("heading", { level: 2 })).toHaveText(`Förslag från journalen (${total})`);

  // A suggestion moves to the list and back.
  const first = suggestions.getByRole("listitem").first();
  const ask = await first.locator(".ask-text").innerText();
  await first.getByRole("button", { name: "+ Lägg till" }).click();
  await expect(myList(page).getByRole("listitem")).toHaveCount(1);
  await expect(myList(page).locator(".ask-text")).toHaveText([ask]);
  await expect(suggestions.getByRole("heading", { level: 2 })).toHaveText(`Förslag från journalen (${total - 1})`);
  await expect(print).toBeEnabled();
  // The button pressed is gone from the suggestions, so the focus goes on to
  // the next suggestion instead of falling to the top of the page.
  await expect(suggestions.getByRole("button", { name: "+ Lägg till" }).first()).toBeFocused();
  await myList(page).getByRole("button", { name: "Ta bort" }).click();
  await expect(myList(page).getByText(MY_EMPTY, { exact: true })).toBeVisible();
  // With the list empty, the focus goes to the own-question field.
  await expect(ownField(page)).toBeFocused();
  await expect(suggestions.getByRole("listitem")).toHaveCount(total);

  // Your own question joins the list, and the field is ready for the next.
  await ownField(page).fill(OWN_QUESTION);
  await main.getByRole("button", { name: "Lägg till", exact: true }).click();
  await expect(myList(page).locator(".ask-text")).toHaveText([OWN_QUESTION]);
  await expect(ownField(page)).toHaveValue("");
  await suggestions.getByRole("button", { name: "+ Lägg till" }).first().click();
  await expect(myList(page).getByRole("listitem")).toHaveCount(2);

  // On paper: the list, the date and where the questions come from. Nothing else.
  await page.emulateMedia({ media: "print" });
  await expect(main.getByRole("heading", { name: /^Mina frågor till besöket · / })).toBeVisible();
  await expect(myList(page).locator(".ask-text")).toHaveCount(2);
  await expect(suggestions).toBeHidden();
  await expect(ownField(page)).toBeHidden();
  await expect(print).toBeHidden();
  await expect(myList(page).getByRole("button", { name: "Ta bort" }).first()).toBeHidden();
  await expect(main.getByText("Frågorna är skapade av Paraeus ur journaltexten, inte av vården.", { exact: true })).toBeVisible();
  // Titles repeat in a record, so on paper the note's date says which one.
  const fromNote = myList(page).locator(".ask-about").first();
  await expect(fromNote).toHaveText(/ · [A-ZÅÄÖ][a-zåäö]+, \d{1,2} [a-zåäö]+ \d{4}$/, { useInnerText: true });
  await page.emulateMedia({ media: "screen" });
  await expect(fromNote).not.toHaveText(/\d{4}$/, { useInnerText: true });
  expect(errors).toEqual([]);
});

test("questions: on a phone the own question field and Lägg till sit on one line", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openOverview(page);
  await openMyQuestions(page);
  const field = await ownField(page).boundingBox();
  const add = await page.getByRole("main").getByRole("button", { name: "Lägg till", exact: true }).boundingBox();
  if (field === null || add === null) throw new Error("the field or the button has no box");
  expect(Math.abs(add.y + add.height / 2 - (field.y + field.height / 2))).toBeLessThanOrEqual(2);
  expect(add.x).toBeGreaterThanOrEqual(field.x + field.width);
});

test("questions: a note link opens the note over Mina frågor and closes back to it", async ({ page }) => {
  const errors = guardErrors(page);
  await openOverview(page);
  // Chosen in the note, it is on the list.
  await page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first().click();
  // The ask itself, without the hidden words on what it is about.
  const askInNote = await noteSheet(page).locator(".ask-row").first().locator("span").first().evaluate((element) => element.firstChild?.textContent ?? "");
  await noteSheet(page).getByRole("button", { name: "+ Mina frågor" }).first().click();
  await noteSheet(page).getByRole("button", { name: "← Översikt" }).click();
  await openMyQuestions(page);
  const chosen = myList(page).getByRole("listitem");
  await expect(chosen.locator(".ask-text")).toHaveText([askInNote]);
  await expect(chosen.locator(".ask-about")).toHaveText(/^Om ”.+” · Röntgensvar$/, { useInnerText: true });

  await chosen.getByRole("link", { name: "Röntgensvar" }).click();
  await expect(page).toHaveURL(/#\/fragor\/anteckning\/[0-9a-f]{16}$/);
  await expect(noteSheet(page).getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
  await expect(navLink(page, "#/fragor")).toHaveAttribute("aria-current", "page");
  await expect(noteSheet(page).getByRole("button", { name: "✓ I mina frågor" })).toHaveCount(1);
  await noteSheet(page).getByRole("button", { name: "← Mina frågor" }).click();
  await expect(noteSheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/fragor$/);
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Mina frågor" })).toBeVisible();
  expect(errors).toEqual([]);
});

// Made up, with a word that gives a question. Never real data.
const ASKING_NOTE: MadeUpNote = { title: "Besöksanteckning", date: "2025-10-02", author: "Eva Lind, leg. läkare", body: "Misstänkt artros i höger knä. Röntgen beställd." };

test("questions: chosen questions survive a reload of your own record, and Radera allt removes them", async ({ page }) => {
  const errors = guardErrors(page);
  await importMadeUp(page, [ASKING_NOTE]);
  await openMyQuestions(page);
  await suggestionsOf(page).getByRole("button", { name: "+ Lägg till" }).first().click();
  await ownField(page).fill(OWN_QUESTION);
  await page.getByRole("main").getByRole("button", { name: "Lägg till", exact: true }).click();
  await expect(myList(page).getByRole("listitem")).toHaveCount(2);

  await page.reload();
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Mina frågor" })).toBeVisible();
  await expect(myList(page).getByRole("listitem")).toHaveCount(2);
  await expect(myList(page).locator(".ask-text").last()).toHaveText(OWN_QUESTION);

  await page.goto("/#/om");
  await page.getByRole("button", { name: "Radera allt i den här webbläsaren" }).click();
  await page.getByRole("button", { name: "Ja, radera allt" }).click();
  await expect(page.getByText("Din journal är raderad från den här webbläsaren.")).toBeVisible();
  await importMadeUp(page, [ASKING_NOTE]);
  await openMyQuestions(page);
  await expect(myList(page).getByText(MY_EMPTY, { exact: true })).toBeVisible();
  await page.reload();
  await expect(myList(page).getByText(MY_EMPTY, { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("questions: the demo's questions never show in your own list", async ({ page }) => {
  const errors = guardErrors(page);
  await openOverview(page);
  await openMyQuestions(page);
  await suggestionsOf(page).getByRole("button", { name: "+ Lägg till" }).first().click();
  await ownField(page).fill(OWN_QUESTION);
  await page.getByRole("main").getByRole("button", { name: "Lägg till", exact: true }).click();
  await expect(myList(page).getByRole("listitem")).toHaveCount(2);

  await page.getByRole("button", { name: "Lämna demon" }).click();
  await importMadeUp(page, [ASKING_NOTE]);
  await openMyQuestions(page);
  await expect(myList(page).getByText(MY_EMPTY, { exact: true })).toBeVisible();
  await page.reload();
  await expect(myList(page).getByText(MY_EMPTY, { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("about: Om starts with what Paraeus never does, and says where the record is only what is true here", async ({ page }) => {
  await page.goto("/#/om");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Om Paraeus" })).toBeVisible();
  const never = main.getByText("Paraeus ställer aldrig diagnoser och räknar inte ut risker.", { exact: true });
  await expect(never).toBeVisible();
  const [first, where] = await Promise.all([never.boundingBox(), main.getByRole("heading", { name: "Var din data finns" }).boundingBox()]);
  expect(first !== null && where !== null && first.y < where.y).toBe(true);
  await expect(main.getByText("Stäng av wifi och prova: inget skickas.", { exact: true })).toBeVisible();
  await expect(page.locator("#berget")).toHaveCount(0);
  // The licence line says the code will become open source; nothing may say it is now.
  await expect(main).toContainText("Koden: öppen källkod under AGPL-3.0.");
  await expect(main).not.toContainText("är öppen källkod");
  await expect(main).not.toContainText("koden är öppen");
});

test("entry: the made-up record's bar does not follow on a phone, and a person's own does", async ({ page }, info) => {
  const followed = (): Promise<boolean> => page.evaluate(() => getComputedStyle(document.querySelector(".savebar") ?? document.body).position === "sticky");
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await expect(page.getByText("Påhittad journal, sparas inte")).toBeVisible();
  expect(await followed()).toBe(info.project.name === "desktop");
  await page.getByRole("button", { name: "Lämna demon" }).click();
  await importMadeUp(page, LONG_RECORD);
  expect(await followed()).toBe(true);
});

test("import: both exports, a repeat import adds nothing, and it survives a reload", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  await page.goto("/#/hamta");
  await expect(page.getByRole("heading", { level: 1, name: "Hämta hela journalen" })).toBeVisible();
  await shot(page, info, "07-hamta");

  await page.locator('input[type="file"]').setInputFiles(join(fixtures, "victor.json"));
  await expect(page).toHaveURL(/#\/oversikt$/);
  await expect(page.getByText("3 anteckningar är inlästa.")).toBeVisible();

  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles(join(fixtures, "victor.json"));
  await expect(page.getByText("0 nya anteckningar lades till. 3 anteckningar fanns redan.")).toBeVisible();

  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles(join(fixtures, "hisham.json"));
  await expect(page.getByText("1 ny anteckning lades till. 1 anteckning fanns redan.")).toBeVisible();
  await shot(page, info, "08-oversikt-egen");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
  await expect(page.getByText(/Sparat i den här webbläsaren/)).toBeVisible();
  expect(offOrigin).toEqual([]);
});

test("import: a PDF and a foreign file get calm, specific messages", async ({ page }) => {
  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles({ name: "journal.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByText("Det här är en PDF.")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "annat.json", mimeType: "application/json", buffer: Buffer.from('{"hello": 1}') });
  await expect(page.getByText("Filen ser inte ut som en export från 1177.")).toBeVisible();
});

test("paste: one note, confirm, and land on that note", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  await page.goto("/#/klistra-in");
  await expect(page.getByRole("heading", { level: 1, name: "Klistra in en anteckning" })).toBeVisible();
  await page.getByLabel("Text från din anteckning").fill(PASTED_NOTE);
  await shot(page, info, "09-klistra-in");
  await page.getByRole("button", { name: "Läs anteckningen" }).click();
  await expect(page.getByText("Vi hittade en anteckning. Stämmer det här?")).toBeVisible();
  await shot(page, info, "10-klistra-in-bekrafta");
  await page.getByRole("button", { name: "Spara och visa" }).click();
  await expect(page).toHaveURL(/#\/anteckning\/[0-9a-f]{16}$/);
  // The note lies over Översikt, which lists the same date.
  const sheet = noteSheet(page);
  await expect(sheet.getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
  await expect(sheet.getByText("2 oktober 2025")).toBeVisible();
  // An uncertain word is marked and opens its own explanation.
  const uncertain = sheet.locator("button.term-careful", { hasText: "Misstänkt" });
  await expect(uncertain).toBeVisible();
  await uncertain.click();
  await expect(sheet.getByText("som inte är fastställt")).toBeVisible();
  await shot(page, info, "11-inklistrad-anteckning");
  expect(offOrigin).toEqual([]);
});

// The build without PARAEUS_BUILD=local has no way to a model: no switch, no
// marks, and a CSP that lets the page reach its own origin only.
test("local model: the normal build has no switch and reaches only itself", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  const modelPort: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).port === "8099") modelPort.push(request.url());
  });
  await intakeText(page).fill(PASTED_NOTE);
  await readButton(page).click();
  await page.getByRole("button", { name: "Spara och visa" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
  const uncertain = page.locator("button.term-careful", { hasText: "Misstänkt" });
  await expect(uncertain).toBeVisible();
  await expect(page.getByRole("button", { name: "Läs med AI på den här datorn" })).toHaveCount(0);
  await expect(page.locator(".test-band")).toHaveCount(0);
  await expect(page.getByText("Testversion för granskning")).toHaveCount(0);
  await uncertain.click();
  await expect(page.getByText("som inte är fastställt")).toBeVisible();
  await expect(page.getByRole("group", { name: "Stämmer förklaringen?" })).toHaveCount(0);

  const policy = (await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content")) ?? "";
  const connect = policy
    .split(";")
    .map((directive) => directive.trim())
    .filter((directive) => directive.startsWith("connect-src"));
  expect(connect).toEqual(["connect-src 'self'"]);
  expect(modelPort).toEqual([]);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("zip: download, delete everything, open the zip again", async ({ page }) => {
  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles(join(fixtures, "victor.json"));
  await expect(page.getByText("3 anteckningar är inlästa.")).toBeVisible();

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Spara en kopia (zip)" }).click();
  const download = await downloading;
  const zipPath = await download.path();
  expect(download.suggestedFilename()).toMatch(/^paraeus-\d{4}-\d{2}-\d{2}\.zip$/);

  await page.goto("/#/om");
  await page.getByRole("button", { name: "Radera allt i den här webbläsaren" }).click();
  await page.getByRole("button", { name: "Ja, radera allt" }).click();
  await expect(page.getByText("Din journal är raderad från den här webbläsaren.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prova med en påhittad journal" })).toBeVisible();

  await intakeFiles(page).setInputFiles({ name: "paraeus.zip", mimeType: "application/zip", buffer: readFileSync(zipPath) });
  await expect(page.getByText("Din sparade kopia är öppnad.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
});

test("zip: a copy of the demo is refused as your own record", async ({ page }) => {
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Spara en kopia (zip)" }).click();
  const zipPath = await (await downloading).path();
  await page.getByRole("button", { name: "Lämna demon" }).click();
  await intakeFiles(page).setInputFiles({ name: "paraeus-demo.zip", mimeType: "application/zip", buffer: readFileSync(zipPath) });
  await expect(page.getByText("Det här är en kopia av den påhittade journalen.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prova med en påhittad journal" })).toBeVisible();
});

test("zip: an older copy adds to the record and loses nothing newer", async ({ page }) => {
  const noteCount = page.locator(".section-title", { has: page.getByRole("heading", { name: "Alla anteckningar" }) }).locator("span.muted");
  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles(join(fixtures, "victor.json"));
  await expect(page.getByText("3 anteckningar är inlästa.")).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Spara en kopia (zip)" }).click();
  const olderZip = readFileSync(await (await downloading).path());

  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles(join(fixtures, "hisham.json"));
  await expect(page.getByText(/lades till\./)).toBeVisible();
  const before = await noteCount.textContent();

  await page.goto("/#/hamta");
  await page.locator('input[type="file"]').setInputFiles({ name: "paraeus-older.zip", mimeType: "application/zip", buffer: olderZip });
  await expect(page.getByText(/Kopian är öppnad\. 0 nya anteckningar lades till/)).toBeVisible();
  await expect(noteCount).toHaveText(before ?? "");
  await page.reload();
  await expect(noteCount).toHaveText(before ?? "");
});

test("offline: after one visit the app and the demo work without a network", async ({ page, context }) => {
  // The promise on the welcome screen: turn off wifi and Paraeus still works.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // A file is not an app page: the licence texts open as text, also offline.
  await page.goto("/THIRD-PARTY-LICENSES.txt");
  await expect(page.locator("body")).toContainText("Paraeus bundles the following open source packages.");
  await page.goto("/");
  await context.setOffline(true);
  await page.goto("/THIRD-PARTY-LICENSES.txt");
  await expect(page.locator("body")).toContainText("Paraeus bundles the following open source packages.");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Du får läsa din journal. Nu kan du förstå den.");
  // The figure is a file like any other, and turns without a network too.
  await expectStill(page, 0);
  await page.locator(".entry-niche").click();
  await expectStill(page, 12);
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await page.getByRole("link", { name: "Översikt", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
  await context.setOffline(false);
});

test("offline: after one visit to the first screen the body screen draws the 3D body", async ({ page, browser }, info) => {
  await needs3d(page);
  // A browser of its own, because every flow starts by loading the app twice, and
  // a file that is loaded through the service worker is saved by that as well.
  const context = await browser.newContext();
  const first = await context.newPage();
  const firstOffOrigin = await guardNetwork(first);
  const firstErrors = guardErrors(first);
  await first.goto("/");
  await expect(first.getByRole("heading", { level: 1 })).toContainText("Du får läsa din journal. Nu kan du förstå den.");
  // The worker saves everything before it takes over, and it takes the next page
  // that is opened. This one is never its own, and is not loaded again.
  await first.evaluate(async () => {
    const { active } = await navigator.serviceWorker.ready;
    await new Promise<void>((done) => {
      const check = (): void => {
        if (active?.state === "activated") done();
      };
      active?.addEventListener("statechange", check);
      check();
    });
  });
  expect(await first.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  await first.close();

  await context.setOffline(true);
  const again = await context.newPage();
  const offOrigin = await guardNetwork(again);
  const errors = guardErrors(again);
  await again.goto("/");
  await expect(again.getByRole("heading", { level: 1 })).toContainText("Du får läsa din journal. Nu kan du förstå den.");
  await openBody(again);
  await expect(again.locator(".atlas-slot")).toHaveCount(5);
  await expect3d(again);
  await expect(sideButton(again, "Framifrån")).toHaveAttribute("aria-pressed", "true");
  if (info.project.name === "desktop") await expectThreadsInsideFigure(again, 6);
  await context.close();
  expect([...firstErrors, ...errors]).toEqual([]);
  expect([...firstOffOrigin, ...offOrigin]).toEqual([]);
});

test("overview: the body card leads to the body screen", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await openOverview(page);
  const card = page.getByRole("region", { name: "Var i kroppen" });
  const rows = card.getByRole("list", { name: "Var i kroppen" }).getByRole("link");
  const places = [
    { name: "Huvudet", count: "1", words: "1 anteckning", address: "#/kropp/head" },
    { name: "Ländryggen", count: "2", words: "2 anteckningar", address: "#/kropp/spine-lumbar" },
    { name: "Vänster höft", count: "2", words: "2 anteckningar", address: "#/kropp/hip-left" },
    { name: "Höger ben", count: "1", words: "1 anteckning", address: "#/kropp/leg-right" },
    { name: "Benen", count: "1", words: "1 anteckning", address: "#/kropp/leg" },
  ];
  // What is seen: the place and a number, from head to feet.
  await expect(rows).toHaveCount(places.length);
  await expect(rows.locator("> span:first-child")).toHaveText(places.map(({ name }) => name));
  await expect(rows.locator(".count > [aria-hidden]")).toHaveText(places.map(({ count }) => count));
  // What is heard: the place and the number of notes, once each.
  for (const [at, { name, words, address }] of places.entries()) {
    await expect(rows.nth(at)).toHaveAccessibleName(`${name} ${words}`);
    await expect(rows.nth(at)).toHaveAttribute("href", address);
    expect((await rows.nth(at).boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  // Only a summary: nothing to choose here, and no second body.
  await expect(bodyButton(page)).toHaveCount(0);
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(card.locator("[data-place]")).toHaveCount(6);
  await expect(card.getByText("En ring betyder att platsen sitter på ryggsidan.")).toBeVisible();

  await rows.filter({ hasText: "Ländryggen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Var journalen nämner kroppen" })).toBeVisible();
  await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
  await expect(openSlots(page)).toHaveCount(1);
  await expect(slotButton(page, "spine-lumbar")).toBeInViewport();

  await page.goBack();
  await card.getByRole("link", { name: "Se hela kroppen", exact: true }).click();
  await expect(page).toHaveURL(/#\/kropp$/);
  await expect(page.locator(".atlas-slot")).toHaveCount(5);
  await expect(openSlots(page)).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("overview: the names in the body card keep clear of their counts", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  // Every place there is, so that the longest name in each language is there.
  const notes = Array.from({ length: 120 }, (_, number): MadeUpNote => ({
    title: "Besöksanteckning",
    date: `2024-${String((number % 12) + 1).padStart(2, "0")}-15`,
    author: "Eva Lind, leg. läkare",
    body: `Ont i huvudet. Ont i halsen. Ont i bröstkorgen. Ont i bröstryggen. Ont i höger axel. Ont i armen. Ont i vänster axel. Ont i magen. Ont i underlivet. Ont i ländryggen. Ont i höger höft. Ont i höften. Ont i vänster höft. Ont i höger knä. Ont i knäna. Ont i vänster knä. Besök ${number + 1}.`,
  }));
  const card = page.getByRole("region", { name: /^(Var i kroppen|Where in the body)$/ });
  // From where the letters of a name end, not its box, to where the count begins.
  const rows = (): Promise<{ name: string; gap: number; height: number; outside: number }[]> =>
    card.evaluate((section) => {
      const { left, right } = section.getBoundingClientRect();
      return [...section.querySelectorAll(".region-list a")].map((row) => {
        const count = row.querySelector(".count > [aria-hidden]")?.getBoundingClientRect();
        const letters = document.createRange();
        letters.selectNodeContents(row.querySelector("span") ?? row);
        const box = row.getBoundingClientRect();
        const parts = [box, ...[...row.children].map((part) => part.getBoundingClientRect())];
        return {
          name: row.firstElementChild?.textContent ?? "",
          gap: (count?.left ?? 0) - Math.max(...[...letters.getClientRects()].map((line) => line.right)),
          height: box.height,
          outside: Math.max(...parts.map((part) => Math.max(left - part.left, part.right - right))),
        };
      });
    });
  const wrong: string[] = [];
  for (const count of [12, 120]) {
    await importMadeUp(page, notes.slice(0, count));
    for (const language of ["sv", "en"]) {
      await page.evaluate((value) => localStorage.setItem("paraeus-lang", value), language);
      await page.reload();
      await expect(card.getByRole("link")).toHaveCount(17);
      await expect(card.locator(".count > [aria-hidden]").first()).toHaveText(String(count));
      for (const width of [320, 375, 480, 821, 834, 864, 900, 940, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const at = `${width} px, ${count} notes, ${language}`;
        for (const { name, gap, height, outside } of await rows()) {
          if (gap < 8) wrong.push(`${at}: ${name} ends ${gap.toFixed(1)} px before its count`);
          if (height < 44) wrong.push(`${at}: ${name} is ${height.toFixed(1)} px high`);
          if (outside > 0) wrong.push(`${at}: ${name} is ${outside.toFixed(1)} px outside the card`);
        }
        if ((await page.evaluate(() => document.documentElement.scrollWidth)) > width) wrong.push(`${at}: the page is wider than the window`);
      }
    }
  }
  expect(wrong).toEqual([]);

  // Where there is room the list stands beside the figure, and below it where
  // there is not. The words about the figure follow it in both.
  for (const [width, beside] of [[375, false], [864, false], [1440, true]] as const) {
    await page.setViewportSize({ width, height: 900 });
    const [drawn, words, list] = await Promise.all(["svg.body-canvas", ".body-panel > .muted", ".region-list"].map((part) => card.locator(part).boundingBox()));
    if (!drawn || !words || !list) throw new Error("A part of the card has no box.");
    expect(list.x >= drawn.x + drawn.width, `${width} px`).toBe(beside);
    expect(words.y, `${width} px`).toBeGreaterThanOrEqual(drawn.y + drawn.height);
    if (!beside) expect(list.y, `${width} px`).toBeGreaterThanOrEqual(words.y + words.height);
  }
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: the list, choosing and the note link", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await openBody(page);
  await expect(page.locator(".atlas-name")).toHaveText(["Huvudet", "Ländryggen", "Vänster höft", "Höger ben", "Benen"]);
  await expect(page.locator(".atlas-summary")).toHaveText("5 platser i 5 anteckningar, januari 2025 till september 2025");

  const back = slotButton(page, "spine-lumbar");
  await expect(back).toHaveAttribute("aria-expanded", "false");
  await expect(slotOf(page, "spine-lumbar").locator(".atlas-preview .atlas-mention")).toHaveCount(2);
  await expect(slotOf(page, "spine-lumbar")).toContainText("misstänkt");
  await expect(carefulPill(slotOf(page, "spine-lumbar"))).toHaveCount(1);
  await expect(carefulPill(slotButton(page, "hip-left"))).toHaveCount(0);

  // Choosing opens the slot where it stands: the page and the focus stay put.
  // The button is put at the top of the window, so that a jump would show. On a
  // phone the slot comes up under the figure instead, and the focus stays.
  await back.evaluate((button) => button.scrollIntoView({ block: "start" }));
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(0);
  await back.click();
  await expect(back).toHaveAttribute("aria-expanded", "true");
  await expect(back).toBeFocused();
  await expect(page).toHaveURL(/#\/kropp\/spine-lumbar$/);
  if (info.project.name === "mobile") await expectUnderFigure(page, "spine-lumbar");
  else expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);

  // Only one slot is open, and a note says when it needs careful reading even
  // if the sentence about this place does not.
  await slotButton(page, "hip-left").click();
  await expect(back).toHaveAttribute("aria-expanded", "false");
  await expect(openSlots(page)).toHaveCount(1);
  const hipNote = (name: string): Locator => slotOf(page, "hip-left").locator(".atlas-note", { has: page.getByRole("link", { name, exact: true }) });
  await expect(carefulPill(hipNote("Besöksanteckning, 14 januari 2025"))).toHaveCount(1);
  await expect(hipNote("Röntgensvar, 12 februari 2025")).toHaveCount(1);
  await expect(carefulPill(hipNote("Röntgensvar, 12 februari 2025"))).toHaveCount(0);

  await back.click();
  await slotOf(page, "spine-lumbar").getByRole("link", { name: "Röntgensvar, 6 maj 2025", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
  await page.goBack();
  await expect(back).toHaveAttribute("aria-expanded", "true");
  await expect(openSlots(page)).toHaveCount(1);
  await expect(back).toBeInViewport();
  // Back leaves the screen in one step, however many places were chosen.
  await page.goBack();
  await expect(page).toHaveURL(/#\/oversikt$/);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: the address and the nav agree", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await openBody(page);
  await slotButton(page, "spine-lumbar").click();
  await expect(openSlots(page)).toHaveCount(1);
  await page.getByRole("link", { name: "Kroppen", exact: true }).click();
  await expect(openSlots(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/kropp$/);

  await slotButton(page, "head").click();
  await expect(openSlots(page)).toHaveCount(1);
  await page.goto("/#/kropp/okand");
  await expect(openSlots(page)).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

// How many pixels of two pictures a person could tell apart. The edge of a
// rounded corner may be drawn a shade differently from one time to the next.
async function pixelsApart(page: Page, one: string, other: string): Promise<number> {
  return page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) => {
          const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
          if (context === null) throw new Error("The picture cannot be read.");
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        }),
      );
      if (a === undefined || b === undefined || a.length !== b.length) return Infinity;
      let apart = 0;
      for (let at = 0; at < a.length; at += 4) if ([0, 1, 2].some((channel) => Math.abs((a[at + channel] ?? 0) - (b[at + channel] ?? 0)) > 12)) apart += 1;
      return apart;
    },
    [one, other],
  );
}

test("body: an address that names an unmentioned place chooses nothing", async ({ page }, info) => {
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "reduce");
  // In a window as high as the page nothing scrolls, and nothing lies over the
  // figure in one picture and not in the next.
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 1440, height: 3000 });
  await openBody(page);
  await expect3d(page);
  // A place on the back, so a body that took it for a choice would turn.
  const unmentioned = "/#/kropp/spine-thoracic";
  const nothingChosen = async (): Promise<void> => {
    await expect(openSlots(page)).toHaveCount(0);
    await expect(page.locator('.atlas-thread[data-tone="chosen"]')).toHaveCount(0);
    await expect(page.locator('.atlas-thread[data-tone="base"]')).toHaveCount(info.project.name === "desktop" ? 6 : 0);
  };
  // Without the threads, which are drawn over the figure.
  const picture = async (): Promise<string> => {
    await page.locator(".atlas-threads").evaluate((svg: SVGElement) => svg.style.setProperty("visibility", "hidden"));
    await page.mouse.move(2, 2);
    return (await figure(page).screenshot()).toString("base64");
  };
  // How clearly each place is drawn on the flat figure.
  const spots = (): Promise<(string | null)[]> => figure(page).locator("[data-place]").evaluateAll((all) => all.map((spot) => spot.getAttribute("opacity")));

  await nothingChosen();
  await expect(sideButton(page, "Framifrån")).toHaveAttribute("aria-pressed", "true");
  const unchosen = await picture();

  // By way of a place that is chosen, so that there is something to wait for:
  // what the choice did to the body has to be undone, and nothing put instead.
  await page.goto("/#/kropp/head");
  await expect(openSlots(page)).toHaveCount(1);
  await expect.poll(async () => pixelsApart(page, await picture(), unchosen), { timeout: 20_000 }).toBeGreaterThan(100);
  await page.goto(unmentioned);
  await nothingChosen();
  await expect.poll(async () => pixelsApart(page, await picture(), unchosen), { timeout: 20_000 }).toBeLessThan(20);
  await expect(sideButton(page, "Framifrån")).toHaveAttribute("aria-pressed", "true");

  // And on arrival, where the first side that is told is the one it has.
  await page.goto("/#/oversikt");
  await expect(figure(page)).toHaveCount(0);
  await page.goto(unmentioned);
  await expect3d(page);
  await nothingChosen();
  await expect(sideButton(page, "Framifrån")).toHaveAttribute("aria-pressed", "true");

  // The flat figure has one spot for each mentioned place, and all are clear.
  await page.goto("/#/kropp");
  await showFlat(page);
  const clear = await spots();
  expect(clear).toHaveLength(6);
  await page.goto("/#/kropp/head");
  await expect(openSlots(page)).toHaveCount(1);
  expect(await spots()).not.toEqual(clear);
  await page.goto(unmentioned);
  await nothingChosen();
  expect(await spots()).toEqual(clear);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

// What the slot says to a screen reader, line by line, without its header. The
// record's own words are in brackets: they are marked as Swedish by themselves,
// whatever the language around them is.
async function linesOf(slot: Locator): Promise<string[]> {
  return slot.evaluate((element) =>
    [...element.querySelectorAll(".label, .atlas-note > a, .atlas-mention")].map((line) => {
      let words = "";
      const texts = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const { parentElement: around, textContent } = texts.currentNode;
        if (around === null || around.closest("[aria-hidden=true]") !== null || !around.checkVisibility({ visibilityProperty: true })) continue;
        words += around.closest(":not(html)[lang]")?.getAttribute("lang") === "sv" ? `[${textContent}]` : textContent;
      }
      return words;
    }),
  );
}

test("body: the record's words are Swedish in both languages, and the mark is heard", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  const fracture = "[DT ländrygg: Lätt sänkt höjd av L1 kotkropp, misstänkt osteoporotisk kompressionsfraktur.]";
  const spondylosis = "[Spondylos i nedre ländryggen, likadan som vid MR 2024.]";
  const languages = [
    { language: "sv", demo: "Prova med en påhittad journal", mark: "Läs noga", may: "6 maj 2025", april: "22 april 2025" },
    { language: "en", demo: "Try a made-up journal", mark: "Read carefully", may: "6 May 2025", april: "22 April 2025" },
  ];
  for (const { language, demo, mark, may, april } of languages) {
    await page.evaluate((value) => localStorage.setItem("paraeus-lang", value), language);
    await page.goto("/#/");
    await page.reload();
    await page.getByRole("button", { name: demo }).click();
    await page.goto("/#/kropp");
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator(".atlas-slot")).toHaveCount(5);

    // Closed, a place has the date and the title of each note it quotes.
    const back = slotOf(page, "spine-lumbar");
    expect(await linesOf(back)).toEqual([`${may} · [Röntgensvar]`, `${mark} ${fracture}`, `${may} · [Röntgensvar]`, spondylosis]);
    await slotButton(page, "spine-lumbar").click();
    await expect(back.locator(".atlas-note")).toHaveCount(2);
    expect(await linesOf(back)).toEqual([
      `[Röntgensvar], ${may}`,
      `${mark} ${fracture}`,
      spondylosis,
      `[Besöksanteckning], ${april}`,
      "[Ont i ländryggen.]",
      "[Ömmar över L1.]",
      "[DT ländrygg beställs.]",
    ]);
    await slotButton(page, "spine-lumbar").click();
    await expect(openSlots(page)).toHaveCount(0);

    // And so has every other place, closed and open.
    const date = "\\d{1,2} \\p{L}+ \\d{4}";
    const closed = new RegExp(`^(${date} · \\[[^\\]]+\\]|(${mark} )?\\[[^\\]]+\\])$`, "u");
    const opened = new RegExp(`^(\\[[^\\]]+\\], ${date}|(${mark} )?\\[[^\\]]+\\])$`, "u");
    for (const region of ["head", "spine-lumbar", "hip-left", "leg-right", "leg"]) {
      const slot = slotOf(page, region);
      const preview = await linesOf(slot);
      expect(preview.length).toBeGreaterThanOrEqual(2);
      expect(preview.filter((line) => !closed.test(line))).toEqual([]);
      await slotButton(page, region).click();
      await expect(slot.locator(".atlas-note").first()).toBeVisible();
      const panel = await linesOf(slot);
      expect(panel.length).toBeGreaterThanOrEqual(2);
      expect(panel.filter((line) => !opened.test(line))).toEqual([]);
    }
  }
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a record with no place, and one with twelve notes about one place", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await importMadeUp(page, [{ title: "Telefonkontakt", date: "2025-02-01", author: "Sjuksköterska", body: "Allt är bra." }]);
  await page.getByRole("link", { name: "Kroppen", exact: true }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Var journalen nämner kroppen" })).toBeVisible();
  await expect(main.getByText("Journalen nämner ingen plats i kroppen som Paraeus känner igen.")).toBeVisible();
  await expect(main.getByRole("link", { name: "Översikt", exact: true })).toHaveAttribute("href", "#/oversikt");
  await expect(main.locator(".atlas-stage, .atlas-summary")).toHaveCount(0);

  const twelve = Array.from({ length: 12 }, (_, month): MadeUpNote => ({
    title: "Besöksanteckning",
    date: `2024-${String(month + 1).padStart(2, "0")}-15`,
    author: "Eva Lind, leg. läkare",
    body: "Ont i huvudet.",
  }));
  await importMadeUp(page, twelve);
  await page.getByRole("link", { name: "Kroppen", exact: true }).click();
  await expect(page.locator(".atlas-slot")).toHaveCount(1);
  await slotButton(page, "head").click();
  const notes = slotOf(page, "head").locator(".atlas-note > a");
  await expect(notes).toHaveCount(10);
  await page.getByRole("button", { name: "Visa alla 12 anteckningar" }).click();
  await expect(notes).toHaveCount(12);
  // The button is gone, so the focus goes on to the first note it revealed.
  await expect(notes.nth(10)).toBeFocused();

  // Closing the slot puts the long list away again.
  await slotButton(page, "head").click();
  await slotButton(page, "head").click();
  await expect(notes).toHaveCount(10);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a pressed place stays where it was", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await importMadeUp(page, LONG_RECORD);
  // The slot right below the open one, and one further down; a pointer and a key.
  const presses: { region: string; press: (button: Locator) => Promise<void> }[] = [
    { region: "spine-thoracic", press: (button) => button.click() },
    { region: "spine-thoracic", press: (button) => button.press("Enter") },
    { region: "hip-left", press: (button) => button.click() },
    { region: "hip-left", press: (button) => button.press("Enter") },
  ];
  const topOf = (button: Locator): Promise<number> => button.evaluate((element) => element.getBoundingClientRect().top);
  for (const { region, press } of presses) {
    await page.goto("/#/oversikt");
    await page.goto("/#/kropp/head");
    await expect(slotButton(page, "head")).toHaveAttribute("aria-expanded", "true");
    await settled(page);
    const button = slotButton(page, region);
    await button.focus();
    await button.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const before = await topOf(button);
    await press(button);
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(slotButton(page, "head")).toHaveAttribute("aria-expanded", "false");
    await settled(page);
    // On a phone it comes up under the figure instead.
    if (info.project.name === "mobile") await expectUnderFigure(page, region);
    else expect(Math.abs((await topOf(button)) - before)).toBeLessThanOrEqual(2);
    await expect(button).toBeInViewport();
    await expect(button).toBeFocused();
  }

  // Only a press holds the page still: an address still starts at the top.
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.goto("/#/kropp");
  await expect(openSlots(page)).toHaveCount(0);
  await settled(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a press in the second row, with a long slot open in the first", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  // Two rows of two on a wide screen, and one list on a phone.
  await importMadeUp(page, LONG_RECORD.map((note) => ({ ...note, body: "Ont i huvudet. Ont i bröstryggen. Ont i magen. Ont i ländryggen." })));
  const head = slotButton(page, "head");
  const abdomen = slotButton(page, "abdomen");
  const top = (): Promise<number> => abdomen.evaluate((button) => button.getBoundingClientRect().top);
  const scrolled = (): Promise<number> => page.evaluate(() => window.scrollY);
  // Puts the button at a height in the window and presses it there with the
  // pointer. Playwright's own click could scroll the page first.
  const pressAt = async (height: number): Promise<void> => {
    await page.goto("/#/oversikt");
    await page.goto("/#/kropp/head");
    await expect(head).toHaveAttribute("aria-expanded", "true");
    await settled(page);
    await abdomen.evaluate((button, y) => window.scrollBy(0, button.getBoundingClientRect().top - y), height);
    await settled(page);
    expect(Math.abs((await top()) - height)).toBeLessThanOrEqual(2);
    const box = await abdomen.boundingBox();
    if (box === null) throw new Error("The button has no box.");
    await page.mouse.click(box.x + box.width / 2, box.y + 12);
    await expect(abdomen).toHaveAttribute("aria-expanded", "true");
    await expect(head).toHaveAttribute("aria-expanded", "false");
    await settled(page);
    await expect(abdomen).toBeInViewport();
    await expect(abdomen).toBeFocused();
    if (info.project.name === "desktop") await expectThreadsInPlace(page, 4);
  };

  await page.goto("/#/kropp");
  await showFlat(page);
  // Room to scroll both ways, also after the press.
  await pressAt(550);
  expect(await scrolled()).toBeGreaterThan(0);
  // On a phone it comes up under the figure instead of staying where it was.
  if (info.project.name === "mobile") {
    await expectUnderFigure(page, "abdomen");
  } else {
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight - window.scrollY)).toBeGreaterThan(1);
    expect(Math.abs((await top()) - 550)).toBeLessThanOrEqual(2);
  }

  // So low in the window that the page would have to scroll past its top. It
  // cannot, and the button moves up with it. A phone has too much above it.
  if (info.project.name === "desktop") {
    await pressAt(760);
    expect(await scrolled()).toBe(0);
    expect(await top()).toBeLessThan(750);
  }
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: an address that names no mentioned place leaves the threads on their slots", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads.");
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await importMadeUp(page, LONG_RECORD.map((note) => ({ ...note, body: "Ont i huvudet." })));
  const head = slotButton(page, "head");
  // Even a list that is shorter than the figure starts where the figure does.
  const expectAtTheTop = async (): Promise<void> => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await settled(page);
    const slot = await slotOf(page, "head").boundingBox();
    const frame = await page.locator(".atlas-frame").boundingBox();
    if (slot === null || frame === null) throw new Error("The slot or the figure has no box.");
    expect(Math.abs(slot.y - frame.y)).toBeLessThanOrEqual(2);
    await expectThreadsInPlace(page, 1);
  };
  await page.goto("/#/kropp/head");
  await expect(head).toHaveAttribute("aria-expanded", "true");
  await settled(page);
  await showFlat(page);
  await head.click();
  await expect(head).toHaveAttribute("aria-expanded", "false");
  await expectAtTheTop();
  await page.goto("/#/kropp/chest");
  await expect(openSlots(page)).toHaveCount(0);
  await settled(page);
  await expectThreadsInPlace(page, 1);
  await expectAtTheTop();
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a tablet that is turned after a press gets its threads", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads.");
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await openBody(page);
  await showFlat(page);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(threads(page)).toHaveCount(0);
  await slotButton(page, "spine-lumbar").click();
  await expect(openSlots(page)).toHaveCount(1);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expectThreadsInPlace(page, 6);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(threads(page)).toHaveCount(0);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expectThreadsInPlace(page, 6);
  // Closing it after the turn moves every row below, and the threads with them.
  await slotButton(page, "spine-lumbar").click();
  await expect(openSlots(page)).toHaveCount(0);
  await expectThreadsInPlace(page, 6);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: Back and Forward bring the open place into view", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await importMadeUp(page, LONG_RECORD);
  const head = slotButton(page, "head");
  const leg = slotButton(page, "leg-right");
  await page.goto("/#/kropp/head");
  await expect(head).toHaveAttribute("aria-expanded", "true");
  // The scroll of this arrival must not be taken for the next one's.
  await settled(page);

  // Straight from one place's address to another, and back and forth again.
  await page.goto("/#/kropp/leg-right");
  await expect(leg).toHaveAttribute("aria-expanded", "true");
  await expect(leg).toBeInViewport();
  await page.goBack();
  await expect(head).toHaveAttribute("aria-expanded", "true");
  await expect(head).toBeInViewport();
  await page.goForward();
  await expect(leg).toHaveAttribute("aria-expanded", "true");
  await expect(leg).toBeInViewport();

  // The address without a place closes the slot; Back opens it again in view.
  await page.goto("/#/kropp");
  await expect(openSlots(page)).toHaveCount(0);
  await expect(leg).not.toBeInViewport();
  await page.goBack();
  await expect(leg).toHaveAttribute("aria-expanded", "true");
  await expect(leg).toBeInViewport();
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: the threads", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads.");
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await openBody(page);
  await showFlat(page);
  // Five places, and Benen forks to both legs.
  await expect(threads(page)).toHaveCount(6);
  await expect(threadOf(page, "leg")).toHaveCount(2);
  await expectThreadsInPlace(page, 6);
  await expect(page.locator('.atlas-thread[data-away="true"]')).toHaveCount(1);
  await expect(threadOf(page, "spine-lumbar")).toHaveAttribute("data-away", "true");

  const sides = await page.evaluate(() => {
    const frame = document.querySelector(".atlas-frame")?.getBoundingClientRect();
    if (frame === undefined) throw new Error("There is no figure.");
    return [...document.querySelectorAll<HTMLElement>(".atlas-slot")].map((slot) => {
      const box = slot.getBoundingClientRect();
      const side = box.right <= frame.left ? "left" : box.left >= frame.right ? "right" : "over";
      const gap = Math.round(side === "left" ? frame.left - box.right : box.left - frame.right);
      return { column: slot.dataset.column, side, gap };
    });
  });
  expect(sides).toEqual(["left", "right", "right", "left", "left"].map((column) => ({ column, side: column, gap: 32 })));

  // A pointer and a focus each strengthen a thread, and neither ends what the
  // other holds. None of them chooses.
  const away = (): Promise<void> => page.mouse.move(2, 2);
  const head = threadOf(page, "head");
  await away();
  await expect(head).toHaveAttribute("data-tone", "base");
  await slotButton(page, "head").focus();
  await expect(head).toHaveAttribute("data-tone", "hover");
  await slotButton(page, "head").hover();
  await away();
  await expect(head).toHaveAttribute("data-tone", "hover");
  await slotButton(page, "hip-left").hover();
  await expect(threadOf(page, "hip-left")).toHaveAttribute("data-tone", "hover");
  await away();
  await expect(head).toHaveAttribute("data-tone", "hover");
  await slotButton(page, "head").hover();
  await slotButton(page, "head").blur();
  await expect(head).toHaveAttribute("data-tone", "hover");
  await away();
  await expect(head).toHaveAttribute("data-tone", "base");
  await expect(openSlots(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/kropp$/);

  await slotButton(page, "spine-lumbar").click();
  await expect(openSlots(page)).toHaveCount(1);
  await expect(threadOf(page, "spine-lumbar")).toHaveAttribute("data-tone", "chosen");
  await expectThreadsInPlace(page, 6);

  // The figure stays in view while the page scrolls, so every thread moves.
  const figureTop = (): Promise<number> =>
    page.locator(".atlas-frame").evaluate((frame) => frame.getBoundingClientRect().top - (frame.closest(".atlas-stage")?.getBoundingClientRect().top ?? 0));
  await page.locator(".atlas-stage").evaluate((stage) => stage.scrollIntoView({ block: "start" }));
  const before = await figureTop();
  await page.evaluate(() => window.scrollBy(0, 300));
  expect((await figureTop()) - before).toBeGreaterThan(100);
  await expectThreadsInPlace(page, 6);

  // Nothing is drawn on paper, where the list stands in one column.
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".atlas-figure")).toBeHidden();
  await expect(page.locator(".atlas-threads")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await expectThreadsInPlace(page, 6);

  // The threads end where the two columns do.
  await page.setViewportSize({ width: 820, height: 900 });
  await expect(threads(page)).toHaveCount(0);
  await page.setViewportSize({ width: 821, height: 900 });
  await expectThreadsInPlace(page, 6);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

// The open place's ring once it has settled.
const RING = "rgb(63, 111, 95) 0px 0px 0px 2px";
type Arrival = { a1: string | null; ring: string; running: string[]; masked: number };
const SETTLED: Arrival = { a1: null, ring: RING, running: [], masked: 0 };

// How the demo's arrival on the body looks right now, in one go.
async function arrival(page: Page): Promise<Arrival> {
  return page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>(".atlas-stage");
    const slot = document.querySelector('.atlas-slot[data-open="true"]');
    if (stage === null || slot === null) throw new Error("There is no open place.");
    return {
      a1: stage.dataset.a1 ?? null,
      ring: getComputedStyle(slot).boxShadow,
      running: document
        .getAnimations()
        .filter((animation): animation is CSSAnimation => animation instanceof CSSAnimation && animation.playState === "running")
        .map((animation) => animation.animationName)
        .filter((name) => name.startsWith("a1-")),
      masked: document.querySelectorAll(".atlas-thread [mask]").length,
    };
  });
}

for (const motion of ["reduce", "no-preference"] as const) {
  test(`body: the demo's first arrival in the tab finds its place once, motion ${motion}`, async ({ page }, info) => {
    const errors = guardErrors(page);
    await setMotion(page, motion);
    const demo = page.getByRole("button", { name: "Prova med en påhittad journal" });
    await demo.click();
    await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
    const arrived = Date.now();
    if (motion === "reduce") {
      // The still at once: the ring is there and nothing moves.
      expect(await arrival(page)).toEqual(SETTLED);
    } else {
      const first = await arrival(page);
      expect(first.a1).toBe("play");
      expect(first.running).toContain("a1-ring");
      // Where there are threads, the chosen one draws to its place.
      if (info.project.name === "desktop") await expect.poll(async () => (await arrival(page)).masked, { intervals: [50] }).toBe(1);
      // The ring has settled within 2 s of the arrival, and nothing is left running.
      await expect(async () => expect(await arrival(page)).toEqual(SETTLED)).toPass({ intervals: [50], timeout: 2000 });
      expect(Date.now() - arrived).toBeLessThan(2000);
    }

    // A second arrival in the same tab shows the still at once.
    await page.goto("/#/");
    await demo.click();
    await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
    expect(await arrival(page)).toEqual(SETTLED);
    if (info.project.name === "desktop") await expect(threadOf(page, "spine-lumbar")).toHaveAttribute("data-tone", "chosen");
    expect(errors).toEqual([]);
  });
}

test("body: no threads on a phone", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "The wide screen has its own flow.");
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await openBody(page);
  await showFlat(page);
  await settled(page);
  await expect(page.locator(".atlas-frame [data-place]").first()).toBeVisible();
  await expect(threads(page)).toHaveCount(0);
  const frame = await page.locator(".atlas-frame").boundingBox();
  const first = await page.locator(".atlas-slot").first().boundingBox();
  if (frame === null || first === null) throw new Error("The figure or the first slot has no box.");
  expect(frame.y + frame.height).toBeLessThanOrEqual(first.y);
  expect(frame.height).toBeLessThanOrEqual(380);
  expect(frame.width).toBeLessThanOrEqual(280);

  // Choosing draws none either.
  await slotButton(page, "spine-lumbar").click();
  await expect(openSlots(page)).toHaveCount(1);
  await settled(page);
  await expect(threads(page)).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

// The pictures show what a person sees, which is the 3D body. Without motion,
// because a chosen place breathes and is never still.
test("body: the pictures", async ({ page }, info) => {
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "reduce");
  const { width } = page.viewportSize() ?? { width: 0 };
  // In a window as high as the page, the bar at the bottom covers no place and
  // the figure stands beside the first ones.
  const picture = async (name: string): Promise<void> => {
    await expect3d(page);
    await page.setViewportSize({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
    await page.mouse.move(2, 2);
    if (info.project.name === "desktop") await expectThreadsInsideFigure(page, 6);
    let now = await figure(page).screenshot();
    await expect(async () => {
      const before = now;
      await page.waitForTimeout(250);
      now = await figure(page).screenshot();
      expect(now.equals(before)).toBe(true);
    }).toPass({ timeout: 20_000 });
    await shot(page, info, name);
  };

  await openBody(page);
  await picture("12-kroppen");
  await slotButton(page, "spine-lumbar").click();
  await expect(openSlots(page)).toHaveCount(1);
  await expect(sideButton(page, "Bakifrån")).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await picture("13-kroppen-vald");
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

// How many sheets of this height the screen prints on, and how many of them have
// a heading. A heading is a place's name, and the PDF keeps the sheet of each.
async function onPaper(page: Page, height: number): Promise<{ sheets: number; withHeading: number }> {
  const paper = (await page.pdf({ width: "800px", height: `${Math.ceil(height)}px`, outline: true, tagged: true })).toString("latin1");
  const headings = [...paper.matchAll(/\/Dest \[(\d+) 0 R/g)].map(([, sheet]) => sheet);
  return { sheets: paper.match(/\/Type \/Page\b/g)?.length ?? 0, withHeading: new Set(headings).size };
}

test("body: on paper a sentence stays with its place and its date", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Paper is the same from a phone.");
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await page.setViewportSize({ width: 800, height: 900 });
  const heightOnPaper = async (part: Locator): Promise<number> => {
    await page.emulateMedia({ media: "print" });
    const heights = await part.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
    // Not "screen", which would also hold for the paper below.
    await page.emulateMedia({ media: null });
    return Math.max(...heights);
  };

  // A closed place is never torn. Sheets with room for one and a half hold one
  // each, after the one that the title is on.
  await importMadeUp(page, LONG_RECORD);
  await page.getByRole("link", { name: "Kroppen", exact: true }).click();
  await expect(page.locator(".atlas-slot")).toHaveCount(8);
  expect(await onPaper(page, 1.5 * (await heightOnPaper(page.locator(".atlas-slot"))))).toEqual({ sheets: 9, withHeading: 9 });

  // An open place may be longer than a sheet. Then each of its notes is whole,
  // its name goes with the first of them, and the next place begins after the
  // last one.
  await page.goto("/#/om");
  await page.getByRole("button", { name: "Radera allt i den här webbläsaren" }).click();
  await page.getByRole("button", { name: "Ja, radera allt" }).click();
  await expect(page.getByText("Din journal är raderad från den här webbläsaren.")).toBeVisible();
  const pains = (place: string): string => ["Ont", "Värk", "Tryck", "Stickningar", "Smärta", "Ömhet"].map((pain) => `${pain} i ${place}.`).join(" ");
  await importMadeUp(page, LONG_RECORD.slice(0, 11).map((note, month) => ({ ...note, body: pains(month < 10 ? "huvudet" : "höger knä") })));
  await page.getByRole("link", { name: "Kroppen", exact: true }).click();
  await slotButton(page, "head").click();
  await expect(slotOf(page, "head").locator(".atlas-note")).toHaveCount(10);
  expect(await onPaper(page, 1.7 * (await heightOnPaper(page.locator(".atlas-note"))))).toEqual({ sheets: 12, withHeading: 3 });
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

// Lines are those of the links, which may or may not stand beside the mark.
type Bar = { page: number; alone: number; lines: number; beside: boolean; wordmark: boolean; links: { name: string; left: number; right: number; height: number; line: boolean }[] };

// The top bar with the text this large, in a window that is already as wide as
// it should be. A screen can be wider than the window by itself, so the bar is
// measured with nothing under it.
async function barWithText(page: Page, percent: number): Promise<Bar> {
  return page.evaluate((text) => {
    const root = document.documentElement;
    root.style.setProperty("font-size", `${text}%`);
    const whole = root.scrollWidth;
    const under = [...document.querySelectorAll<HTMLElement>(".shell > :not(.topbar)")];
    for (const part of under) part.style.setProperty("display", "none");
    const inBar = (selector: string): Element[] => [...document.querySelectorAll(`.topbar ${selector}`)].filter((element) => element.getClientRects().length > 0);
    const [mark, ...parts] = inBar(":is(.wordmark, nav > *)").map((element) => element.getBoundingClientRect());
    const middles = parts.map(({ top, height }) => top + height / 2);
    const bar = {
      page: whole,
      alone: root.scrollWidth,
      lines: middles.filter((middle, at) => middles.findIndex((other) => Math.abs(other - middle) < 8) === at).length,
      beside: parts.some(({ top, bottom }) => mark !== undefined && top < mark.bottom && bottom > mark.top),
      wordmark: inBar(".wordmark span").length > 0,
      links: inBar("nav a").map((link) => {
        const { left, right, height } = link.getBoundingClientRect();
        return { name: link.textContent ?? "", left, right, height, line: getComputedStyle(link).boxShadow !== "none" };
      }),
    };
    for (const part of under) part.style.removeProperty("display");
    return bar;
  }, percent);
}

test("body: no sideways scroll on a phone", async ({ page }) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  const nav = page.getByRole("navigation", { name: "Paraeus" });
  const about = nav.getByRole("link", { name: "Om", exact: true });
  // Literal widths: under mobile emulation innerWidth grows with whatever
  // sticks out, so comparing with it could never fail.
  const sizes = [
    { width: 320, height: 640 },
    { width: 375, height: 812 },
  ];
  const pageWidth = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth);
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect(about).toBeVisible();
  }

  await openBody(page);
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.goto("/#/oversikt");
    await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
    expect(await pageWidth()).toBeLessThanOrEqual(size.width);
    await page.goto("/#/kropp/spine-lumbar");
    await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
    // Opened from an address, the place is in view without any scrolling.
    await expect(slotButton(page, "spine-lumbar")).toBeInViewport();
    expect(await pageWidth()).toBeLessThanOrEqual(size.width);
    await expect(nav.getByRole("link", { name: "Kroppen", exact: true })).toBeVisible();
    await expect(about).toBeHidden();
  }

  // The English bar is the wider one, so it decides when the wordmark gives
  // way. With its words it just fits in 368 px, so 366 is the width that shows
  // a limit set too low.
  await page.setViewportSize({ width: 800, height: 812 });
  await languageButton(page).click();
  await topbar(page).getByRole("button", { name: "English", exact: true }).click();
  for (const width of [366, 368]) {
    await page.setViewportSize({ width, height: 812 });
    for (const address of ["/#/oversikt", "/#/kropp/spine-lumbar"]) {
      await page.goto(address);
      await expect(nav.getByRole("link", { name: "Body", exact: true })).toBeVisible();
      expect(await pageWidth()).toBeLessThanOrEqual(width);
    }
  }

  // With larger text the bar gives way and nothing in it is lost: first the
  // wordmark's name goes, and then the links stand on lines of their own.
  const wrong: string[] = [];
  const languages = [
    { button: "Svenska", names: ["Översikt", "Kroppen", "Frågor"], more: "Om" },
    { button: "English", names: ["Overview", "Body", "Questions"], more: "About" },
  ];
  for (const { button, names, more } of languages) {
    // Pressed in the page: a phone that was resized under a wide screen is zoomed
    // out, and a tap would land beside the button.
    await page.setViewportSize({ width: 800, height: 812 });
    await pressUnseen(languageButton(page));
    await pressUnseen(topbar(page).getByRole("button", { name: button, exact: true }));
    for (const [screen, address] of ["/#/oversikt", "/#/kropp/spine-lumbar"].entries()) {
      await page.goto(address);
      await expect(nav.locator('[aria-current="page"]')).toHaveText(names[screen] ?? "");
      for (const width of [320, 370, 371, 375, 412, 768]) {
        await page.setViewportSize({ width, height: 812 });
        for (const text of [100, 125, 200]) {
          const bar = await barWithText(page, text);
          const at = `${button}, ${address}, ${width} px, ${text} %`;
          const shown = bar.links.map(({ name }) => name);
          if (bar.alone > width) wrong.push(`${at}: the bar makes the page ${bar.alone} px wide`);
          // At 200 % a long word in the screen itself can be wider than a phone.
          if (text < 200 && bar.page > width) wrong.push(`${at}: the page is ${bar.page} px wide`);
          if (shown.join() !== (width > 560 ? [...names, more] : names).join()) wrong.push(`${at}: the links are ${shown.join()}`);
          for (const { name, left, right, height, line } of bar.links) {
            if (left < 0 || right > width) wrong.push(`${at}: ${name} is outside the window`);
            if (height < 40) wrong.push(`${at}: ${name} is ${height} px high`);
            if (line !== (name === names[screen])) wrong.push(`${at}: ${name} has the wrong line`);
          }
          if (bar.beside && bar.lines > 1) wrong.push(`${at}: some links are beside the mark and some are not`);
          if (bar.wordmark && !bar.beside) wrong.push(`${at}: the links gave way before the wordmark's name`);
          // Without larger text the bar is one line, and the name goes at 370 px.
          if (text === 100 && (!bar.beside || bar.wordmark !== width > 370)) wrong.push(`${at}: the links are ${bar.beside ? "beside" : "below"} the mark, its name is ${bar.wordmark ? "there" : "gone"}`);
        }
        await expect(page.getByRole("link", { name: "Paraeus", exact: true })).toBeVisible();
      }
      await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    }
  }
  expect(wrong).toEqual([]);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

for (const motion of ["reduce", "no-preference"] as const) {
  test(`body: 3D draws and turns, motion ${motion}`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "A phone has no threads.");
    await needs3d(page);
    const offOrigin = await guardNetwork(page);
    const errors = guardErrors(page);
    await setMotion(page, motion);
    const head = threadOf(page, "head");
    const back = threadOf(page, "spine-lumbar");
    const front = sideButton(page, "Framifrån");
    const behind = sideButton(page, "Bakifrån");
    const turned = async (to: "front" | "back"): Promise<void> => {
      await expect(back).toHaveAttribute("data-away", String(to === "front"), { timeout: 20_000 });
      await expect(head).toHaveAttribute("data-away", String(to === "back"));
      await expect(front).toHaveAttribute("aria-pressed", String(to === "front"));
      await expect(behind).toHaveAttribute("aria-pressed", String(to === "back"));
    };

    await openBody(page);
    await expect3d(page);
    await expect(figure(page).locator("[data-place]")).toHaveCount(0);
    await expect(page.locator(".atlas-controls")).not.toContainText("ryggsidan");
    await expectThreadsInsideFigure(page, 6);
    await turned("front");

    // A back place turns the body, and the buttons say which side it shows.
    await slotButton(page, "spine-lumbar").click();
    await turned("back");
    await front.click();
    await turned("front");
    await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
    // The side that was pressed holds until the next choice, closing included.
    await slotButton(page, "head").click();
    await turned("front");
    await slotButton(page, "spine-lumbar").click();
    await turned("back");
    await front.click();
    await turned("front");
    await slotButton(page, "spine-lumbar").click();
    await slotButton(page, "spine-lumbar").click();
    await turned("back");
    await slotButton(page, "head").click();
    await turned("front");
    await behind.click();
    await turned("back");

    await page.setViewportSize({ width: 1200, height: 900 });
    await expectThreadsInsideFigure(page, 6);

    // In the middle of a turn: the last frames of a canvas that is on its way
    // out must not put the 3D body's points on the flat figure.
    await front.click();
    await flatButton(page).click();
    await expect(figure(page)).toHaveAttribute("data-view", "2d");
    await expect(figure(page).locator("canvas")).toHaveCount(0);
    await expect(front).toHaveCount(0);
    await expectThreadsInPlace(page, 6);
    await expect(back).toHaveAttribute("data-away", "true");

    // The choice of figure holds for the visit.
    await page.goto("/#/oversikt");
    await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
    await page.goto("/#/kropp");
    await expect(bodyButton(page)).toBeVisible();
    await settled(page);
    await expect(figure(page)).toHaveAttribute("data-view", "2d");
    await expect(figure(page).locator("canvas")).toHaveCount(0);
    await expectThreadsInPlace(page, 6);
    await bodyButton(page).click();
    await expect(flatButton(page)).toBeFocused();
    await expect3d(page);
    await expectThreadsInsideFigure(page, 6);
    await turned("front");
    expect(errors).toEqual([]);
    expect(offOrigin).toEqual([]);
  });
}

test("body: the threads follow the 3D body without any frame to spare", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  // With reduced motion a frame is only drawn when someone asks for it.
  await setMotion(page, "reduce");
  await openBody(page);
  await expect3d(page);
  await expectThreadsInsideFigure(page, 6);

  // Coming back to the screen mounts a new body, which has only ever seen the
  // size, the place and the side it has now. That is where the threads must be.
  const expectAsOnArrival = async (): Promise<void> => {
    await settled(page);
    const before = await threadEnds(page);
    const address = new URL(page.url()).hash;
    await page.goto("/#/oversikt");
    await expect(figure(page)).toHaveCount(0);
    await page.goto(`/${address}`);
    await expect3d(page);
    await expectThreadsInsideFigure(page, 6);
    const after = await threadEnds(page);
    expect(before.map(({ place }) => place)).toEqual(after.map(({ place }) => place));
    const moved = before.map(({ x, y }, at) => Math.hypot(x - (after[at]?.x ?? 0), y - (after[at]?.y ?? 0)));
    expect(Math.max(...moved)).toBeLessThan(0.003);
  };

  // From the keyboard and after a pause. A pointer or a scroll could ask for a
  // frame by accident, and then a side that forgot to ask would look right.
  for (const [side, away] of [["Bakifrån", "false"], ["Framifrån", "true"]] as const) {
    await sideButton(page, side).focus();
    await page.waitForTimeout(300);
    await page.keyboard.press("Enter");
    await expect(threadOf(page, "spine-lumbar")).toHaveAttribute("data-away", away, { timeout: 10_000 });
    await expect(sideButton(page, side)).toHaveAttribute("aria-pressed", "true");
  }

  await slotButton(page, "spine-lumbar").click();
  await expect(sideButton(page, "Bakifrån")).toHaveAttribute("aria-pressed", "true");
  await expectAsOnArrival();

  // A lower window makes the figure lower, and the body in it smaller.
  const wide = (await threadEnds(page)).find(({ place }) => place === "hip-left");
  await page.setViewportSize({ width: 1200, height: 560 });
  await expect(async () => {
    const low = (await threadEnds(page)).find(({ place }) => place === "hip-left");
    expect(Math.abs((low?.x ?? 0) - (wide?.x ?? 0))).toBeGreaterThan(0.01);
  }).toPass({ timeout: 20_000 });
  await expectAsOnArrival();

  // Narrower than any frame the layout has today: the body steps back so that
  // its arms fit, and the threads go with it in the same frame.
  await page.setViewportSize({ width: 1440, height: 900 });
  const headAt = async (): Promise<number> => (await threadEnds(page)).find(({ place }) => place === "head")?.y ?? 0;
  await expect.poll(headAt).toBeLessThan(0.12);
  await figure(page).evaluate((frame) => frame.style.setProperty("width", "200px"));
  await expect.poll(headAt).toBeGreaterThan(0.15);
  await figure(page).evaluate((frame) => frame.style.removeProperty("width"));
  await expect.poll(headAt).toBeLessThan(0.12);
  await expectAsOnArrival();

  await flatButton(page).click();
  await slotButton(page, "hip-left").click();
  await bodyButton(page).click();
  await expect3d(page);
  await expectAsOnArrival();
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: the 3D body rests when nothing moves, and wakes for a choice", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads to see the turn by.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "no-preference");
  const frames = await countFrames(page);
  const atRest = async (): Promise<void> => {
    await expect.poll(() => frames(300), { timeout: RESTS_WITHIN }).toEqual(NO_FRAMES);
    expect(await frames(1000)).toEqual(NO_FRAMES);
  };
  await openBody(page);
  await expect3d(page);
  await expectThreadsInsideFigure(page, 6);
  await atRest();

  // The time it rested is no part of the turn, which would otherwise be over in
  // its first frame. It starts with a small step and goes on as the clock does.
  const front = await acrossOf(page, "hip-left");
  const clock = await holdClock(page);
  await pressInPlace(slotButton(page, "spine-lumbar"));
  await settled(page);
  await settled(page);
  let seen = await acrossOf(page, "hip-left");
  expect(seen).toBeGreaterThan(front - 0.02);
  for (let step = 0; step < 3; step += 1) {
    await clock.later(100);
    const now = await acrossOf(page, "hip-left");
    expect(now).toBeLessThan(seen);
    seen = now;
  }
  await clock.letGo();
  const back = threadOf(page, "spine-lumbar");
  await expect(back).toHaveAttribute("data-away", "false", { timeout: 20_000 });
  await restingEnds(page);
  // Only the breath of the chosen place is left, and it goes on.
  await expectBreath(frames);

  await pressInPlace(slotButton(page, "spine-lumbar"));
  await expect(back).toHaveAttribute("data-away", "true", { timeout: 20_000 });
  await atRest();
  // The bones keep their colour, so the second time only the skin fades.
  await pressInPlace(slotButton(page, "hip-left"));
  await expect(threadOf(page, "hip-left")).toHaveAttribute("data-tone", "chosen");
  await expectBreath(frames);
  await pressInPlace(slotButton(page, "hip-left"));
  await atRest();
  await sideButton(page, "Bakifrån").click();
  await expect(back).toHaveAttribute("data-away", "false", { timeout: 20_000 });
  await atRest();
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: the 3D body rests out of view, and is right when it comes back", async ({ page }, info) => {
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "no-preference");
  const frames = await countFrames(page);
  const hasThreads = info.project.name === "desktop";
  const shows = (side: "Framifrån" | "Bakifrån"): Promise<void> => expect(sideButton(page, side)).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  const toFigure = (): Promise<void> => figure(page).evaluate((frame) => frame.scrollIntoView({ block: "center" }));
  // Room below, so that the sticky figure can leave the screen as well.
  const away = async (): Promise<void> => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(figure(page)).not.toBeInViewport();
  };
  const atRest = async (): Promise<void> => {
    await expect.poll(() => frames(300), { timeout: RESTS_WITHIN }).toEqual(NO_FRAMES);
    expect(await frames(700)).toEqual(NO_FRAMES);
  };
  // The threads are drawn again with a scroll, so only the body's frames count.
  const scrolling = async (): Promise<number> => {
    await page.evaluate(() => window.scrollBy(0, -100));
    return (await frames(500)).drawn;
  };
  await openBody(page);
  await expect3d(page);
  await page.evaluate(() => document.body.style.setProperty("padding-bottom", "3000px"));

  // What the back looks like when nothing has disturbed the turn.
  await pressUnseen(slotButton(page, "spine-lumbar"));
  await toFigure();
  await shows("Bakifrån");
  const turned = await restingEnds(page);
  const expectTurned = async (): Promise<void> => {
    const ends = await restingEnds(page);
    expect(ends.map(({ place }) => place)).toEqual(turned.map(({ place }) => place));
    for (const [at, { x, y }] of ends.entries()) expect(Math.hypot(x - (turned[at]?.x ?? 0), y - (turned[at]?.y ?? 0))).toBeLessThan(0.003);
    expect(ends).toHaveLength(hasThreads ? 6 : 0);
  };

  // The breath stops out of view and goes on when the figure is back.
  await expectBreath(frames);
  await away();
  await atRest();
  await toFigure();
  await expectBreath(frames);

  // Out of view in the middle of a turn. Time stands still from here, so the
  // turn could not be over by the clock.
  await pressUnseen(slotButton(page, "head"));
  await toFigure();
  await shows("Framifrån");
  await restingEnds(page);
  const clock = await holdClock(page);
  await pressUnseen(slotButton(page, "spine-lumbar"));
  await toFigure();
  await settled(page);
  await clock.later(100);
  await shows("Framifrån");
  await away();
  await atRest();
  await clock.letGo();
  await toFigure();
  await shows("Bakifrån");
  await expectTurned();

  // A side that is pressed while the figure is out of view is shown at once, and
  // the body is there when it comes back.
  await pressUnseen(slotButton(page, "spine-lumbar"));
  await toFigure();
  await shows("Framifrån");
  await atRest();
  await away();
  await atRest();
  // Reading on, further down the page, costs nothing either.
  expect(await scrolling()).toBe(0);
  for (const side of ["Bakifrån", "Framifrån", "Bakifrån"] as const) {
    await pressUnseen(sideButton(page, side));
    await shows(side);
    await atRest();
  }
  await toFigure();
  await shows("Bakifrån");
  await expectTurned();
  await atRest();
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: the 3D body turns on the spot", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Measured once.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "reduce");
  await openBody(page);
  await expect3d(page);
  const front = await bodyOnFigure(page);
  await sideButton(page, "Bakifrån").click();
  await expect(sideButton(page, "Bakifrån")).toHaveAttribute("aria-pressed", "true");
  await settled(page);
  const back = await bodyOnFigure(page);
  expect(front.shoulders).toBeGreaterThan(100);
  expect(Math.abs(back.crown - front.crown)).toBeLessThanOrEqual(2);
  expect(Math.abs(back.shoulders / front.shoulders - 1)).toBeLessThan(0.04);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: the threads go around the words under the figure", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "reduce");
  await openBody(page);
  await expect3d(page);
  const language = async (name: "SV" | "EN"): Promise<void> => {
    await pressInPlace(languageButton(page));
    await pressInPlace(topbar(page).getByRole("button", { name: name === "SV" ? "Svenska" : "English", exact: true }));
  };
  // The words have another width in the other language. Nothing else may be
  // what makes the threads be drawn again, so the page keeps its height.
  await page.evaluate(() => document.body.style.setProperty("height", "3000px"));
  await expectHoles(page);
  await language("EN");
  await expect(page.getByRole("button", { name: "Show a simple figure" })).toBeVisible();
  await expectHoles(page);
  await language("SV");
  await expect(flatButton(page)).toBeVisible();
  await expectHoles(page);
  await flatButton(page).click();
  await expect(figure(page)).toHaveAttribute("data-view", "2d");
  await expectHoles(page);
  await bodyButton(page).click();
  await expect3d(page);
  await expectHoles(page);
  // Without 3D the buttons go and a new hint comes, alone. Nothing that was
  // there before is left to notice that its words change.
  await figure(page)
    .locator("canvas")
    .evaluate((canvas) => canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
  await expect(figure(page)).toHaveAttribute("data-view", "2d");
  await expectHoles(page, 1);
  await language("EN");
  await expect(page.locator(".atlas-controls")).toHaveText("A ring means the place is on the back.");
  await expectHoles(page, 1);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a low window keeps the figure, and what is under it can be pressed", async ({ page }) => {
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "reduce");
  await importMadeUp(page, LONG_RECORD);
  // A phone on its side, and a window that is lower than the figure. In both the
  // open place goes on for many windows.
  for (const size of [{ width: 844, height: 390 }, { width: 900, height: 200 }]) {
    await page.setViewportSize(size);
    await page.goto("/#/oversikt");
    await page.goto("/#/kropp/head");
    await expect3d(page);
    expect((await figure(page).boundingBox())?.height).toBeGreaterThanOrEqual(280);
    // Pressed where it is, without any help to bring it into view.
    const press = async (button: Locator): Promise<void> => {
      await page.evaluate(() => window.scrollTo(0, 900));
      await settled(page);
      const box = await button.boundingBox();
      if (box === null) throw new Error("The button has no box.");
      expect(box.y, `${size.height} px`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${size.height} px`).toBeLessThanOrEqual(size.height);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    for (const side of ["Bakifrån", "Framifrån"] as const) {
      await press(sideButton(page, side));
      await expect(sideButton(page, side)).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
    }
    await expectThreadsInsideFigure(page, 8);
    await press(flatButton(page));
    await expect(figure(page)).toHaveAttribute("data-view", "2d");
    await expectThreadsInPlace(page, 8);
    await press(bodyButton(page));
    await expect3d(page);
    // From the top of the page the last of them can be brought into view.
    await page.evaluate(() => window.scrollTo(0, 0));
    await flatButton(page).scrollIntoViewIfNeeded();
    await settled(page);
    await expect(flatButton(page)).toBeInViewport({ ratio: 1 });
    await expectThreadsInsideFigure(page, 8);
  }

  // Where there is room for it, the figure is as tall as the window leaves it.
  for (const [width, height, tall] of [[1280, 720, 500], [1440, 900, 600]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await figure(page).boundingBox())?.height).toBe(tall);
  }
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a place can be picked on the figure", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "The phone has its own flow.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "reduce");
  await openBody(page);
  await expect3d(page);
  await expectThreadsInsideFigure(page, 6);
  const pointAt = async (place: string): Promise<void> => {
    const { x, y } = await endOf(page, place);
    await page.mouse.move(x, y);
  };
  const pick = async (place: string): Promise<void> => {
    await settled(page);
    await pointAt(place);
    await page.mouse.down();
    await page.mouse.up();
  };

  // Pointing at a place shows that it can be pressed, and chooses nothing.
  await pointAt("head");
  await expect.poll(() => cursor(page), { timeout: 20_000 }).toBe("pointer");
  await expect(openSlots(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/kropp$/);
  await page.mouse.move(2, 2);
  await expect.poll(() => cursor(page), { timeout: 20_000 }).not.toBe("pointer");

  await pick("head");
  await expect(slotButton(page, "head")).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(/#\/kropp\/head$/);
  // The left leg has no slot of its own, so it opens the one for both.
  await pick("leg-left");
  await expect(slotButton(page, "leg")).toHaveAttribute("aria-expanded", "true");
  await expect(openSlots(page)).toHaveCount(1);
  await expect(page).toHaveURL(/#\/kropp\/leg$/);
  // The right one has.
  await pick("leg-right");
  await expect(slotButton(page, "leg-right")).toHaveAttribute("aria-expanded", "true");

  // Pressing beside every place changes nothing.
  const box = await figure(page).boundingBox();
  if (box === null) throw new Error("The figure has no box.");
  await page.mouse.click(box.x + 12, box.y + box.height - 12);
  await expect(slotButton(page, "leg-right")).toHaveAttribute("aria-expanded", "true");

  // A pick is a choice: the side that was pressed is let go, and a place that
  // is already open stays open.
  await pick("spine-lumbar");
  await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
  await expect(sideButton(page, "Bakifrån")).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await sideButton(page, "Framifrån").click();
  await expect(sideButton(page, "Framifrån")).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await pick("spine-lumbar");
  await expect(sideButton(page, "Bakifrån")).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
  await expect(openSlots(page)).toHaveCount(1);

  // The two places that are closest to each other do not answer for each other.
  await importMadeUp(page, [{ title: "Telefonkontakt", date: "2025-02-01", author: "Sjuksköterska", body: "Ont i magen. Ont i ländryggen." }]);
  await page.goto("/#/kropp");
  await expect3d(page);
  await expectThreadsInsideFigure(page, 2);
  // Both ways around: the one that is open must not take the other's press.
  for (const place of ["spine-lumbar", "abdomen", "spine-lumbar"]) {
    await sideButton(page, "Framifrån").click();
    await expect(sideButton(page, "Framifrån")).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
    await pick(place);
    await expect(slotButton(page, place)).toHaveAttribute("aria-expanded", "true");
  }
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: an open place leaves its neighbour's press alone through a whole breath", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads to point along.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "no-preference");
  await importMadeUp(page, [{ title: "Telefonkontakt", date: "2025-02-01", author: "Sjuksköterska", body: "Ont i magen. Ont i ländryggen." }]);
  await page.goto("/#/kropp/abdomen");
  await expect3d(page);
  await expectThreadsInsideFigure(page, 2);
  // Motion follows this clock. Held still, it lets the flow choose where in the
  // breath each press lands, and the body never has time to turn.
  await page.evaluate(() => {
    let now = performance.now();
    performance.now = () => now;
    document.addEventListener("later", (event) => {
      if (event instanceof CustomEvent) now += Number(event.detail);
    });
  });
  const phases = 8;
  const breath = (2 * Math.PI * 1000) / 2.2;
  for (let phase = 0; phase < phases; phase += 1) {
    await page.evaluate((by) => document.dispatchEvent(new CustomEvent("later", { detail: by })), breath / phases);
    await settled(page);
    await expect(sideButton(page, "Framifrån")).toHaveAttribute("aria-pressed", "true");
    const { x, y } = await endOf(page, "spine-lumbar");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.up();
    await expect(slotButton(page, "spine-lumbar"), `phase ${phase} of ${phases}`).toHaveAttribute("aria-expanded", "true");
    await pressInPlace(slotButton(page, "abdomen"));
    await expect(slotButton(page, "abdomen")).toHaveAttribute("aria-expanded", "true");
  }
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a pick brings its slot into view", async ({ page }, info) => {
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "reduce");
  await importMadeUp(page, LONG_RECORD);
  const legs = slotButton(page, "leg-right");
  const scrolled = (): Promise<number> => page.evaluate(() => window.scrollY);
  const listTop = (): Promise<number> => page.locator(".atlas-list").evaluate((list) => Math.round(list.getBoundingClientRect().top + window.scrollY));
  // The place is found the way a person would, by looking for where the pointer
  // changes: from the feet and up along the person's right leg.
  const pickRightLeg = async (): Promise<void> => {
    const box = await figure(page).boundingBox();
    if (box === null) throw new Error("The figure has no box.");
    for (let up = 0.04; up < 0.6; up += 0.02) {
      await page.mouse.move(box.x + box.width * 0.37, box.y + box.height * (1 - up));
      await settled(page);
      if ((await cursor(page)) !== "pointer") continue;
      await page.mouse.down();
      await page.mouse.up();
      return;
    }
    throw new Error("No place was found on the figure.");
  };

  const sizes = info.project.name === "mobile" ? [{ width: 375, height: 812 }, { width: 320, height: 640 }] : [{ width: 1440, height: 900 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.goto("/#/oversikt");
    await page.goto("/#/kropp");
    await expect3d(page);
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    // Below the figure, the list stays where it is when the figure changes.
    const top = await listTop();
    await flatButton(page).click();
    await expect(figure(page)).toHaveAttribute("data-view", "2d");
    expect(await listTop()).toBe(top);
    await bodyButton(page).click();
    await expect3d(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (info.project.name === "mobile") await figure(page).evaluate((frame) => frame.scrollIntoView({ block: "nearest" }));
    await expect(legs).not.toBeInViewport();
    await pickRightLeg();
    await expect(legs).toHaveAttribute("aria-expanded", "true");
    await expect(openSlots(page)).toHaveCount(1);
    await expect(legs).toBeInViewport();
    expect(await scrolled()).toBeGreaterThan(0);
    // A pick does not take the focus anywhere.
    await expect(legs).not.toBeFocused();
  }

  // Beside the figure the slot can also be above, and the long open one below
  // it closes at the same time.
  if (info.project.name === "desktop") {
    const head = slotButton(page, "head");
    await slotOf(page, "leg-right").evaluate((slot) => slot.scrollIntoView({ block: "center" }));
    await expect(head).not.toBeInViewport();
    await settled(page);
    const { x, y } = await endOf(page, "head");
    await page.mouse.click(x, y);
    await expect(head).toHaveAttribute("aria-expanded", "true");
    await expect(head).toBeInViewport();
  }
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test.describe("without the service worker", () => {
  // It has the model and every chunk stored, and would answer for them.
  test.use({ serviceWorkers: "block" });

  test("body: the threads go around words that change before the body is there", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "A phone has no threads.");
    await needs3d(page);
    const offOrigin = await guardNetwork(page);
    const errors = guardErrors(page);
    await setMotion(page, "reduce");
    let arrive = (): void => undefined;
    const arrived = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    await page.route("**/models/body.glb", async (route) => {
      await arrived;
      await route.continue();
    });
    await openBody(page);
    // The page keeps its height, so nothing but the words can be what is seen.
    await page.evaluate(() => document.body.style.setProperty("height", "3000px"));
    await expectHoles(page);
    for (let round = 0; round < 2; round += 1) {
      await pressInPlace(flatButton(page));
      await expect(bodyButton(page)).toBeVisible();
      await expectHoles(page);
      await pressInPlace(bodyButton(page));
      await expect(flatButton(page)).toBeVisible();
      await expect(figure(page)).toHaveAttribute("data-view", "2d");
      await expectHoles(page);
    }
    arrive();
    await expect3d(page);
    await expectHoles(page);
    expect(errors).toEqual([]);
    expect(offOrigin).toEqual([]);
  });

  test("overview: nothing of the 3D body is fetched", async ({ page }) => {
    await needs3d(page);
    const offOrigin = await guardNetwork(page);
    const errors = guardErrors(page);
    const fetched: string[] = [];
    page.on("request", (request) => {
      if (/BodyModel|body\.glb/.test(request.url())) fetched.push(request.url());
    });
    await page.reload();
    // The first screen shows a body too, and that one is pictures.
    await expectStill(page, 0);
    await page.locator(".entry-niche").click();
    await expectStill(page, 12);
    await page.waitForLoadState("networkidle");
    expect(fetched).toEqual([]);
    await importMadeUp(page, LONG_RECORD);
    const card = page.getByRole("region", { name: "Var i kroppen" });
    await expect(card.locator("[data-place]").first()).toBeVisible();
    // Whatever can be pressed here leads away from the card, not into it.
    await expect(card.getByRole("button")).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    expect(fetched).toEqual([]);
    // The body screen fetches both, so there was something to hear.
    await card.getByRole("link", { name: "Se hela kroppen", exact: true }).click();
    await expect.poll(() => fetched.length, { timeout: 20_000 }).toBe(2);
    expect(errors).toEqual([]);
    expect(offOrigin).toEqual([]);
  });

  for (const file of ["**/models/body.glb", "**/assets/BodyModel-*.js"]) {
    test(`body: 3D that cannot load leaves the list, ${file}`, async ({ page }, info) => {
      await needs3d(page);
      const offOrigin = await guardNetwork(page);
      const errors = guardErrors(page);
      let stopped = 0;
      await page.route(file, (route) => {
        stopped += 1;
        return route.abort();
      });
      await openBody(page);
      await expect.poll(() => stopped, { timeout: 20_000 }).toBeGreaterThan(0);
      await expect(flatButton(page)).toHaveCount(0);
      await expect(bodyButton(page)).toHaveCount(0);
      await expect(figure(page)).toHaveAttribute("data-view", "2d");
      await expect(figure(page).locator("canvas")).toHaveCount(0);
      await slotButton(page, "spine-lumbar").click();
      await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
      if (info.project.name === "desktop") await expectThreadsInPlace(page, 6);

      // The same the next time.
      await page.goto("/#/oversikt");
      await page.goto("/#/kropp/head");
      await expect(slotButton(page, "head")).toHaveAttribute("aria-expanded", "true");
      await expect(flatButton(page)).toHaveCount(0);
      await expect(figure(page)).toHaveAttribute("data-view", "2d");
      expect(errors).toEqual([]);
      expect(offOrigin).toEqual([]);
    });
  }
});

test("body: a browser without WebGL gets the flat figure and no choice", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  const chunks: string[] = [];
  page.on("request", (request) => chunks.push(request.url()));
  await openBody(page);
  await expect(figure(page)).toHaveAttribute("data-view", "2d");
  await expect(flatButton(page)).toHaveCount(0);
  await expect(bodyButton(page)).toHaveCount(0);
  await slotButton(page, "head").click();
  await expect(slotButton(page, "head")).toHaveAttribute("aria-expanded", "true");
  if (info.project.name === "desktop") await expectThreadsInPlace(page, 6);
  expect(chunks.filter((url) => url.includes("BodyModel") || url.includes("body.glb"))).toEqual([]);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a browser that throws when it is asked for WebGL gets the flat figure and no choice", async ({ page }, info) => {
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => {
      throw new Error("No context is given out here.");
    };
  });
  await page.reload();
  const chunks: string[] = [];
  page.on("request", (request) => chunks.push(request.url()));
  await openBody(page);
  await expect(figure(page)).toHaveAttribute("data-view", "2d");
  await expect(flatButton(page)).toHaveCount(0);
  await expect(bodyButton(page)).toHaveCount(0);
  await slotButton(page, "head").click();
  await expect(slotButton(page, "head")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".atlas-slot")).toHaveCount(5);
  if (info.project.name === "desktop") await expectThreadsInPlace(page, 6);
  expect(chunks.filter((url) => url.includes("BodyModel") || url.includes("body.glb"))).toEqual([]);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a lost drawing context leaves the flat figure", async ({ page }, info) => {
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await openBody(page);
  await expect3d(page);
  await slotButton(page, "spine-lumbar").click();
  await figure(page)
    .locator("canvas")
    .evaluate((canvas) => {
      if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Not a canvas.");
      canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    });
  await expect(figure(page)).toHaveAttribute("data-view", "2d");
  await expect(figure(page).locator("canvas")).toHaveCount(0);
  await expect(flatButton(page)).toHaveCount(0);
  await expect(bodyButton(page)).toHaveCount(0);
  await expect(slotButton(page, "spine-lumbar")).toHaveAttribute("aria-expanded", "true");
  if (info.project.name === "desktop") await expectThreadsInPlace(page, 6);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: a drawing context lost in the middle of a turn leaves no threads behind", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "A phone has no threads.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  await setMotion(page, "no-preference");
  // Asked for before the canvas is there, so it runs first in every frame: the
  // body then gets to draw once more between the loss and what React makes of it.
  await page.evaluate(() => {
    const step = (): void => {
      requestAnimationFrame(step);
      if (!document.documentElement.hasAttribute("data-lose")) return;
      document.documentElement.removeAttribute("data-lose");
      document.querySelector(".atlas-frame canvas")?.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    };
    requestAnimationFrame(step);
  });
  await openBody(page);
  await expect3d(page);
  await sideButton(page, "Bakifrån").click();
  await page.evaluate(() => document.documentElement.setAttribute("data-lose", ""));
  await expect(figure(page)).toHaveAttribute("data-view", "2d");
  await settled(page);
  await expectThreadsInPlace(page, 6);
  await expect(threadOf(page, "spine-lumbar")).toHaveAttribute("data-away", "true");
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("body: leaving the screen leaves nothing running", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Measured once.");
  await needs3d(page);
  const offOrigin = await guardNetwork(page);
  const errors = guardErrors(page);
  const said: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "info") said.push(message.text());
  });
  await page.addInitScript(() => {
    const contexts: WebGL2RenderingContext[] = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
      const context = getContext.apply(this, args);
      if (context instanceof WebGL2RenderingContext && !contexts.includes(context)) contexts.push(context);
      return context;
    } as typeof getContext;
    let frames = 0;
    const requestFrame = window.requestAnimationFrame;
    window.requestAnimationFrame = (callback) => {
      frames += 1;
      return requestFrame(callback);
    };
    Object.assign(window, { drawn: () => ({ all: contexts.length, live: contexts.filter((context) => !context.isContextLost()).length, frames }) });
  });
  type Drawn = { all: number; live: number; frames: number };
  const drawn = (): Promise<Drawn> => page.evaluate(() => (window as unknown as { drawn: () => Drawn }).drawn());

  // Motion on, so the body draws all the time it is there.
  await setMotion(page, "no-preference");
  await page.reload();
  await openBody(page);
  for (let visit = 0; visit < 5; visit += 1) {
    await page.goto("/#/kropp/spine-lumbar");
    await expect3d(page);
    await page.goto("/#/oversikt");
    await expect(figure(page)).toHaveCount(0);
    await expect.poll(async () => (await drawn()).live, { timeout: 20_000 }).toBe(0);
  }
  expect((await drawn()).all).toBeGreaterThanOrEqual(5);
  await expect(page.locator("canvas")).toHaveCount(0);
  await settled(page);
  const before = (await drawn()).frames;
  await page.waitForTimeout(500);
  expect((await drawn()).frames).toBe(before);
  // three says so itself when fiber lets go of a context, which is the point.
  expect(said.filter((text) => /too many|context/i.test(text) && !text.includes("THREE.WebGLRenderer: Context Lost"))).toEqual([]);
  expect(errors).toEqual([]);
  expect(offOrigin).toEqual([]);
});

test("budget: the first JavaScript stays under 250 kB gzip", async ({ page: _page }, info) => {
  test.skip(info.project.name !== "desktop", "Measured once.");
  const assets = join(here, "../dist/assets");
  const entry = readdirSync(assets).filter((name) => /^index-.*\.js$/.test(name));
  expect(entry.length).toBe(1);
  const size = gzipSync(readFileSync(join(assets, entry[0] ?? ""))).length;
  expect(size).toBeLessThan(250 * 1024);
});
