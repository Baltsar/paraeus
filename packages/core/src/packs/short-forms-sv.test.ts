import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sourceList from "../../../../tools/glossary/short-forms.json";
import { judgingIn } from "../ai/explanations";
import { annotate } from "../annotate";
import { splitSentences } from "../lang/sv/sentences";
import { PackSchema, type GlossaryTerm, type SourceDocument } from "../model";
import { healthSv } from "./health-sv";
import { ledgerEntries } from "./ledger";
import { explainProblems, shortFormDrafts, shortFormsSv } from "./short-forms-sv";
import ledgerFile from "./short-forms-sv.ledger.json" with { type: "json" };

// Every short form in the source list that the pack does not explain, and why.
// The pack and this list together account for all of the source list.
const LEFT_OUT: Readonly<Record<string, string>> = {
  hö: "already explained in health-sv",
  vä: "already explained in health-sv",
  DT: "already explained in health-sv",
  MR: "already explained in health-sv",
  MRT: "already explained in health-sv (alias of MR)",
  RTG: "already explained in health-sv (Rtg)",
  Rtg: "already explained in health-sv",
  sin: "the ordinary word sin (his, her)",
  pr: "also per, and PR on an EKG",
  iv: "in notes mostly the Roman numeral IV (stadium IV); i.v. is kept",
  v: "a single letter: vecka, vänster, ven, vid",
  K: "a single letter: kalium, kvinna, K-vitamin",
  dygn: "an ordinary word, not a short form",
  tid: "the ordinary word tid (time, appointment)",
  ÖL: "the ordinary word öl (beer)",
  ST: "also st (styck), St (status) and ST on an EKG",
  SK: "also s.k. (så kallad); meaning not certain",
  EN: "the ordinary word en",
  TUR: "the ordinary word tur (luck, turn)",
  ENA: "the ordinary word ena",
  BE: "the ordinary word be",
  FIT: "an ordinary word; the stool test is covered by F-Hb",
  US: "also us (undersökning)",
  bi: "the ordinary word bi; biljud or biverkning not certain",
  ki: "meaning not certain",
  bv: "meaning not certain",
  BaS: "meaning not certain",
  BAS0: "meaning not certain",
  SFE: "meaning not certain",
  x1: "a dose or a count; explaining it states a value",
  x2: "a dose or a count; explaining it states a value",
  x3: "a dose or a count, or orienterad x3; explaining it states a value",
  "1x1": "a dose or a size in cm; explaining it states a value",
  "2x2": "a dose or a size in cm; explaining it states a value",
  "3x1": "a dose or a size in cm; explaining it states a value",
  "1x2": "a dose or a size in cm; explaining it states a value",
  "1x3": "a dose or a size in cm; explaining it states a value",
  "1x4": "a dose or a size in cm; explaining it states a value",
  "1+1": "a dose; explaining it states a value",
  "1x1-3": "a dose; explaining it states a value",
  fm: "everyday word (FM-radio); f.m. is kept",
  em: "everyday word (EM, the championship); e.m. is kept",
  fn: "everyday word (FN); f.n. is kept",
  po: "everyday word (potta); p.o. is kept",
  lok: "everyday word (a locomotive)",
  rem: "everyday word (a strap, REM-sömn)",
  top: "everyday word (top-rankad)",
  Ca: "kalcium or cancer; c:a is kept, as cirka only",
  ca: "also cancer (bröst-ca, ca mammae); c:a is kept, as cirka only",
};

// The pack matches a phrase only as it is written, so none of these, as they
// stand in running text, may be a phrase of the pack.
const ORDINARY_WORDS = [
  ...["sin", "en", "tur", "tid", "be", "bi", "öl", "ena", "bas", "fit", "st", "sk", "pr", "k", "v", "dygn", "är", "om"],
  ...["sep", "rem", "REM", "fm", "FM", "em", "EM", "fn", "FN", "po", "fe", "ana", "top", "lok", "eng", "mg", "EGFR"],
];

const phrasesOf = (term: GlossaryTerm): string[] => [term.term, ...term.aliases];
const lower = (value: string): string => value.toLowerCase();
const phrases = new Set(shortFormsSv.terms.flatMap(phrasesOf));
const explainOf = (word: string): string | undefined => shortFormsSv.terms.find(({ term }) => term === word)?.explain;

const makeDoc = (text: string): SourceDocument => ({
  id: "0123456789abcdef",
  domain: "health",
  sourceKind: "1177-note",
  title: null,
  author: null,
  issuer: null,
  date: null,
  receivedAt: null,
  language: "sv",
  text,
  origin: { connector: "victor-json", file: "made-up.json", index: 0, externalId: null },
});

