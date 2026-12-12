import type { Pack } from "../model";
import { applyLedger, explainProblems, ledgerEntries } from "./ledger";
import { shortFormDrafts } from "./short-forms-sv.drafts";
import ledgerJson from "./short-forms-sv.ledger.json" with { type: "json" };
import versions from "./versions.json" with { type: "json" };

export { explainProblems, shortFormDrafts };

export const shortFormsSv: Pack = {
  id: "short-forms-sv",
  domain: "health",
  language: "sv",
  version: versions["short-forms-sv"].version,
  licence: "CC BY-SA 4.0",
  // "ANA", "SEP" and "Fe" are also the ordinary words "ana", "sep" and "fe".
  caseSensitive: true,
  terms: applyLedger(shortFormDrafts, ledgerEntries(ledgerJson)),
  lexicon: [],
};
