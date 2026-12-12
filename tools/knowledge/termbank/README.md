# Termbanken

En ögonblicksbild av Socialstyrelsens termbank, utgåva 4.3.6 av 2025-12-17.
Materialet är CC0.

Källa: Socialstyrelsens termbank,
<https://www.socialstyrelsen.se/siteassets/sharepoint-dokument/dokument-webb/ovrigt/socialstyrelsenstermbank_komplett.xml>

Ange källa och version när du använder materialet.

## Bygg om filerna

Kör från repo-roten. `fetch` hämtar termbanken och skriver `4.3.6.json`:

```bash
python3 tools/knowledge/termbank.py fetch
```

`lookup` slår upp vårdorden i ögonblicksbilden och skriver `care-words.json`:

```bash
python3 tools/knowledge/termbank.py lookup \
  --snapshot tools/knowledge/termbank/4.3.6.json \
  --words "remiss,egenremiss,epikris,återbesök,vårdcentral,sjukskrivning,läkarintyg,provsvar,vårdgaranti,högkostnadsskydd,frikort,patientavgift,slutenvård,öppenvård,utskrivning,Försäkringskassan,förnyad medicinsk bedömning,vårdplan,journalanteckning,referensintervall" \
  --out tools/knowledge/care-words.json
```

`parse <fil.xml> --out <katalog>` gör samma sak som `fetch` utan nätverk, från en
lokal fil.
