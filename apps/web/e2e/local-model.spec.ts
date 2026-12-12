import { spawn, type ChildProcessByStdio } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { expect, test, type Locator, type Page } from "@playwright/test";

// These flows run only in the local-desktop and local-mobile projects, against
// the build made with PARAEUS_BUILD=local and served on localhost:4174, the one
// origin the stub and the real server answer. The model is the stub in
// tools/model, started and stopped here, so what it says is known.

const here = dirname(fileURLToPath(import.meta.url));
const STUB = join(here, "../../../tools/model/stub.mjs");
const MODEL_HOST = "127.0.0.1";
const MODEL_PORT = 8099;
const MODEL_ORIGIN = `http://${MODEL_HOST}:${MODEL_PORT}`;
const SLOW_MS = 4000;
const APP_ORIGIN = "http://localhost:4174";

// Made-up text in the shape a copied 1177 note has. Never real data.
const PASTED_NOTE = [
  "Datum 3 november 2025, anteckningstyp Besöksanteckning, antecknad av Eva Lind",
  "Kontaktorsak: Hjärtklappning sedan två veckor. Extrasystolier sedan tidigare.",
  "Bedömning: Hereditet för hjärtsjukdom. Telemetri över natten.",
].join("\n");

// What the stub says about every note, made up to fit the one above: three
// words of the note, one that is not in it, and one the filter drops because it
// judges. So the counts line is known: three explained, two not shown. The three
// note words stay out of the glossary, or the glossary would explain them first.
const ANSWER = [
  "Extrasystolier :: Extra slag i hjärtats rytm",
  "Hereditet :: Att en sjukdom finns i släkten",
  "Telemetri :: Övervakning av hjärtats rytm med en liten sändare",
  "Lungemboli :: En blodpropp i lungornas kärl",
  "Sinusrytm :: En normal och regelbunden hjärtrytm",
].join("\n");

const CHANGED = "Hjärtat övervakas med en sändare på bröstet";

// Only this build and the model on this computer may be reached: any other
// address fails the flow, and so does the loopback address on any other port.
const ALLOWED_ORIGINS = new Set([APP_ORIGIN, MODEL_ORIGIN]);

type Requests = { offOrigin: string[]; model: string[] };

function guardNetwork(page: Page): Requests {
  const requests: Requests = { offOrigin: [], model: [] };
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol === "data:" || url.protocol === "blob:") return;
    if (!ALLOWED_ORIGINS.has(url.origin)) requests.offOrigin.push(request.url());
    if (url.origin === MODEL_ORIGIN) requests.model.push(`${request.method()} ${url.pathname}`);
  });
  return requests;
}

// A screen that throws can still look right, so a flow fails on any error.
function guardErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

type Stub = { child: ChildProcessByStdio<null, Readable, Readable>; dir: string; log: string[]; orphan: () => void };

// Whatever answers on the model's port would answer instead of the stub, so the
// flows stop rather than read a note to it.
const portTaken = (): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = connect(MODEL_PORT, MODEL_HOST);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

const TAKEN = `Port ${MODEL_PORT} on ${MODEL_HOST} is already taken. The local-model flows start their own stub there; stop what runs on it (lsof -ti :${MODEL_PORT}) and run them again.`;

async function startStub(args: readonly string[]): Promise<Stub> {
  if (await portTaken()) throw new Error(TAKEN);
  const dir = mkdtempSync(join(tmpdir(), "paraeus-stub-"));
  const answer = join(dir, "answer.txt");
  writeFileSync(answer, `${ANSWER}\n`);
  const child = spawn(process.execPath, [STUB, answer, ...args], { stdio: ["ignore", "pipe", "pipe"] });
  // A worker that dies without its afterAll must not leave the port taken.
  const orphan = (): void => {
    child.kill("SIGTERM");
  };
  process.once("exit", orphan);
  const log: string[] = [];
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
  });
  child.stdout.setEncoding("utf8");
  await new Promise<void>((resolve, reject) => {
    let pending = "";
    let ready = false;
    const timer = setTimeout(() => reject(new Error(`The stub did not start within 10 s. ${stderr}`)), 10_000);
    child.stdout.on("data", (chunk: string) => {
      pending += chunk;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (!ready && line.startsWith(`Stub model on ${MODEL_ORIGIN}`)) {
          ready = true;
          clearTimeout(timer);
          resolve();
        } else if (line !== "") {
          log.push(line);
        }
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (!ready) reject(new Error(stderr.includes("already in use") ? TAKEN : `The stub stopped with code ${code}. ${stderr}`));
    });
  });
  return { child, dir, log, orphan };
}

