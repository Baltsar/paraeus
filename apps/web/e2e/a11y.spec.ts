import { expect, test, type Page } from "@playwright/test";

// The normal build, on the desktop and mobile projects. The door is not in
// that build, and this file is not one of the online or local-model projects.
// Nothing may leave the machine: another origin fails the test, and so does
// any request under /api/, which this build does not have.

type Stop = {
  id: number;
  name: string;
  top: number;
  left: number;
  atlas: boolean;
  slot: boolean;
  side: boolean;
  savebar: boolean;
  // Controls in one suggestion row. 0 when the stop is not in such a row.
  group: number;
  focusSeen: boolean;
};

// Two controls whose tops differ by less than this are on one row.
const ROW = 24;

async function guardNetwork(page: Page): Promise<string[]> {
  const offOrigin: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol === "data:" || url.protocol === "blob:") return;
    if ((url.hostname !== "localhost" && url.hostname !== "127.0.0.1") || url.pathname.startsWith("/api/")) offOrigin.push(request.url());
  });
  return offOrigin;
}

function guardErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

// Exposed headings only. A print-only heading is display:none. A modal dialog
// leaves the page behind it out of reach, and getByRole still lists those
// headings, so an open dialog is the whole tree for this check.
async function expectHeadings(page: Page): Promise<void> {
  const levels = await page.evaluate(() => {
    const openDialog = document.querySelector("dialog[open]");
    const shown = (element: HTMLElement): boolean => {
      if (openDialog !== null && !openDialog.contains(element)) return false;
      if (element.closest("[aria-hidden='true'], [hidden]")) return false;
      for (let node: HTMLElement | null = element; node !== null; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") return false;
      }
      return true;
    };
    return [...document.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6, [role='heading']")].flatMap((heading) => {
      if (!shown(heading)) return [];
      const aria = heading.getAttribute("aria-level");
      const fromTag = /^H([1-6])$/.exec(heading.tagName)?.[1];
      return [Number(aria ?? fromTag ?? "0")];
    });
  });
  expect(levels.filter((level) => level === 1), `heading levels ${levels.join(", ")}`).toHaveLength(1);
  let previous = 0;
  for (const level of levels) {
    expect(level, `heading jump ${previous} -> ${level} in ${levels.join(", ")}`).toBeGreaterThan(0);
    expect(level, `heading jump ${previous} -> ${level} in ${levels.join(", ")}`).toBeLessThanOrEqual(previous + 1);
    previous = level;
  }
}

async function expectImages(page: Page): Promise<void> {
  const missing = await page.locator("img").evaluateAll((images) =>
    images.filter((image) => !image.hasAttribute("alt")).map((image) => image.getAttribute("src") ?? image.outerHTML.slice(0, 80)),
  );
  expect(missing).toEqual([]);
}

// aria-hidden, hidden and inert controls are not in the accessibility tree.
async function expectNames(page: Page): Promise<void> {
  const controls = page.locator("button, input:not([type='hidden']), select, textarea");
  const count = await controls.count();
  for (let index = 0; index < count; index += 1) {
    const control = controls.nth(index);
    const exposed = await control.evaluate((element) => {
      if (!(element instanceof HTMLElement)) return false;
      if (element.closest("[aria-hidden='true'], [hidden], [inert]")) return false;
      const openDialog = document.querySelector("dialog[open]");
      if (openDialog !== null && !openDialog.contains(element)) return false;
      // display:none on an ancestor does not change the element's own display.
      for (let node: HTMLElement | null = element; node !== null; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") return false;
      }
      return true;
    });
    if (!exposed) continue;
    const markup = await control.evaluate((element) => element.outerHTML.slice(0, 180));
    await expect(control, markup).toHaveAccessibleName(/\S/);
  }
}

