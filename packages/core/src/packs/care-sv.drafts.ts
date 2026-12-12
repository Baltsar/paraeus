// Only type imports from the model: tools load this file with plain Node,
// which cannot resolve an extensionless value import.
import type { GlossaryDraft } from "../model";

// Words from the care system itself: how care is organised, paid for and
// written down. Unreviewed drafts written by a model in plain Swedish; each is
// anchored to an open source in care-sv.ledger.json, which the founder checks
// with the source sheet. Fees and day counts never go in the text. No Arabic
// or Spanish translations ship in this pack yet: they land language by language
// after a volunteer who speaks the language has checked each one. The glossary
// content is licensed CC BY-SA 4.0.
export const careSvDrafts: readonly GlossaryDraft[] = [
  {
    term: "remiss",
    aliases: ["remissen", "remisser", "remisserna", "remissens"],
    explain: "En begäran från vården till en annan mottagning om att ta emot en patient eller göra en undersökning.",
  },
  {
    term: "egenremiss",
    aliases: ["egenremissen", "egenremisser", "egen vårdbegäran"],
    explain: "En begäran om vård som du skriver själv till en mottagning, utan remiss från vården. Kallas också egen vårdbegäran.",
  },
  {
    term: "epikris",
    aliases: ["epikrisen", "epikriser"],
    explain: "En sammanfattning av en vårdperiod, ofta skriven när någon lämnar sjukhuset. Den beskriver vad som gjordes och vad som händer sedan.",
  },
  {
    term: "återbesök",
    aliases: ["återbesöket", "återbesöken"],
    explain: "Ett nytt besök på samma mottagning, som hänger ihop med ett tidigare besök eller en tidigare vårdperiod.",
  },
  {
    term: "vårdcentral",
    aliases: ["vårdcentralen", "vårdcentraler", "vårdcentralens"],
    explain: "En mottagning i primärvården, dit man oftast vänder sig först med besvär som inte är akuta.",
  },
  {
    term: "sjukskrivning",
    aliases: ["sjukskrivningen", "sjukskrivningar", "sjukskriven", "sjukskrivs"],
    explain: "När en läkare intygar att en sjukdom eller skada sätter ned förmågan att arbeta, så att man kan få ersättning under tiden.",
  },
  {
    term: "läkarintyg",
    aliases: ["läkarintyget", "läkarintygen"],
    explain: "Ett intyg som en läkare skriver, till exempel till Försäkringskassan om hur en sjukdom påverkar förmågan att arbeta.",
  },
  {
    term: "provsvar",
    aliases: ["provsvaret", "provsvaren"],
    explain: "Resultatet av ett prov, till exempel ett blodprov. Provsvar skrivs in i journalen.",
  },
  {
    term: "vårdgaranti",
    aliases: ["vårdgarantin"],
    explain: "Regionens löfte enligt lag om att du inom en viss tid får kontakt med vården, en bedömning, ett besök eller planerad vård.",
  },
  {
    term: "högkostnadsskydd",
    aliases: ["högkostnadsskyddet"],
    explain: "Ett tak för vad du själv betalar för öppenvård eller läkemedel under tolv månader. När taket är nått betalar du inget mer för det som ingår.",
  },
  {
    term: "frikort",
    aliases: ["frikortet"],
    explain: "Ett bevis på att du har nått taket i högkostnadsskyddet, så att vissa vårdbesök eller läkemedel är gratis resten av perioden.",
  },
  {
    term: "patientavgift",
    aliases: ["patientavgiften", "patientavgifter", "patientavgifterna", "egenavgift", "egenavgiften"],
    explain: "Det du själv betalar för ett vårdbesök eller för läkemedel. Resten betalas oftast av regionen.",
  },
  {
    term: "slutenvård",
    aliases: ["slutenvården", "sluten vård", "den slutna vården"],
    explain: "Vård när patienten är inlagd på sjukhus och har en vårdplats dygnet runt.",
  },
  {
    term: "öppenvård",
    aliases: ["öppenvården", "öppen vård", "den öppna vården"],
    explain: "Vård där patienten går hem samma dag, till exempel ett besök på en mottagning.",
  },
  {
    term: "utskrivning",
    aliases: ["utskrivningen", "utskrivningar"],
    explain: "Oftast att en vårdperiod på sjukhus avslutas och patienten lämnar sin vårdplats. Kan också betyda att ett läkemedel skrivs ut.",
  },
  {
    term: "Försäkringskassan",
    aliases: ["Försäkringskassans"],
    explain: "Den statliga myndighet som beslutar om och betalar ut ersättningar, till exempel sjukpenning när någon är sjukskriven.",
  },
  {
    term: "ny medicinsk bedömning",
    aliases: ["förnyad medicinsk bedömning", "nya medicinska bedömningen"],
    explain: "En bedömning av en annan läkare, inom eller utanför den egna regionen. Patientlagen ger den möjligheten vid svåra sjukdomar och skador.",
  },
  {
    term: "vårdplan",
    aliases: ["vårdplanen", "vårdplaner", "vårdplanerna"],
    explain: "En plan för en patients vård, som beskriver vad som ska göras och av vem.",
  },
  {
    term: "journalanteckning",
    aliases: ["journalanteckningen", "journalanteckningar", "journalanteckningarna"],
    explain: "Det vårdpersonal skriver i journalen om en kontakt med patienten, till exempel ett besök eller ett samtal.",
  },
];
