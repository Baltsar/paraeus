import { describe, expect, it } from "vitest";
import type { GlossaryDraft, LedgerEntry, SourceRef } from "../model";
import { applyLedger, explainProblems, ledgerEntries, RECHECK_AFTER_DAYS, ROLES, STATUSES } from "./ledger";

const drafts: GlossaryDraft[] = [
  { term: "Remiss", aliases: ["remissen"], explain: "En begäran från en vårdenhet till en annan." },
  { term: "Epikris", aliases: [], explain: "En sammanfattning av en vårdtid." },
];

const termbank: SourceRef = {
  kind: "termbank",
  id: "swe-remiss",
  title: "Socialstyrelsens termbank",
  version: "4.3.6",
  url: "https://termbank.socialstyrelsen.se/",
  checkedAt: "2026-12-09",
};

const entry = (fields: Partial<LedgerEntry> & { term: string }): LedgerEntry => ({
  status: "ai_draft",
  sources: [],
  checkedBy: null,
  ...fields,
});

describe("applyLedger", () => {
  it("gives an absent term status ai_draft with no sources", () => {
    expect(applyLedger(drafts, [])).toEqual([
      { term: "Remiss", aliases: ["remissen"], explain: "En begäran från en vårdenhet till en annan.", status: "ai_draft", sources: [], checkedBy: null },
      { term: "Epikris", aliases: [], explain: "En sammanfattning av en vårdtid.", status: "ai_draft", sources: [], checkedBy: null },
    ]);
  });

  it("keeps the drafts' order and texts", () => {
    const terms = applyLedger(drafts, [entry({ term: "Epikris", sources: [{ ...termbank, checkedAt: null }] })]);
    expect(terms.map(({ term, aliases, explain }) => ({ term, aliases, explain }))).toEqual(drafts);
  });

  it("keeps a proposed source on an ai_draft term", () => {
    const proposed = { ...termbank, checkedAt: null };
    const [remiss] = applyLedger(drafts, [entry({ term: "Remiss", sources: [proposed] })]);
    expect(remiss?.status).toBe("ai_draft");
    expect(remiss?.sources).toEqual([proposed]);
  });

  it("drops a term called wrong", () => {
    const ledger = [entry({ term: "Remiss", status: "wrong", checkedBy: "sjuksköterska", suggestion: "En bättre text." })];
    expect(applyLedger(drafts, ledger).map(({ term }) => term)).toEqual(["Epikris"]);
  });

  it("lays a reviewer's text over the draft", () => {
    const [remiss] = applyLedger(drafts, [
      entry({ term: "Remiss", status: "clinician_reviewed", checkedBy: "sjuksköterska", explain: "Ny text." }),
    ]);
    expect(remiss).toEqual({
      term: "Remiss",
      aliases: ["remissen"],
      explain: "Ny text.",
      status: "clinician_reviewed",
      sources: [],
      checkedBy: "sjuksköterska",
    });
  });

  it("keeps a draft's translations and their review marks", () => {
    const withTranslations: GlossaryDraft[] = [
      {
        term: "Remiss",
        aliases: [],
        explain: "En begäran från en vårdenhet till en annan.",
        translations: { ar: "طلب من وحدة رعاية إلى أخرى.", es: "Una solicitud de una unidad de cuidados a otra." },
        translationReviewed: ["es"],
      },
    ];
    const [remiss] = applyLedger(withTranslations, [entry({ term: "Remiss", status: "source_checked", sources: [termbank] })]);
    expect(remiss?.translations).toEqual(withTranslations[0]?.translations);
    expect(remiss?.translationReviewed).toEqual(["es"]);
  });

  it("drops the translations when a reviewer rewrites the Swedish text", () => {
    const withTranslations: GlossaryDraft[] = [
      {
        term: "Remiss",
        aliases: [],
        explain: "En begäran från en vårdenhet till en annan.",
        translations: { ar: "طلب من وحدة رعاية إلى أخرى.", es: "Una solicitud de una unidad de cuidados a otra." },
        translationReviewed: ["es"],
      },
    ];
    const [remiss] = applyLedger(withTranslations, [
      entry({ term: "Remiss", status: "clinician_reviewed", checkedBy: "läkare", explain: "En begäran om vård till en annan mottagning." }),
    ]);
    expect(remiss?.explain).toBe("En begäran om vård till en annan mottagning.");
    expect(remiss?.translations).toBeUndefined();
    expect(remiss?.translationReviewed).toBeUndefined();
  });

  it("keeps the translations when a reviewer confirms the same Swedish text", () => {
    const withTranslations: GlossaryDraft[] = [
      {
        term: "Remiss",
        aliases: [],
        explain: "En begäran från en vårdenhet till en annan.",
        translations: { es: "Una solicitud de una unidad de cuidados a otra." },
      },
    ];
    const [remiss] = applyLedger(withTranslations, [
      entry({ term: "Remiss", status: "clinician_reviewed", checkedBy: "läkare", explain: "En begäran från en vårdenhet till en annan." }),
    ]);
    expect(remiss?.translations).toEqual({ es: "Una solicitud de una unidad de cuidados a otra." });
  });

  it("carries a checked source and keeps the draft text when the ledger gives none", () => {
    const [remiss] = applyLedger(drafts, [entry({ term: "Remiss", status: "source_checked", sources: [termbank], checkedBy: "grundare" })]);
    expect(remiss?.status).toBe("source_checked");
    expect(remiss?.explain).toBe("En begäran från en vårdenhet till en annan.");
    expect(remiss?.sources).toEqual([termbank]);
    expect(remiss?.checkedBy).toBe("grundare");
  });

  it("keeps a needs_recheck term in the pack", () => {
    const terms = applyLedger(drafts, [
      entry({ term: "Remiss", status: "needs_recheck", sources: [termbank], recheckReason: "the definition changed" }),
    ]);
    expect(terms.map(({ term, status }) => [term, status])).toEqual([
      ["Remiss", "needs_recheck"],
      ["Epikris", "ai_draft"],
    ]);
  });

  it("throws on an unknown term", () => {
    expect(() => applyLedger(drafts, [entry({ term: "Vårdgaranti" })])).toThrow(/Vårdgaranti/);
  });

  it("throws on a term named twice", () => {
    expect(() => applyLedger(drafts, [entry({ term: "Remiss" }), entry({ term: "Remiss" })])).toThrow(/Remiss/);
  });

  it("throws on a checkedBy outside ROLES", () => {
    expect(() =>
      applyLedger(drafts, [entry({ term: "Remiss", status: "clinician_reviewed", checkedBy: "Anna", explain: "Ny text." })]),
    ).toThrow(/Anna/);
  });

  it("throws on clinician_reviewed without a role", () => {
    expect(() => applyLedger(drafts, [entry({ term: "Remiss", status: "clinician_reviewed", explain: "Ny text." })])).toThrow(/Remiss/);
  });

  it("throws on a replacement text that breaks the rules", () => {
    expect(() =>
      applyLedger(drafts, [entry({ term: "Remiss", status: "clinician_reviewed", checkedBy: "läkare", explain: "Normalt värde." })]),
    ).toThrow(/Remiss/);
  });

  it("throws on source_checked without a checked source", () => {
    expect(() =>
      applyLedger(drafts, [entry({ term: "Remiss", status: "source_checked", sources: [{ ...termbank, checkedAt: null }], checkedBy: "grundare" })]),
    ).toThrow(/Remiss/);
    expect(() => applyLedger(drafts, [entry({ term: "Remiss", status: "source_checked", checkedBy: "grundare" })])).toThrow(/Remiss/);
  });
});

