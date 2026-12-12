import { describe, expect, it } from "vitest";
import { normalizeDate } from "./dates";

describe("normalizeDate", () => {
  it("keeps an ISO date", () => {
    expect(normalizeDate("2025-03-12")).toBe("2025-03-12");
  });

  it("drops a time part", () => {
    expect(normalizeDate("2025-03-12 14:30")).toBe("2025-03-12");
  });

  it("reads a full Swedish month name", () => {
    expect(normalizeDate("12 mars 2025")).toBe("2025-03-12");
  });

  it("reads a Swedish month abbreviation", () => {
    expect(normalizeDate("12 mar 2025")).toBe("2025-03-12");
  });

  it("ignores surrounding whitespace and letter case", () => {
    expect(normalizeDate(" 12 MARS 2025 ")).toBe("2025-03-12");
  });

  it("maps every Swedish month name and abbreviation", () => {
    const fullNames = [
      "januari",
      "februari",
      "mars",
      "april",
      "maj",
      "juni",
      "juli",
      "augusti",
      "september",
      "oktober",
      "november",
      "december",
    ];
    const abbreviated = [
      "jan",
      "feb",
      "mar",
      "apr",
      "maj",
      "jun",
      "jul",
      "aug",
      "sept",
      "okt",
      "nov",
      "dec",
    ];

    fullNames.forEach((name, index) => {
      const month = String(index + 1).padStart(2, "0");
      expect(normalizeDate(`15 ${name} 2025`)).toBe(`2025-${month}-15`);
      expect(normalizeDate(`15 ${abbreviated[index]} 2025`)).toBe(`2025-${month}-15`);
    });

    expect(normalizeDate("15 sep 2025")).toBe("2025-09-15");
  });

  it("returns null for impossible or unreadable dates", () => {
    for (const raw of ["31 februari 2025", "2025-02-30", "igår", ""]) {
      expect(normalizeDate(raw)).toBeNull();
    }
  });
});
