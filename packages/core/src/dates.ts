const MONTH_NUMBERS: Record<string, number> = {
  januari: 1,
  februari: 2,
  mars: 3,
  april: 4,
  maj: 5,
  juni: 6,
  juli: 7,
  augusti: 8,
  september: 9,
  oktober: 10,
  november: 11,
  december: 12,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  okt: 10,
  nov: 11,
  dec: 12,
};

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/;
const WRITTEN_DATE_PATTERN = /^(\d{1,2})\s+([\p{L}]+)\s+(\d{4})$/u;

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const isRealCalendarDate = (year: number, month: number, day: number): boolean => {
  if (month < 1 || month > 12) {
    return false;
  }
  const monthLength = month === 2 && isLeapYear(year) ? 29 : MONTH_LENGTHS[month - 1];
  return monthLength !== undefined && day >= 1 && day <= monthLength;
};

const pad = (value: number): string => String(value).padStart(2, "0");

const toIso = (year: number, month: number, day: number): string | null =>
  isRealCalendarDate(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : null;

/**
 * Returns an ISO date only when the input is unambiguous; a guess would put a
 * wrong date on a journal note, which is worse than leaving it empty.
 */
export const normalizeDate = (raw: string): string | null => {
  const value = raw.trim().toLowerCase();
  if (value === "") {
    return null;
  }

  const iso = ISO_DATE_PATTERN.exec(value);
  if (iso !== null) {
    return toIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  const written = WRITTEN_DATE_PATTERN.exec(value);
  if (written !== null) {
    const month = MONTH_NUMBERS[written[2] ?? ""];
    if (month === undefined) {
      return null;
    }
    return toIso(Number(written[3]), month, Number(written[1]));
  }

  return null;
};