describe("ledgerEntries", () => {
  it("reads a ledger file's entries", () => {
    const file: unknown = [
      { term: "Remiss", status: "ai_draft", sources: [{ ...termbank, checkedAt: null }], checkedBy: null },
      { term: "Epikris", status: "wrong", sources: [], checkedBy: "läkare", suggestion: "En bättre text." },
    ];
    expect(ledgerEntries(file)).toEqual(file);
  });

  it("rejects a file that is not a list", () => {
    expect(() => ledgerEntries({})).toThrow();
  });

  it("rejects an unknown status", () => {
    expect(() => ledgerEntries([{ term: "Remiss", status: "granskad", sources: [], checkedBy: null }])).toThrow();
  });

  it("rejects a source of an unknown kind", () => {
    expect(() => ledgerEntries([{ term: "Remiss", status: "ai_draft", sources: [{ ...termbank, kind: "wiki" }], checkedBy: null }])).toThrow();
  });
});

describe("the ledger's fixed lists", () => {
  it("names the statuses a pack can hold", () => {
    expect(STATUSES).toEqual(["ai_draft", "source_checked", "clinician_reviewed", "needs_recheck"]);
  });

  it("names roles, never people", () => {
    expect(ROLES).toEqual(["grundare", "sjuksköterska", "läkare", "biomedicinsk analytiker", "annan vårdpersonal"]);
  });

  it("rechecks a source after a year", () => {
    expect(RECHECK_AFTER_DAYS).toBe(365);
  });

  it("keeps the glossary's text rules", () => {
    expect(explainProblems("En sammanfattning av en vårdtid.")).toEqual([]);
    expect(explainProblems("Tas 2 gånger om dagen.")).toEqual(["it holds a number"]);
    expect(explainProblems("Normalt värde.")).toHaveLength(1);
  });
});