async function stopStub(stub: Stub): Promise<void> {
  process.removeListener("exit", stub.orphan);
  if (stub.child.exitCode === null && stub.child.signalCode === null) {
    const exited = once(stub.child, "exit");
    stub.child.kill("SIGTERM");
    await exited;
  }
  rmSync(stub.dir, { recursive: true, force: true });
}

// Starts the stub before the group's flows and stops it after them. What it
// logged (method, path and status, never a body) is read through the getter.
function useStub(args: readonly string[]): () => readonly string[] {
  let stub: Stub | null = null;
  test.beforeAll(async () => {
    stub = await startStub(args);
  });
  test.afterAll(async () => {
    if (stub !== null) await stopStub(stub);
    stub = null;
  });
  return () => stub?.log ?? [];
}

// Pastes the made-up note the way a person would, and lands on it.
async function pasteNote(page: Page): Promise<void> {
  await page.goto("/");
  // The model answers only this origin, so the flows load the app as it.
  expect(new URL(page.url()).origin).toBe(APP_ORIGIN);
  await page.getByRole("main").getByRole("textbox", { name: "Lägg in din journal" }).fill(PASTED_NOTE);
  await page.getByRole("main").getByRole("button", { name: "Läs", exact: true }).click();
  await page.getByRole("button", { name: "Spara och visa" }).click();
  await expect(page).toHaveURL(/#\/anteckning\/[0-9a-f]{16}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
  await expect(page.locator(".note-sheet .record")).toContainText("Telemetri över natten.");
}

const aiSwitch = (page: Page): Locator => page.getByRole("button", { name: "Läs med AI på den här datorn" });
const aiWord = (page: Page, word: string): Locator => page.getByRole("button", { name: `${word} (förklarat av AI)`, exact: true });
const CALM_LINE = "AI på den här datorn svarar inte. Starta den med tools/model/start.sh.";

async function connectSrc(page: Page): Promise<string[]> {
  const policy = (await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content")) ?? "";
  return policy
    .split(";")
    .map((directive) => directive.trim())
    .filter((directive) => directive.startsWith("connect-src"));
}

test.describe("the test version's band", () => {
  const SV = "Testversion för granskning. Visa den inte för patienter.";
  const EN = "Test version for review. Do not show it to patients.";

  // A page of this build must never pass for the app a patient gets.
  const expectBandOnTop = async (page: Page, text: string): Promise<void> => {
    const band = page.locator(".test-band");
    await expect(band).toHaveText(text);
    await expect(band).toHaveAttribute("role", "note");
    const bandBox = await band.boundingBox();
    const topbarBox = await page.locator(".topbar").boundingBox();
    expect(bandBox?.y).toBe(0);
    expect(bandBox !== null && topbarBox !== null && bandBox.y + bandBox.height <= topbarBox.y).toBe(true);
  };

  test("local model: every screen says it is a test version for review", async ({ page }) => {
    const requests = guardNetwork(page);
    const errors = guardErrors(page);

    await page.goto("/");
    await expect(page.getByRole("main").getByRole("textbox", { name: "Lägg in din journal" })).toBeVisible();
    await expectBandOnTop(page, SV);

    await pasteNote(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectBandOnTop(page, SV);

    await page.goto("/#/granska");
    await expect(page.getByRole("heading", { level: 1, name: "Granskning" })).toBeVisible();
    await expectBandOnTop(page, SV);

    await page.goto("/#/om");
    await expect(page).toHaveURL(/#\/om$/);
    await expectBandOnTop(page, SV);

    // The About screen's own switch, which a phone shows too.
    await page.getByRole("main").getByRole("button", { name: "English", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectBandOnTop(page, EN);

    // The band asks nothing of the model.
    expect(requests.model).toEqual([]);
    expect(errors).toEqual([]);
    expect(requests.offOrigin).toEqual([]);
  });
});

test.describe("with the model answering", () => {
  const stubLog = useStub([]);

  test("local model: read, mark right, wrong and changed, and save the review", async ({ page }) => {
    const requests = guardNetwork(page);
    const errors = guardErrors(page);
    await pasteNote(page);
    expect(await connectSrc(page)).toEqual([`connect-src 'self' ${MODEL_ORIGIN}`]);

    // The note goes to the model only when the switch is pressed.
    await expect(aiSwitch(page)).toBeEnabled();
    expect(requests.model).toEqual([]);
    expect(stubLog()).toEqual([]);

    // The click itself must not stand in for the note: what reaches the model is the note's text.
    const sent = page.waitForRequest((request) => request.url() === `${MODEL_ORIGIN}/v1/chat/completions`);
    await aiSwitch(page).click();
    expect((await sent).postData() ?? "").toContain("Hjärtklappning sedan två veckor.");
    await expect(page.locator(".ai-line")).toHaveText("AI förklarade 3 ord. 2 svar visades inte. Se granskningen");
    await expect(aiSwitch(page)).toHaveCount(0);
    await expect(page.locator(".ai-mark")).toHaveCount(3);
    expect(requests.model).toEqual(["GET /health", "POST /v1/chat/completions"]);
    await expect.poll(stubLog).toContain("POST /v1/chat/completions 200");

    const explanation = page.locator(".explain");
    const marks = explanation.getByRole("group", { name: "Stämmer förklaringen?" });

    await aiWord(page, "Extrasystolier").click();
    await expect(explanation.locator("p").first()).toHaveText("Extrasystolier: Extra slag i hjärtats rytm");
    await expect(explanation.getByText("AI på din dator · test · kan vara fel")).toBeVisible();
    await marks.getByRole("button", { name: "Rätt", exact: true }).click();
    await expect(marks.getByRole("button", { name: "Vald: Rätt" })).toHaveAttribute("aria-pressed", "true");

    await aiWord(page, "Hereditet").click();
    await expect(explanation.locator("p").first()).toHaveText("Hereditet: Att en sjukdom finns i släkten");
    await expect(explanation.getByText("AI på din dator · test · kan vara fel")).toBeVisible();
    await marks.getByRole("button", { name: "Fel", exact: true }).click();
    await expect(marks.getByRole("button", { name: "Vald: Fel" })).toHaveAttribute("aria-pressed", "true");

    await aiWord(page, "Telemetri").click();
    await expect(explanation.locator("p").first()).toHaveText("Telemetri: Övervakning av hjärtats rytm med en liten sändare");
    await marks.getByRole("button", { name: "Ändra", exact: true }).click();
    await explanation.getByLabel("Din förklaring").fill(CHANGED);
    await explanation.getByRole("button", { name: "Spara", exact: true }).click();
    await expect(marks.getByRole("button", { name: "Vald: Ändra" })).toHaveAttribute("aria-pressed", "true");
    await expect(explanation.locator(".explain-changed")).toHaveText(`Din förklaring ${CHANGED}`);

    // The marks live in the tab, so the review is reached by its link, not a reload.
    await page.getByRole("link", { name: "Se granskningen" }).click();
    await expect(page).toHaveURL(/#\/granska$/);
    await expect(page.getByRole("heading", { level: 1, name: "Granskning" })).toBeVisible();
    const rows = page.locator(".review-table tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.getByRole("rowheader")).toHaveText("AI på din dator");
    await expect(rows.getByRole("cell")).toHaveText(["Nej", "1", "1", "1"]);

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Spara granskningen (CSV)" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^granskning-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = readFileSync(await download.path());
    // The byte order mark is what makes Excel read å, ä and ö as UTF-8.
    expect([...csv.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.toString("utf8")).toContain(CHANGED);
    // The model on this computer has no service: the sheet says AI, never a service's name.
    expect(csv.toString("utf8")).not.toMatch(/;AI, /u);

    expect(requests.model).toEqual(["GET /health", "POST /v1/chat/completions"]);
    expect(errors).toEqual([]);
    expect(requests.offOrigin).toEqual([]);
  });
});

test.describe("with the model failing mid-answer", () => {
  useStub(["--fail"]);

  test("local model: a failed answer leaves the note as it was, with one calm line", async ({ page }) => {
    const requests = guardNetwork(page);
    const errors = guardErrors(page);
    await pasteNote(page);
    const record = page.locator(".note-sheet .record");
    const before = await record.innerText();

    await aiSwitch(page).click();
    await expect(page.locator(".ai-line")).toHaveText(CALM_LINE);
    await expect(aiSwitch(page)).toBeEnabled();
    expect(requests.model).toEqual(["GET /health", "POST /v1/chat/completions"]);
    expect(await record.innerText()).toBe(before);
    await expect(page.locator(".ai-mark")).toHaveCount(0);
    await expect(page.locator(".ai-term")).toHaveCount(0);

    expect(errors).toEqual([]);
    expect(requests.offOrigin).toEqual([]);
  });
});

test.describe("with no model running", () => {
  test.beforeAll(async () => {
    if (await portTaken()) throw new Error(TAKEN);
  });

  test("local model: the switch sits in the AI box", async ({ page }) => {
    const requests = guardNetwork(page);
    const errors = guardErrors(page);
    await pasteNote(page);
    const box = page.locator(".note-sheet .ai-box");
    await expect(box.locator(".ai-box-line")).toBeVisible();
    await expect(box.getByRole("button", { name: "Läs med AI på den här datorn" })).toBeVisible();
    // This build reads on this computer: there is no way to choose and nothing to rate.
    await expect(box.getByText("AI-förklaring", { exact: false })).toHaveCount(0);
    await expect(page.getByText("Hjälpte det här dig att förstå?")).toHaveCount(0);
    expect(requests.model).toEqual([]);
    expect(errors).toEqual([]);
    expect(requests.offOrigin).toEqual([]);
  });

  test("local model: a model that is not running costs one question and one calm line", async ({ page }) => {
    const requests = guardNetwork(page);
    const errors = guardErrors(page);
    await pasteNote(page);
    const record = page.locator(".note-sheet .record");
    const before = await record.innerText();

    await aiSwitch(page).click();
    await expect(page.locator(".ai-line")).toHaveText(CALM_LINE);
    await expect(aiSwitch(page)).toBeEnabled();
    // Asked first, so the note itself is never sent to a model that is not there.
    expect(requests.model).toEqual(["GET /health"]);
    expect(await record.innerText()).toBe(before);
    await expect(page.locator(".ai-mark")).toHaveCount(0);

    expect(errors).toEqual([]);
    expect(requests.offOrigin).toEqual([]);
  });
});

test.describe("with a slow model", () => {
  useStub(["--slow", String(SLOW_MS)]);

  test("local model: leaving the note stops the reading, and coming back shows the switch", async ({ page }) => {
    const requests = guardNetwork(page);
    const errors = guardErrors(page);
    await pasteNote(page);

    await aiSwitch(page).click();
    const pressedAt = Date.now();
    await expect(page.getByRole("button", { name: "AI läser anteckningen …" })).toBeDisabled();
    await expect.poll(() => requests.model).toEqual(["GET /health", "POST /v1/chat/completions"]);

    const aborted = page.waitForEvent("requestfailed", (request) => request.url() === `${MODEL_ORIGIN}/v1/chat/completions`);
    await page.locator(".note-sheet").getByRole("button", { name: "← Översikt" }).click();
    await expect(page).toHaveURL(/#\/oversikt$/);
    expect((await aborted).failure()?.errorText).toContain("ERR_ABORTED");

    await page.locator("ol.timeline").getByRole("link", { name: /Besöksanteckning/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Besöksanteckning" })).toBeVisible();
    await expect(aiSwitch(page)).toBeEnabled();

    // Past the time the stub would have answered, nothing it said turns up.
    const left = pressedAt + SLOW_MS + 500 - Date.now();
    if (left > 0) await page.waitForTimeout(left);
    await expect(aiSwitch(page)).toBeEnabled();
    await expect(page.locator(".ai-line")).toHaveCount(0);
    await expect(page.locator(".ai-mark")).toHaveCount(0);
    // Coming back sent nothing new.
    expect(requests.model).toEqual(["GET /health", "POST /v1/chat/completions"]);

    expect(errors).toEqual([]);
    expect(requests.offOrigin).toEqual([]);
  });
});
