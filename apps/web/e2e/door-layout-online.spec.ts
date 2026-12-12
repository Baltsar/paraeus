import { expect, test, type Page, type TestInfo } from "@playwright/test";

// The story's texts, notes and tags must never sit on top of each other, nor be cut by the
// window, at the sizes people use. Ported from the design canvas's
// layout check, which ran the canvas in an iframe; here the page itself is driven at each size.

const SIZES: ReadonlyArray<readonly [number, number]> = [
  [375, 812],
  [390, 844],
  [760, 800],
  [845, 790],
  [999, 790],
  [1000, 790],
  [1280, 800],
  [1440, 900],
];
const STEP = 30;

type Findings = { clip: string[]; text: string[]; rest: string[] };

// Runs in the page. The three lists name what collides, so a failure says where to look.
const check = (step: number): Promise<Findings> =>
  (async (): Promise<Findings> => {
    const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const tight = (el: Element): DOMRect => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect();
    };
    const shown = (el: Element): boolean => {
      for (let e: Element | null = el; e !== null && e !== document.body; e = e.parentElement) {
        const style = window.getComputedStyle(e);
        if (style.display === "none" || style.visibility === "hidden") {
          return false;
        }
      }
      return true;
    };
    const label = (el: Element): string => (el.textContent ?? "").trim().slice(0, 18);
    type Box = { t: string; r: DOMRect };
    const texts = (): Box[] => {
      const boxes: Box[] = [];
      document.querySelectorAll(".layer p, .layer h1, .layer h2, .layer a").forEach((el) => {
        if (el.closest(".sr") || !shown(el) || el.parentElement?.closest(".layer p, .layer h1, .layer h2")) {
          return;
        }
        const r = tight(el);
        if (r.bottom > 0 && r.top < vh && r.width > 0) {
          boxes.push({ t: label(el), r });
        }
      });
      return boxes;
    };
    const overlays = (): Box[] =>
      [...document.querySelectorAll(".tags.on .tag, .note.on .label")].map((el) => ({
        t: `[${label(el)}]`,
        r: el.getBoundingClientRect(),
      }));
    const hit = (p: DOMRect, q: DOMRect): boolean =>
      Math.min(p.right, q.right) - Math.max(p.left, q.left) > 4 &&
      Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4;
    const top = (id: string): number => {
      const el = document.getElementById(id);
      if (el === null) {
        throw new Error(`#${id} is missing`);
      }
      return el.getBoundingClientRect().top + window.scrollY;
    };

    const clip: string[] = [];
    document.querySelectorAll(".tag, .note .label").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.left < 8 || r.right > vw - 8) {
        clip.push(label(el));
      }
    });

    const text = new Set<string>();
    for (let y = 0; y <= top("s6"); y += step) {
      window.scrollTo(0, y);
      await sleep(60);
      const boxes = texts();
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          if (a !== undefined && b !== undefined && hit(a.r, b.r)) {
            text.add(`${a.t} X ${b.t}`);
          }
        }
      }
    }

    const rest: string[] = [];
    const turn = document.getElementById("s4");
    if (turn === null) {
      throw new Error("#s4 is missing");
    }
    const span = turn.offsetHeight - vh;
    const spots: ReadonlyArray<readonly [string, number]> = [
      ["s1", 0],
      ["s2", 0],
      ["s3", 0],
      ["s4", 0],
      ["s4", Math.round(span * 0.8)],
      ["s4", Math.round(span * 0.9)],
      ["s5", 0],
    ];
    for (const [id, offset] of spots) {
      window.scrollTo(0, top(id) + offset);
      await sleep(700);
      const boxes = texts();
      const shownOverlays = overlays();
      for (const overlay of shownOverlays) {
        for (const box of boxes) {
          if (hit(overlay.r, box.r)) {
            rest.push(`${id}+${offset}: ${overlay.t} under ${box.t}`);
          }
        }
      }
      if (shownOverlays.length === 0 && id !== "s4") {
        rest.push(`${id}: no overlay shown`);
      }
    }
    return { clip, text: [...text], rest };
  })();

// These checks set their own sizes, so the phone project would only repeat the desktop run.
const desktopOnly = (info: TestInfo): void => {
  test.skip(info.project.name !== "online-desktop", "runs once, at its own sizes");
};