// The short forms a note gets, read the way the app reads it: both packs.
const shortFormsIn = (text: string): string[] => {
  const doc = makeDoc(text);
  return annotate(splitSentences(doc), [healthSv, shortFormsSv], [doc])
    .filter(({ kind, pack }) => kind === "term" && pack === "short-forms-sv")
    .map(({ value }) => value ?? "");
};

describe("shortFormsSv", () => {
  it("is a valid pack marked as an unreviewed first draft", () => {
    expect(() => PackSchema.parse(shortFormsSv)).not.toThrow();
    expect(shortFormsSv).toMatchObject({
      id: "short-forms-sv",
      domain: "health",
      language: "sv",
      version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
      licence: "CC BY-SA 4.0",
      caseSensitive: true,
      lexicon: [],
    });
    expect(shortFormDrafts.every((term) => !("status" in term) && !("reviewed" in term) && !("source" in term))).toBe(true);
  });

  it("is reviewed exactly where the ledger says so, and lacks what it calls wrong", () => {
    const ledger = ledgerEntries(ledgerFile);
    const wrong = new Set(ledger.flatMap((entry) => (entry.status === "wrong" ? [entry.term] : [])));
    const byTerm = new Map(ledger.map((entry) => [entry.term, entry.status]));
    for (const term of shortFormsSv.terms) {
      expect(wrong.has(term.term), term.term).toBe(false);
      expect(term.status, term.term).toBe(byTerm.get(term.term) ?? "ai_draft");
    }
    expect(shortFormsSv.terms).toHaveLength(shortFormDrafts.length - wrong.size);
  });

  it("proposes a checked-at-null termbank source for every short form the termbank knows", () => {
    // Read as a file: the snapshot lives under tools/, outside this package.
    const snapshot: { release: string; terms: { id: string; term: string; synonyms: string[] }[] } = JSON.parse(
      readFileSync(new URL("../../../../tools/knowledge/termbank/4.3.6.json", import.meta.url), "utf8"),
    );
    const byName = new Map<string, string>();
    for (const term of snapshot.terms) {
      for (const name of [term.term, ...term.synonyms]) {
        if (!byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), term.id);
      }
    }
    const missing: string[] = [];
    for (const term of shortFormsSv.terms) {
      const known = byName.get(term.term.toLowerCase());
      if (known !== undefined && !term.sources.some((source) => source.kind === "termbank" && source.id === known)) {
        missing.push(term.term);
      }
      for (const source of term.sources) {
        if (source.kind !== "termbank") continue;
        expect(source.version, term.term).toBe(snapshot.release);
        expect(source.url.startsWith("https://"), `${term.term}: ${source.url}`).toBe(true);
        expect(source.checkedAt, term.term).toBeNull();
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps every explanation within the glossary's rules", () => {
    for (const term of shortFormsSv.terms) {
      expect(explainProblems(term.explain), term.term).toEqual([]);
    }
  });

  // The same check a model's explanation must pass before it is shown, so a
  // short form never says what the model is not allowed to say.
  it("passes the filter on a model's explanations", () => {
    for (const term of shortFormsSv.terms) {
      expect(judgingIn(term.explain), term.term).toBeNull();
    }
  });

  it("has no phrase twice", () => {
    expect(shortFormsSv.terms.flatMap(phrasesOf).length).toBe(phrases.size);
  });

  // health-sv matches in any case, so here case does not count.
  it("explains no phrase that health-sv already explains", () => {
    const health = new Set(healthSv.terms.flatMap(phrasesOf).map(lower));
    expect([...phrases].filter((phrase) => health.has(lower(phrase)))).toEqual([]);
  });

  it("never matches an ordinary Swedish word", () => {
    expect(ORDINARY_WORDS.filter((word) => phrases.has(word))).toEqual([]);
  });

  it("accounts for every short form in the source list", () => {
    const terms = shortFormsSv.terms.map(({ term }) => term);
    const unaccounted = sourceList.filter((form) => !phrases.has(form) && !(form in LEFT_OUT));
    expect(unaccounted).toEqual([]);
    // A short form that is left out must really be absent from the pack.
    expect(Object.keys(LEFT_OUT).filter((form) => phrases.has(form))).toEqual([]);
    expect(Object.keys(LEFT_OUT).every((form) => sourceList.includes(form))).toBe(true);
    // Each term is written exactly as in the source list, except the dotted
    // spelling kept where the bare one is left out: an everyday word, or "ca",
    // which also means cancer.
    const dotted = terms.filter((term) => !sourceList.includes(term));
    expect(dotted).toEqual(["c:a", "f.n.", "f.m.", "e.m."]);
    expect(dotted.map((term) => LEFT_OUT[term.replaceAll(/[.:]/gu, "")])).toEqual([
      expect.stringMatching(/cancer/),
      ...dotted.slice(1).map(() => expect.stringMatching(/^everyday word/)),
    ]);
    expect(sourceList).toHaveLength(250);
    expect(Object.keys(LEFT_OUT)).toHaveLength(49);
    expect(sourceList.length - Object.keys(LEFT_OUT).length).toBe(201);
    expect(shortFormsSv.terms).toHaveLength(182);
  });
});

describe("short forms in running text", () => {
  it.each([
    "Återbesök 15 sep.",
    "REM-sömn",
    "FM-radio",
    "en god fe",
    "kunde inte ana",
    "top-rankat",
    "ett gammalt lok",
    "Talar eng",
    "rem på väskan",
    "Lungcancer med EGFR-mutation.",
  ])("finds none in the everyday sentence %j", (text) => {
    expect(shortFormsIn(text)).toEqual([]);
  });

  // Bare "ca" stands for cancer as often as for cirka ("bröst-ca", "ca
  // mammae"), so only the spelling "c:a" is explained, and only as cirka.
  it("explains c:a as cirka and leaves bare ca alone", () => {
    expect(explainOf("c:a")).toBe("Cirka, ungefär.");
    expect(explainOf("ca")).toBeUndefined();
    expect(shortFormsIn("c:a 3 mm")).toContain("c:a");
    for (const text of ["Opererad för bröst-ca.", "Ca mammae vänster.", "Misstänkt ca mammae.", "Han kom vid ca 3"]) {
      expect(shortFormsIn(text), text).toEqual([]);
    }
  });

  it.each([
    ["SEP utförd", "SEP"],
    ["Fe 8", "Fe"],
    ["ANA positiv", "ANA"],
    ["c:a 3 mm", "c:a"],
    ["Alvedon p.o. vid behov.", "p.o."],
    ["Pga hosta kom hon in.", "pga"],
    ["Ua vid auskultation.", "ua"],
    ["Prov: B-glukos 24.", "B-Glukos"],
    ["Pro-BNP förhöjt.", "NT-proBNP"],
    ["Prov: CRP 210, laktat 4,1.", "Laktat"],
  ])("finds the short form in %j", (text, term) => {
    expect(shortFormsIn(text)).toContain(term);
  });

  it("explains p.o. as taken by mouth", () => {
    expect(explainOf("p.o.")).toMatch(/^Per os: genom munnen/);
  });

  it("gives T3 and T4 the thyroid meaning only", () => {
    for (const term of ["T3", "T4"]) {
      expect(explainOf(term), term).toMatch(/sköldkörteln/);
      expect(explainOf(term), term).not.toMatch(/kota|tumör/);
    }
  });

  // An outside judge found these four misleading.
  it("says what ANCA, ASAT/ALAT, TEE and CRT stand for", () => {
    expect(explainOf("ANCA")).toMatch(/inuti vissa vita blodkroppar, neutrofiler/);
    expect(explainOf("ASAT/ALAT")).toMatch(/^Står oftast för de två leverproverna ASAT och ALAT\. .*kvot/);
    expect(explainOf("TEE")).not.toMatch(/söv/);
    expect(explainOf("TEE")).toMatch(/bedövas/);
    expect(explainOf("CRT")).toMatch(/^Kan betyda kapillär återfyllnadstid.*pacemaker/);
  });
});

describe("explainProblems", () => {
  it("passes a plain general explanation", () => {
    expect(explainProblems("Vitamin B12: ett vitamin som behövs för blodet. Mäts i SaO2 och HbA1c.")).toEqual([]);
  });

  it("finds judging words on word starts, also inflected", () => {
    for (const text of [
      "Blodtrycket är normalt.",
      "En riskfaktor för stroke.",
      "Ett allvarligt tillstånd.",
      "Det börjar i hjärtat.",
      "Här ska du vila.",
      "Sök vård om det blir värre.",
      "Ett ofarligt fynd.",
      "En godartad förändring.",
      "Hos friska personer.",
    ]) {
      expect(explainProblems(text), text).toHaveLength(1);
    }
  });

  it("finds a number outside a code, a second line and an overlong text", () => {
    expect(explainProblems("Tas 2 gånger om dagen.")).toEqual(["it holds a number"]);
    expect(explainProblems("Ligger mellan 1,5 och 3.")).toEqual(["it holds a number"]);
    expect(explainProblems("En rad.\nEn till.")).toEqual(["it is more than one line"]);
    expect(explainProblems(`A${"a".repeat(159)}.`)).toEqual(["it is over 160 characters"]);
    expect(explainProblems("  ")).toEqual(["it is empty"]);
  });

  it("wants a capital letter first and a period last, as every text in the pack has", () => {
    const shape = "it does not start with a capital letter and end with a period";
    expect(explainProblems("hemoglobin, blodvärdet.")).toEqual([shape]);
    expect(explainProblems("Hemoglobin, blodvärdet")).toEqual([shape]);
    expect(explainProblems("Hemoglobin, blodvärdet!")).toEqual([shape]);
    expect(explainProblems("Ändra inte detta.")).toEqual([]);
  });
});