// Where the focused control is, and whether its own outline or shadow is visible.
// Positions are the visual ones, including scroll, so a two-column layout is
// judged by where it sits and not by its offset parent.
async function readStop(page: Page): Promise<Stop | null> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement) || element === document.body || element === document.documentElement) return null;
    const bag = window as Window & { __a11ySeq?: number; __a11yGroup?: number };
    if (element.dataset.a11yId === undefined) {
      bag.__a11ySeq = (bag.__a11ySeq ?? 0) + 1;
      element.dataset.a11yId = String(bag.__a11ySeq);
    }
    const group = element.closest(".my-row, .ask-row");
    let groupId = 0;
    if (group instanceof HTMLElement) {
      if (group.dataset.a11yGroup === undefined) {
        bag.__a11yGroup = (bag.__a11yGroup ?? 0) + 1;
        group.dataset.a11yGroup = String(bag.__a11yGroup);
      }
      groupId = Number(group.dataset.a11yGroup);
    }
    const style = getComputedStyle(element);
    const ownOutline = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
    const ownShadow = style.boxShadow !== "none";
    // The intake field clears its own outline. The ring is the box around it,
    // painted with the same verdigris the rest of the app uses for focus.
    const box = element.closest(".intake-box");
    const intakeRing = box instanceof HTMLElement && getComputedStyle(box).boxShadow.includes("63, 111, 95");
    // A dialog scrolls itself, and the page behind it does not. Adding each
    // ancestor's scroll turns the viewport box back into layout order.
    const rect = element.getBoundingClientRect();
    let top = rect.top;
    let left = rect.left;
    for (let node = element.parentElement; node !== null; node = node.parentElement) {
      top += node.scrollTop;
      left += node.scrollLeft;
    }
    const label = element.getAttribute("aria-label") ?? element.innerText.replace(/\s+/g, " ").trim();
    return {
      id: Number(element.dataset.a11yId),
      name: label.slice(0, 80) || element.tagName.toLowerCase(),
      top,
      left,
      atlas: element.closest(".atlas-stage") !== null,
      slot: element.closest(".atlas-slot h2") !== null,
      side: element.closest(".overview-side") !== null,
      savebar: element.closest(".savebar") !== null,
      group: groupId,
      focusSeen: ownOutline || ownShadow || intakeRing,
    };
  });
}

// Tab from the start of the page, or once around a modal. The body view's
// places are one list from head to feet, drawn in two columns, so a pair of
// stops that are both in the atlas is not required to read left to right.
async function expectTabOrder(page: Page): Promise<Stop[]> {
  const dialog = page.locator("dialog[open]");
  if ((await dialog.count()) > 0) {
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
  } else {
    // Blur keeps the last focused control as the place Tab continues from, so a
    // screen that moved focus to main would skip the header. The document itself
    // is before every control.
    await page.evaluate(() => {
      const root = document.documentElement;
      root.tabIndex = -1;
      root.focus();
    });
  }
  const stops: Stop[] = [];
  const seen = new Set<number>();
  const first = await readStop(page);
  if (first === null) {
    await page.keyboard.press("Tab");
  }
  for (let step = 0; step < 400; step += 1) {
    const stop = step === 0 && first !== null ? first : await readStop(page);
    if (stop === null) break;
    if (seen.has(stop.id)) break;
    seen.add(stop.id);
    stops.push(stop);
    await page.keyboard.press("Tab");
  }
  expect(stops.length, "no tab stop").toBeGreaterThan(0);
  expect(stops.length, "tab walk did not finish").toBeLessThan(400);

  const missed = await page.evaluate(() => {
    const tabbable = (element: HTMLElement): boolean => {
      // A modal dialog leaves the page underneath out of the tab order. The :inert
      // selector is not available in the browser this suite runs, so an open
      // dialog stands in for it: the note sheet is shown with showModal.
      const openDialog = document.querySelector("dialog[open]");
      if (element.closest("[aria-hidden='true'], [hidden], [inert]")) return false;
      if (openDialog !== null && !openDialog.contains(element)) return false;
      if (element instanceof HTMLInputElement && (element.type === "hidden" || element.disabled)) return false;
      if (element.tabIndex < 0) return false;
      for (let node: HTMLElement | null = element; node !== null; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") return false;
      }
      if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
        return !element.disabled;
      }
      if (element instanceof HTMLAnchorElement) return element.hasAttribute("href");
      return element.tagName === "SUMMARY" || element.tabIndex >= 0;
    };
    return [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [tabindex]")].flatMap((element) => {
      if (!tabbable(element) || element.dataset.a11yId !== undefined) return [];
      const label = element.getAttribute("aria-label") ?? element.innerText.replace(/\s+/g, " ").trim();
      return [label.slice(0, 80) || element.tagName.toLowerCase()];
    });
  });
  expect(missed, "not reached by Tab").toEqual([]);

  const dim = stops.filter((stop) => !stop.focusSeen).map((stop) => stop.name);
  expect(dim, "focused without an outline or a shadow").toEqual([]);

  const problems: string[] = [];
  for (let earlierAt = 0; earlierAt < stops.length; earlierAt += 1) {
    for (let laterAt = earlierAt + 1; laterAt < stops.length; laterAt += 1) {
      const earlier = stops[earlierAt];
      const later = stops[laterAt];
      if (earlier === undefined || later === undefined) continue;
      // The atlas is one list, head to feet, drawn in two columns. The overview
      // reads down the main column and then the side column, which starts higher
      // on the screen. The save bar stays on screen and comes after the page.
      // One suggestion is a single row: its action lines up with the question,
      // and the note's name sits on the line under that, so the action's box
      // starts higher than the link that comes before it.
      if (earlier.atlas && later.atlas) continue;
      if (later.side && !earlier.side) continue;
      if (later.savebar && !earlier.savebar) continue;
      if (earlier.group !== 0 && earlier.group === later.group) continue;
      const dy = later.top - earlier.top;
      const sameRow = Math.abs(dy) <= ROW;
      if (dy < -ROW || (sameRow && later.left + 8 < earlier.left)) {
        problems.push(`${earlier.name} (${Math.round(earlier.top)},${Math.round(earlier.left)}) then ${later.name} (${Math.round(later.top)},${Math.round(later.left)})`);
      }
    }
  }
  expect(problems.slice(0, 12), stops.map((stop) => `${stop.name} (${Math.round(stop.top)},${Math.round(stop.left)})`).join(" | ")).toEqual([]);

  // The body places stay one list in the tab order, head to feet, even where
  // the two columns draw a later place higher up.
  const slotOrder = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".atlas-slot h2 > button")]
      .filter((element) => element.dataset.a11yId !== undefined)
      .map((element) => Number(element.dataset.a11yId)),
  );
  expect(stops.filter((stop) => stop.slot).map((stop) => stop.id)).toEqual(slotOrder);
  return stops;
}

