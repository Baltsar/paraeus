// Section headings in Swedish journal notes. This is the same list the scrubber
// uses. Casing is canonical: a heading matched case-insensitively in the note is
// reported back with the casing written here.
export const svHeadings: readonly string[] = [
  "Kontaktorsak",
  "Sökorsak",
  "Remissorsak",
  "Frågeställning",
  "Anamnes",
  "Aktuellt",
  "Status",
  "Undersökning",
  "Bedömning",
  "Diagnos",
  "Åtgärd",
  "Behandling",
  "Ordination",
  "Läkemedel",
  "Planering",
  "Svar",
  "Utlåtande",
  "Sammanfattning",
  "Slutsats",
];

// A period that closes one of these never ends a sentence. The list is stored
// with its trailing period so a token comparison can be exact.
export const svAbbreviations: readonly string[] = [
  "p.g.a.",
  "t.ex.",
  "ca.",
  "u.a.",
  "bl.a.",
  "d.v.s.",
  "ev.",
  "enl.",
  "kl.",
  "m.m.",
  "resp.",
  "jfr.",
  "obs.",
  "tel.",
  "nr.",
];
