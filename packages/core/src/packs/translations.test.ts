import { describe, expect, it } from "vitest";
import { isTranslationReviewed, translationUnreviewedMark, type ExplanationLanguage, type Pack } from "../model";
import { careSv } from "./care-sv";
import { healthSv } from "./health-sv";
import { shortFormsSv } from "./short-forms-sv";

const PACKS: readonly Pack[] = [healthSv, careSv, shortFormsSv];
const LANGUAGES: readonly ExplanationLanguage[] = ["ar", "es"];

// A translation is one plain sentence in its own language, like the Swedish
// it stands beside: no line break, and an end a sentence can have.
const endsLikeASentence = (text: string): boolean => /[.?!؟]$/.test(text);

describe("the Arabic and Spanish translations", () => {
  it("ships only a handful for now, not a full machine-translated glossary", () => {
    // The mechanism merges first. Full texts land language by language after
    // a meaning check and a reader of the language has gone through them, so
    // most shipped terms rightly have no translation yet.
    const shipped = PACKS.flatMap((pack) =>
      pack.terms.flatMap((term) => LANGUAGES.filter((language) => term.translations?.[language] !== undefined).map((language) => `${pack.id}:${term.term} (${language})`)),
    );
    expect(shipped.length).toBeGreaterThan(0);
    expect(shipped.length).toBeLessThanOrEqual(20);
  });

  it("holds every shipped translation to the same plain shape as the Swedish", () => {
    const broken = PACKS.flatMap((pack) =>
      pack.terms.flatMap((term) =>
        LANGUAGES.flatMap((language) => {
          const text = term.translations?.[language];
          if (text === undefined) return [];
          const problems: string[] = [];
          if (text.trim() === "") problems.push("it is empty");
          if (!endsLikeASentence(text)) problems.push("it does not end like a sentence");
          if (/[\r\n]/.test(text)) problems.push("it is more than one line");
          if (language === "ar" && !/\p{Script=Arabic}/u.test(text)) problems.push("it holds no Arabic");
          if (language === "es" && !/^(?:\p{Lu}|¿)/u.test(text)) problems.push("it does not start with a capital letter");
          return problems.length > 0 ? [`${pack.id}:${term.term} (${language}): ${problems.join(", ")}`] : [];
        }),
      ),
    );
    expect(broken).toEqual([]);
  });

  it("gives the corrected texts for the terms a reviewer flagged", () => {
    const byTerm = (name: string) => healthSv.terms.find((term) => term.term === name);
    // "hört av sig" is getting in touch, not hearing.
    expect(byTerm("Kontaktorsak")?.translations?.es).toContain("puesto en contacto");
    expect(byTerm("Kontaktorsak")?.translations?.ar).toContain("بادرت بالتواصل");
    // Cytostatika are cancer medicines, not cell toxins.
    expect(byTerm("cytostatika")?.translations?.es).toContain("Citostáticos");
    expect(byTerm("cytostatika")?.translations?.ar).toContain("مضادة للسرطان");
    // Pigment in the skin is pigment, not dye.
    expect(byTerm("hyperpigmentering")?.translations?.es).toContain("más pigmento");
    expect(byTerm("hyperpigmentering")?.translations?.ar).toContain("الصبغة");
    // ADHD affects attention; it is not a deterioration.
    expect(byTerm("ADHD")?.translations?.es).toContain("trastorno neuropsiquiátrico");
    expect(byTerm("ADHD")?.translations?.ar).toContain("اضطراب عصبي نفسي");
    // The parathyroid glands: جار الدرقية, in two words.
    expect(byTerm("hyperparatyreoidism")?.translations?.ar).toContain("جار الدرقية");
    // "Som gäller magen och tarmarna" names its subject, not "as for".
    expect(byTerm("gastrointestinal")?.translations?.es).toBe("Relativo al estómago y los intestinos.");
    expect(byTerm("gastrointestinal")?.translations?.ar).toBe("المتعلق بالمعدة والأمعاء.");
    // Incontinence is about not holding urine or stool, not a garbled word.
    expect(byTerm("inkontinens")?.translations?.ar).toContain("تسرب البول");
    expect(byTerm("inkontinens")?.translations?.es).toContain("orina");
  });

  it("marks no shipped translation reviewed: both steps are still outstanding", () => {
    // The shipped Swedish is still ai_draft, so the mark must stay even if a
    // translation were later ticked as checked.
    const marked = PACKS.flatMap((pack) =>
      pack.terms.flatMap((term) => LANGUAGES.filter((language) => isTranslationReviewed(term, language)).map((language) => `${pack.id}:${term.term} (${language})`)),
    );
    expect(marked).toEqual([]);
    for (const language of LANGUAGES) {
      expect(translationUnreviewedMark(language)).not.toContain("inte granskad");
      expect(translationUnreviewedMark(language)).not.toContain("Översättning");
    }
  });
});
