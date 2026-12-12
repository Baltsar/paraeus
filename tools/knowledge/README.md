# Knowledge

Verktyg för ordlistans källor. Termbanken har sin egen beskrivning i
`termbank/README.md`.

## Kontrollera källor igen

`recheck.mjs` jämför varje kontrollerad källa i paketens ledgerfiler med
dagens källor:

- En termbankskälla jämförs med den nyaste ögonblicksbilden i
  `tools/knowledge/termbank/`. Har ordet tagits bort eller ändrats får
  förklaringen status `needs_recheck` och en orsak.
- En lag- eller myndighetssida får samma status när den kontrollerades för
  mer än ett år sedan (365 dagar, `RECHECK_AFTER_DAYS` i
  `packages/core/src/packs/ledger.ts`).

Förklaringen visas fortfarande, men med etiketten att den behöver ses över.
Bara poster som redan är `source_checked` eller `clinician_reviewed` ändras.

Kör från repo-roten:

```bash
node tools/knowledge/recheck.mjs --dry-run
node tools/knowledge/recheck.mjs
```

`--dry-run` skriver ingenting. Utan den skrivs varje ledger som ändrats och
`version.mjs` körs för det paketet. `--packs <katalog>` och
`--snapshots <katalog>` byter katalogerna, och `--today YYYY-MM-DD` sätter
dagens datum.
