import { describe, expect, it } from "vitest";
import { inflect } from "./inflect";

describe("inflect", () => {
  it("gives the definite form of a noun the glossary holds in the indefinite", () => {
    expect(inflect("hypertoni")).toContain("hypertonin");
  });

  it("starts with the word itself, lower-cased", () => {
    expect(inflect("Hypertoni")[0]).toBe("hypertoni");
  });

  it("bends a noun into its plural and definite forms", () => {
    const forms = inflect("blödning");

    expect(forms).toContain("blödningar");
    expect(forms).toContain("blödningarna");
    expect(forms).toContain("blödningen");
    expect(forms).toContain("blödningens");
  });

  it("replaces the final a with an and or", () => {
    const forms = inflect("flicka");

    expect(forms).toContain("flickan");
    expect(forms).toContain("flickor");
    expect(forms).toContain("flickorna");
  });

  it("gives a word ending in e its plural r", () => {
    expect(inflect("värme")).toContain("värmer");
  });

  it("gives a word ending in om or um its definite forms", () => {
    expect(inflect("symtom")).toContain("symtomet");
    expect(inflect("symtom")).toContain("symtomen");
    expect(inflect("delirium")).toContain("deliriumet");
  });

  it("gives an adjective its t and a", () => {
    const forms = inflect("reumatisk");

    expect(forms).toContain("reumatiskt");
    expect(forms).toContain("reumatiska");
    expect(inflect("kronisk")).toContain("kroniska");
  });

  it("adds the s of a genitive and the en and et a noun takes", () => {
    expect(inflect("trombos")).toContain("tromboss");
    expect(inflect("ödem")).toContain("ödemet");
    expect(inflect("ödem")).toContain("ödemens");
  });

  it("never inflects an abbreviation", () => {
    // Lower-cased by contract, but otherwise left whole: "MR" has no plural.
    expect(inflect("MR")).toEqual(["mr"]);
  });

  it("never inflects a word under four letters", () => {
    expect(inflect("ny")).toEqual(["ny"]);
  });

  it("never inflects a phrase", () => {
    expect(inflect("vänster arm")).toEqual(["vänster arm"]);
  });

  it("never inflects a word that holds a digit", () => {
    expect(inflect("HbA1c")).toEqual(["hba1c"]);
    expect(inflect("T4")).toEqual(["t4"]);
    expect(inflect("12")).toEqual(["12"]);
  });

  it("gives no form twice", () => {
    for (const word of ["hypertoni", "hjärta", "värme", "symtom", "kronisk"]) {
      const forms = inflect(word);
      expect(new Set(forms).size).toBe(forms.length);
    }
  });
});
