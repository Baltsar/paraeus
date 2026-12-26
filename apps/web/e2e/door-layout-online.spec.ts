import { expect, test, type Page, type TestInfo } from "@playwright/test";

// The door must fit the window at the sizes people use: nothing wider than the screen, the
// first button in the first view, and the last picture's buttons inside it.

const SIZES: ReadonlyArray<readonly [number, number]> = [
  [375, 812],
  [390, 844],
  [760, 800],
  [845, 790],
  [1000, 790],
  [1280, 800],
  [1440, 900],
];
const PARTS = [".open", ".panel--word", ".moment", ".pile", ".panel--ask", ".yours", ".panel--table", ".unknown", ".panel--end", ".foot"];

// These checks set their own sizes, so the phone project would only repeat the desktop run.
const desktopOnly = (info: TestInfo): void => {
  test.skip(info.project.name !== "online-desktop", "runs once, at its own sizes");
};

const openDoor = async (page: Page, width: number, height: number, path = "/"): Promise<void> => {
  await page.setViewportSize({ width, height });
  await page.goto(path);
  await expect(page.locator("#door")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
};

// Runs in the page: the texts and controls of one part that reach past the window's sides.
const cut = (selector: string): string[] => {
  const part = document.querySelector(`#door ${selector}`);
  if (part === null) return [`no ${selector}`];
  window.scrollTo({ top: part.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
  const width = document.documentElement.clientWidth;
  return Array.from(part.querySelectorAll("h1, h2, p, dt, dd, a, button, blockquote"))
    .filter((element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && (box.left < -0.5 || box.right > width + 0.5);
    })
    .map((element) => `${selector}: ${(element.textContent ?? "").trim().slice(0, 40)}`);
};

test.describe("door layout", () => {
  for (const path of ["/", "/english"]) {
    for (const [width, height] of SIZES) {
      test(`door: ${path} at ${width} x ${height} fits the window, part by part`, async ({ page }, info) => {
        desktopOnly(info);
        await openDoor(page, width, height, path);
        await expect(page.locator("#door .open .button")).toBeInViewport({ ratio: 1 });
        const found: string[] = [];
        for (const part of PARTS) found.push(...(await page.evaluate(cut, part)));
        expect(found).toEqual([]);
        const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(wider).toBe(0);
      });
    }
  }

  test("door: on a phone the last picture's three buttons are tall enough to tap", async ({ page }, info) => {
    desktopOnly(info);
    await openDoor(page, 375, 812);
    const heights = await page.locator("#door .end__buttons .button").evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
    expect(heights).toHaveLength(3);
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(44);
  });
});

test.describe("door keyboard", () => {
  const focusRing = async (page: Page): Promise<{ style: string; width: number }> =>
    page.evaluate(() => {
      const el = document.activeElement;
      if (el === null) {
        return { style: "none", width: 0 };
      }
      const style = window.getComputedStyle(el);
      return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
    });

  const tabTo = async (page: Page, name: string): Promise<void> => {
    for (let presses = 0; presses < 30; presses++) {
      await page.keyboard.press("Tab");
      const text = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
      if (text === name) {
        return;
      }
    }
    throw new Error(`Tab never reached "${name}"`);
  };

  test("door: the keyboard shows where it is, on the first button, a word and the last button", async ({ page }, info) => {
    desktopOnly(info);
    await openDoor(page, 1280, 800);
    for (const name of ["Prova med en påhittad journal", "misstänkt", "Prova demon"]) {
      await tabTo(page, name);
      const ring = await focusRing(page);
      expect(ring.style, name).not.toBe("none");
      expect(ring.width, name).toBeGreaterThanOrEqual(2);
    }
  });
});