const openDoor = async (page: Page, width: number, height: number): Promise<void> => {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(page.locator("#door")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
};

test.describe("door layout", () => {
  // The turn and the notes as people see them, not the reduced-motion stills.
  test.use({ reducedMotion: "no-preference" });

  for (const [width, height] of SIZES) {
    test(`door: at ${width} x ${height} no text, note or tag sits on another or off the edge`, async ({ page }, info) => {
      desktopOnly(info);
      test.setTimeout(180_000);
      await openDoor(page, width, height);
      const found = await page.evaluate(check, STEP);
      expect(found).toEqual({ clip: [], text: [], rest: [] });
    });
  }

  // On a phone the figure's legs fade out under the words; the bone must fade with them.
  test("door: on a phone the bone fades with the figure's legs", async ({ page }, info) => {
    desktopOnly(info);
    await openDoor(page, 375, 812);
    const masked = await page.evaluate(() => {
      const fig = document.querySelector("#door .fig");
      let el: Element | null = document.querySelector("#door img.bone");
      while (el !== null && el !== fig) {
        const style = window.getComputedStyle(el);
        const mask = style.getPropertyValue("mask-image") || style.getPropertyValue("-webkit-mask-image");
        if (mask !== "" && mask !== "none") return true;
        el = el.parentElement;
      }
      return false;
    });
    expect(masked).toBe(true);
  });

  // The app's view inside the window, whole, and clear of the last screen's words.
  const boxOf = (page: Page, selector: string): Promise<{ top: number; bottom: number; left: number; right: number }> =>
    page.evaluate((query) => {
      const el = document.querySelector(query);
      if (el === null) throw new Error(`no ${query}`);
      const { top, bottom, left, right } = el.getBoundingClientRect();
      return { top, bottom, left, right };
    }, selector);

  const scrollToScreen = (page: Page, id: string, share: number): Promise<void> =>
    page.evaluate(
      ([screen, part]) => {
        const el = document.getElementById(screen);
        if (el === null) throw new Error(`no #${screen}`);
        const top = el.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight) * part, behavior: "instant" });
      },
      [id, share] as const,
    );

  // Every size: on the last screen the light arch under the light words would hide them.
  for (const [width, height] of SIZES) {
    test(`door: the view fits the window at ${width} x ${height}`, async ({ page }, info) => {
      desktopOnly(info);
      await openDoor(page, width, height);
      await expect
        .poll(() => page.evaluate(() => (document.querySelector<HTMLImageElement>("#door img.atlas")?.naturalWidth ?? 0) > 0))
        .toBe(true);

      await scrollToScreen(page, "vyn", 1);
      await page.waitForTimeout(1000);
      await expect(page.locator("#door .fig")).toHaveAttribute("data-change", "view");
      const inView = await boxOf(page, "#door img.atlas");
      expect(inView.top).toBeGreaterThanOrEqual(0);
      expect(inView.bottom).toBeLessThanOrEqual(height);
      expect(inView.left).toBeGreaterThanOrEqual(0);
      expect(inView.right).toBeLessThanOrEqual(width);

      await scrollToScreen(page, "s6", 0);
      await page.waitForTimeout(1000);
      const atEnd = await boxOf(page, "#door img.atlas");
      for (const corner of ["#s6 .tl", "#s6 .br", "#s6 .bl"]) {
        const words = await boxOf(page, corner);
        const across = Math.min(atEnd.right, words.right) - Math.max(atEnd.left, words.left);
        const down = Math.min(atEnd.bottom, words.bottom) - Math.max(atEnd.top, words.top);
        expect(Math.min(across, down), corner).toBeLessThanOrEqual(4);
      }
    });
  }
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
    for (let presses = 0; presses < 20; presses++) {
      await page.keyboard.press("Tab");
      const text = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
      if (text === name) {
        return;
      }
    }
    throw new Error(`Tab never reached "${name}"`);
  };

  test("door: the keyboard shows where it is, on the way in and at the end", async ({ page }, info) => {
    desktopOnly(info);
    await openDoor(page, 1280, 800);
    await tabTo(page, "Eller prova direkt");
    const first = await focusRing(page);
    expect(first.style).not.toBe("none");
    expect(first.width).toBeGreaterThanOrEqual(2);

    await page.evaluate(() => document.getElementById("s6")?.scrollIntoView());
    await expect(page.locator(".door .page")).toHaveClass(/\bink\b/);
    await tabTo(page, "Prova med en påhittad journal");
    const last = await focusRing(page);
    expect(last.style).not.toBe("none");
    expect(last.width).toBeGreaterThanOrEqual(2);
    await expect(page.locator(".door .page")).toHaveClass(/\bink\b/);
  });
});