async function audit(page: Page): Promise<Stop[]> {
  await expect(page.locator("html")).toHaveAttribute("lang", /[a-z]{2}/);
  await expectHeadings(page);
  await expectImages(page);
  await expectNames(page);
  return expectTabOrder(page);
}

async function openMadeUp(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Prova med en påhittad journal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Var journalen nämner kroppen" })).toBeVisible();
}

test.describe("screen reader and keyboard", () => {
  test.describe.configure({ timeout: 120_000 });
  let errors: string[] = [];
  let offOrigin: string[] = [];

  test.beforeEach(async ({ page }) => {
    errors = guardErrors(page);
    offOrigin = await guardNetwork(page);
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
    expect(offOrigin).toEqual([]);
  });

  test("the start", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Du får läsa din journal. Nu kan du förstå den." })).toBeVisible();
    await audit(page);
  });

  test("the language list", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Språk: / }).click();
    await expect(page.getByRole("button", { name: "Svenska", exact: true })).toBeVisible();
    const stops = await audit(page);
    expect(stops.some((stop) => stop.name.includes("العربية"))).toBe(false);
    expect(await page.locator(".language-soon").first().evaluate((element) => element.tabIndex)).toBe(-1);
  });

  test("about", async ({ page }) => {
    await page.goto("/#/om");
    await expect(page.getByRole("heading", { level: 1, name: "Om Paraeus" })).toBeVisible();
    await audit(page);
  });

  test("paste", async ({ page }) => {
    await page.goto("/#/klistra-in");
    await expect(page.getByRole("heading", { level: 1, name: "Klistra in en anteckning" })).toBeVisible();
    await audit(page);
  });

  test("import", async ({ page }) => {
    await page.goto("/#/hamta");
    await expect(page.getByRole("heading", { level: 1, name: "Hämta hela journalen" })).toBeVisible();
    await audit(page);
  });

  test("the body of the made-up record", async ({ page }) => {
    await openMadeUp(page);
    await audit(page);
  });

  test("the overview of the made-up record", async ({ page }) => {
    await openMadeUp(page);
    await page.getByRole("link", { name: "Översikt", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Alla anteckningar" })).toBeVisible();
    await audit(page);
  });

  test("questions on the made-up record", async ({ page }) => {
    await openMadeUp(page);
    await page.getByRole("link", { name: "Frågor", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Mina frågor" })).toBeVisible();
    await audit(page);
  });

  test("a note over the overview", async ({ page }) => {
    await openMadeUp(page);
    await page.getByRole("link", { name: "Översikt", exact: true }).click();
    await page.getByRole("link", { name: /Röntgensvar, 6 maj 2025/ }).first().click();
    const sheet = page.locator("dialog.note-sheet");
    await expect(sheet.getByRole("heading", { level: 1, name: "Röntgensvar" })).toBeVisible();
    await audit(page);
  });
});
