import { describe, expect, it } from "vitest";
import { hrefFor, keepsScroll, noteReturn, opensSheetOver, parseRoute, screenKey, type Behind, type Route } from "./router";

describe("parseRoute", () => {
  it("reads every screen from the hash", () => {
    expect(parseRoute("")).toEqual({ name: "home" });
    expect(parseRoute("#/klistra-in")).toEqual({ name: "paste" });
    expect(parseRoute("#/hamta")).toEqual({ name: "import" });
    expect(parseRoute("#/oversikt")).toEqual({ name: "overview" });
    expect(parseRoute("#/fragor")).toEqual({ name: "questions" });
    expect(parseRoute("#/om")).toEqual({ name: "about" });
    expect(parseRoute("#/om/berget")).toEqual({ name: "about" });
    expect(parseRoute("#/anteckning/0123456789abcdef")).toEqual({ name: "note", id: "0123456789abcdef", behind: { name: "overview" } });
  });

  it("opens the review only in the build made for a model on this computer", () => {
    expect(parseRoute("#/granska", true)).toEqual({ name: "review" });
    expect(parseRoute("#/granska", false)).toEqual({ name: "home" });
    // The tests run as the normal build.
    expect(parseRoute("#/granska")).toEqual({ name: "home" });
  });

  it("never treats an odd note id as a route", () => {
    expect(parseRoute("#/anteckning/../../x")).toEqual({ name: "overview" });
    expect(parseRoute("#/okand")).toEqual({ name: "home" });
  });

  it("reads the body screen, with or without a place", () => {
    expect(parseRoute("#/kropp")).toEqual({ name: "body", region: null });
    expect(parseRoute("#/kropp/spine-lumbar")).toEqual({ name: "body", region: "spine-lumbar" });
  });

  it("opens the body screen with nothing chosen when the place is unknown", () => {
    expect(parseRoute("#/kropp/okand")).toEqual({ name: "body", region: null });
    expect(parseRoute("#/kropp/")).toEqual({ name: "body", region: null });
  });
});

describe("hrefFor", () => {
  it("writes the addresses of the body screen", () => {
    expect(hrefFor.body).toBe("#/kropp");
    expect(hrefFor.bodyAt("hip-left")).toBe("#/kropp/hip-left");
  });

  it("writes the address of the review", () => {
    expect(hrefFor.review).toBe("#/granska");
  });
});

describe("the key route", () => {
  it("parses only a note id", () => {
    expect(parseRoute("#/nyckel/0123456789abcdef")).toEqual({ name: "key", noteId: "0123456789abcdef" });
    expect(parseRoute("#/nyckel/x")).toEqual({ name: "overview" });
    expect(hrefFor.key("0123456789abcdef")).toBe("#/nyckel/0123456789abcdef");
  });
});

describe("a note over the page behind it", () => {
  const id = "0123456789abcdef";

  it("reads a note over each page behind it, and the old address over Översikt", () => {
    expect(parseRoute(`#/oversikt/anteckning/${id}`)).toEqual({ name: "note", id, behind: { name: "overview" } });
    expect(parseRoute(`#/kropp/hip-left/anteckning/${id}`)).toEqual({ name: "note", id, behind: { name: "body", region: "hip-left" } });
    expect(parseRoute(`#/kropp/anteckning/${id}`)).toEqual({ name: "note", id, behind: { name: "body", region: null } });
    expect(parseRoute(`#/fragor/anteckning/${id}`)).toEqual({ name: "note", id, behind: { name: "questions" } });
    expect(parseRoute(`#/anteckning/${id}`)).toEqual({ name: "note", id, behind: { name: "overview" } });
    expect(parseRoute(`#/kropp/nowhere/anteckning/${id}`)).toEqual({ name: "note", id, behind: { name: "body", region: null } });
  });

  it("never opens an odd id over a page, and keeps the page", () => {
    expect(parseRoute("#/oversikt/anteckning/../../x")).toEqual({ name: "overview" });
    expect(parseRoute("#/kropp/hip-left/anteckning/nope")).toEqual({ name: "body", region: "hip-left" });
  });

  it("writes the address back as it reads it", () => {
    const behinds: readonly Behind[] = [{ name: "overview" }, { name: "body", region: "hip-left" }, { name: "body", region: null }, { name: "questions" }];
    for (const behind of behinds) {
      expect(parseRoute(hrefFor.noteOn(behind, id))).toEqual({ name: "note", id, behind });
    }
    expect(hrefFor.behind({ name: "body", region: "hip-left" })).toBe("#/kropp/hip-left");
    expect(hrefFor.behind({ name: "body", region: null })).toBe("#/kropp");
    expect(hrefFor.behind({ name: "overview" })).toBe("#/oversikt");
    expect(hrefFor.behind({ name: "questions" })).toBe("#/fragor");
  });

  it("keeps the scroll when a sheet opens or closes over the same page, and not otherwise", () => {
    const body: Route = { name: "body", region: "hip-left" };
    const note: Route = { name: "note", id, behind: { name: "body", region: "hip-left" } };
    expect(keepsScroll(body, note)).toBe(true);
    expect(keepsScroll(note, body)).toBe(true);
    expect(keepsScroll(note, { name: "overview" })).toBe(false);
    expect(keepsScroll({ name: "overview" }, { name: "questions" })).toBe(false);
    expect(keepsScroll({ name: "body", region: "hip-right" }, note)).toBe(false);
  });

  it("opens a sheet over a page only from that very page", () => {
    const note: Route = { name: "note", id, behind: { name: "questions" } };
    expect(opensSheetOver({ name: "questions" }, note)).toBe(true);
    expect(opensSheetOver({ name: "overview" }, note)).toBe(false);
    expect(opensSheetOver(note, { name: "questions" })).toBe(false);
  });

  it("gives a sheet the screen key of the page behind it", () => {
    expect(screenKey({ name: "note", id, behind: { name: "overview" } })).toBe(screenKey({ name: "overview" }));
    expect(screenKey({ name: "overview" })).not.toBe(screenKey({ name: "questions" }));
  });

  it("returns from the key screen to the full note address, with its scroll once", () => {
    noteReturn.set(id, `#/kropp/hip-left/anteckning/${id}`, 420);
    expect(noteReturn.href(id)).toBe(`#/kropp/hip-left/anteckning/${id}`);
    expect(noteReturn.takeScroll(`#/kropp/hip-left/anteckning/${id}`)).toBe(420);
    expect(noteReturn.takeScroll(`#/kropp/hip-left/anteckning/${id}`)).toBeNull();
    expect(noteReturn.href("fedcba9876543210")).toBe("#/anteckning/fedcba9876543210");
  });
});

describe("the demo address", () => {
  it("is a route of its own, so the door's button can open the made-up record", () => {
    expect(parseRoute("#/demo")).toEqual({ name: "demo" });
    expect(hrefFor.demo).toBe("#/demo");
  });
});
