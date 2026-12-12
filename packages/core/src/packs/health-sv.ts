import type { Pack } from "../model";
import ledgerJson from "./health-sv.ledger.json" with { type: "json" };
import { healthSvDrafts } from "./health-sv.drafts";
import { applyLedger, ledgerEntries } from "./ledger";
import versions from "./versions.json" with { type: "json" };

// Right after a side, or after a side and the other limb ("vänster arm och ben").
// The space is a plain one or the no-break space a pasted note may hold.
const afterASide = (otherLimb: string): string =>
  `(?<=(?:vänster|vänstra|vä|höger|högra|hö)[ \u00a0](?:${otherLimb}[ \u00a0](?:och|samt|resp)[ \u00a0])?)`;

export const healthSv: Pack = {
  id: "health-sv",
  domain: "health",
  language: "sv",
  version: versions["health-sv"].version,
  licence: "CC BY-SA 4.0",
  terms: applyLedger(healthSvDrafts, ledgerEntries(ledgerJson)),
  // Bare "ben" is left out because it means both leg and bone, and "vad" because
  // it usually means "what". A side is added later by the annotator, never here.
  // A word is read by one entry only, and "(?!" takes out the longer words that
  // begin with a place and are another one, or none.
  lexicon: [
    // "Huvudsakligen" is "mainly" and "huvuddiagnos" the main diagnosis.
    { kind: "region", pattern: "huvud(?!sak|diagnos|ansvar|man|mottag|del|orsak)\\p{L}*", value: "head" },
    // Bare "skall" is the old form of "ska" (shall).
    {
      kind: "region",
      pattern: "skall(?:e|en|ens|ar|arna)|skall(?:ben|bas|tak|grop|valv|trauma|skad|fraktur)\\p{L}*",
      value: "head",
    },
    { kind: "region", pattern: "hjärn\\p{L}*", value: "head" },
    { kind: "region", pattern: "ansikt\\p{L}*", value: "head" },
    { kind: "region", pattern: "öga(?:t)?", value: "head" },
    { kind: "region", pattern: "ögon(?!blick)\\p{L}*", value: "head" },
    { kind: "region", pattern: "öra(?:t)?", value: "head" },
    // "Öron-näsa-hals" is the name of a speciality and "öronmärkt" an idiom.
    { kind: "region", pattern: "öron(?!-näs|märk)\\p{L}*", value: "head" },
    // No wildcard: "halsbränna" is heartburn. "Nackdel" is a disadvantage and
    // Nacka a town with a hospital.
    { kind: "region", pattern: "(?<!näsa-|näs-)hals(?:en|ens|ont)?", value: "neck" },
    { kind: "region", pattern: "nack(?!del|a)\\p{L}*", value: "neck" },
    { kind: "region", pattern: "sköldkörtel\\p{L}*", value: "neck" },
    { kind: "region", pattern: "(?:tyreoidea|thyreoidea|thyroidea)\\p{L}*", value: "neck" },
    { kind: "region", pattern: "bröstkorg\\p{L}*", value: "chest" },
    // Breast milk is the child's food, not the child's chest.
    { kind: "region", pattern: "bröst(?!korg|rygg|kot|mjölk|-(?: och |/)länd)\\p{L}*", value: "chest" },
    { kind: "region", pattern: "thorax", value: "chest" },
    { kind: "region", pattern: "hjärt\\p{L}*", value: "chest" },
    { kind: "region", pattern: "lung\\p{L}*", value: "chest" },
    { kind: "region", pattern: "buk\\p{L}*", value: "abdomen" },
    { kind: "region", pattern: "mage\\p{L}*", value: "abdomen" },
    { kind: "region", pattern: "abdomen", value: "abdomen" },
    { kind: "region", pattern: "njur\\p{L}*", value: "abdomen" },
    { kind: "region", pattern: "underliv\\p{L}*", value: "pelvis" },
    { kind: "region", pattern: "livmod\\p{L}*", value: "pelvis" },
    { kind: "region", pattern: "uterus", value: "pelvis" },
    { kind: "region", pattern: "äggstock\\p{L}*", value: "pelvis" },
    { kind: "region", pattern: "adnexa", value: "pelvis" },
    // Bare "blåsa" is also a blister, and "blåsljud" is a heart murmur.
    { kind: "region", pattern: "urinblås\\p{L}*", value: "pelvis" },
    { kind: "region", pattern: "prostata\\p{L}*", value: "pelvis" },
    { kind: "region", pattern: "bäcken\\p{L}*", value: "pelvis" },
    // Bare "arm" is also the adjective "poor", so it counts only after a
    // side, and the inflected forms always.
    { kind: "region", pattern: `${afterASide("ben")}arm`, value: "arm" },
    { kind: "region", pattern: "armen|armar(?:na)?", value: "arm" },
    { kind: "region", pattern: "axel(?:n|ns)?", value: "arm" },
    { kind: "region", pattern: "axlar(?:na)?", value: "arm" },
    { kind: "region", pattern: "armbåg\\p{L}*", value: "arm" },
    { kind: "region", pattern: "handled\\p{L}*", value: "arm" },
    // Bare "hand" is the idiom "i första hand" (primarily), so only body forms
    // count, and "det händer" is the verb "happens".
    {
      kind: "region",
      pattern: "handen|(?<!(?:det|att|som|vad|så)[ \u00a0])händer(?:na)?|handrygg\\p{L}*|handflat\\p{L}*",
      value: "arm",
    },
    { kind: "region", pattern: "höft\\p{L}*", value: "hip" },
    { kind: "region", pattern: "ljumsk\\p{L}*", value: "hip" },
    { kind: "region", pattern: "coxartros", value: "hip" },
    { kind: "region", pattern: "lår(?:et|en)?", value: "leg" },
    { kind: "region", pattern: `${afterASide("arm")}ben`, value: "leg" },
    { kind: "region", pattern: "benet|benen", value: "leg" },
    { kind: "region", pattern: "knä(?:et|n|na)?", value: "leg" },
    { kind: "region", pattern: "knät", value: "leg" },
    { kind: "region", pattern: "underben\\p{L}*", value: "leg" },
    { kind: "region", pattern: "fotled\\p{L}*", value: "leg" },
    { kind: "region", pattern: "fot(?:en|ter|terna)?", value: "leg" },
    { kind: "region", pattern: "bröstrygg\\p{L}*", value: "spine-thoracic" },
    { kind: "region", pattern: "bröstkot\\p{L}*", value: "spine-thoracic" },
    { kind: "region", pattern: "bröst(?=-(?: och |/)länd)", value: "spine-thoracic" },
    { kind: "region", pattern: "Th(?:[1-9]|1[0-2])", value: "spine-thoracic" },
    { kind: "region", pattern: "ländrygg\\p{L}*", value: "spine-lumbar" },
    { kind: "region", pattern: "lumbal\\p{L}*", value: "spine-lumbar" },
    { kind: "region", pattern: "L[1-5]", value: "spine-lumbar" },
  ],
};
