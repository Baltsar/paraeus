import type { Pack } from "../model";
import ledgerJson from "./care-sv.ledger.json" with { type: "json" };
import { careSvDrafts } from "./care-sv.drafts";
import { applyLedger, ledgerEntries } from "./ledger";
import versions from "./versions.json" with { type: "json" };

// Words from the care system itself: referrals, fees, sick leave, the records.
// Each one is anchored in care-sv.ledger.json to an open source a person can
// check it against: the termbank, a statute or an agency's own page.
export const careSv: Pack = {
  id: "care-sv",
  domain: "care",
  language: "sv",
  version: versions["care-sv"].version,
  licence: "CC BY-SA 4.0",
  terms: applyLedger(careSvDrafts, ledgerEntries(ledgerJson)),
  lexicon: [],
};
