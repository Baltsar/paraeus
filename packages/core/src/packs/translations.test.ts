import { describe, expect, it } from "vitest";
import { isTranslationReviewed, type ExplanationLanguage, type Pack } from "../model";
import { careSv } from "./care-sv";
import { healthSv } from "./health-sv";
import { shortFormsSv } from "./short-forms-sv";

const PACKS: readonly Pack[] = [healthSv, careSv, shortFormsSv];
const LANGUAGES: readonly ExplanationLanguage[] = ["ar", "es"];

// A translation is one plain sentence in its own language, like the Swedish
// it stands beside: no line break, and an end a sentence can have.
const endsLikeASentence = (text: string): boolean => /[.?!؟]$/.test(text);

describe("the Arabic and Spanish translations", () => {
  it("gives every term in every shipped pack both translations", () => {
    const missing = PACKS.flatMap((pack) =>
      pack.terms.flatMap((term) =>
        LANGUAGES.filter((language) => term.translations?.[language] === undefined).map((language) => `${pack.id}:${term.term} (${language})`),
      ),
    );
    expect(missing).toEqual([]);
  });

  it("holds every translation to the same plain shape as the Swedish", () => {
    const broken = PACKS.flatMap((pack) =>
      pack.terms.flatMap((term) =>
        LANGUAGES.flatMap((language) => {
          const text = term.translations?.[language] ?? "";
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

  it("marks no translation reviewed until a volunteer has checked it", () => {
    // The drafts carry no translationReviewed yet, so the app must say so.
    const marked = PACKS.flatMap((pack) =>
      pack.terms.flatMap((term) => LANGUAGES.filter((language) => isTranslationReviewed(term, language)).map((language) => `${pack.id}:${term.term} (${language})`)),
    );
    expect(marked).toEqual([]);
  });
});
