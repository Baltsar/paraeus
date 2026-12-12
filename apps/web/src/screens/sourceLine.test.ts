import type { SourceRef } from "@paraeus/core";
import { describe, expect, it } from "vitest";
import { copies } from "../copy";
import { sourceLine, type SourceLineTerm } from "./sourceLine";

const n = copies.sv.note;

const termbank: SourceRef = {
  kind: "termbank",
  id: "swe-remiss",
  title: "Socialstyrelsens termbank",
  version: "4.3.6",
  url: "https://termbank.socialstyrelsen.se/",
  checkedAt: "2026-12-09",
};

const glossary = (fields: Partial<SourceLineTerm>): SourceLineTerm => ({
  source: "glossary",
  status: "ai_draft",
  sources: [],
  reviewedBy: null,
  ...fields,
});

describe("sourceLine", () => {
  it('says "inte granskad" for ai_draft', () => {
    expect(sourceLine(glossary({}), n, "Berget")).toBe("Ur Paraeus ordlista · inte granskad");
  });

  it("names the first checked source for source_checked", () => {
    const proposed = { ...termbank, title: "Lag (2017:30)", checkedAt: null };
    expect(sourceLine(glossary({ status: "source_checked", sources: [proposed, termbank] }), n, "Berget")).toBe(
      "Ur Paraeus ordlista · stämd mot Socialstyrelsens termbank 4.3.6",
    );
  });

  it('falls back to "inte granskad" when no source is checked', () => {
    const proposed = { ...termbank, checkedAt: null };
    expect(sourceLine(glossary({ status: "source_checked", sources: [proposed] }), n, "Berget")).toBe("Ur Paraeus ordlista · inte granskad");
    expect(sourceLine(glossary({ status: "ai_draft", sources: [termbank] }), n, "Berget")).toBe("Ur Paraeus ordlista · inte granskad");
  });

  it("says granskad av for clinician_reviewed", () => {
    const term = glossary({ source: "reviewed", status: "clinician_reviewed", sources: [termbank], reviewedBy: "sjuksköterska" });
    expect(sourceLine(term, n, "Berget")).toBe("Ur Paraeus ordlista · granskad av sjuksköterska");
  });

  it("says the source changed for needs_recheck, and keeps the line in English too", () => {
    expect(sourceLine(glossary({ status: "needs_recheck", sources: [termbank] }), n, "Berget")).toBe(
      "Ur Paraeus ordlista · källan har ändrats, kontrolleras igen",
    );
    expect(sourceLine(glossary({ status: "source_checked", sources: [termbank] }), copies.en.note, "Berget")).toMatch(
      / · checked against Socialstyrelsens termbank 4\.3\.6$/,
    );
  });

  it("never calls an AI explanation checked or reviewed", () => {
    const line = sourceLine({ source: "ai", status: null, sources: [], reviewedBy: null }, n, "Berget");
    expect(line).not.toMatch(/granskad|stämd/);
    expect(line).toMatch(/kan vara fel/);
  });
});
