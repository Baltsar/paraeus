# Steg 0: ta bort all text ur din 1177-export

Skriptet gör en kopia av din export där bara **strukturen** finns kvar:
- Varje bokstav blir `x` eller `X` och varje siffra blir `0`.
- Kvar blir fältnamn, antal anteckningar, radbrytningar, längder och datumformat.
- Inne i själva anteckningstexten behålls bara vanliga rubriker som "Anamnes" och "Bedömning", och bara när de står först på en rad.
- Titel, författare och vårdenhet tas alltid bort.

Det behövs för att importen ska byggas mot hur en riktig export ser ut, utan att någon som bygger Paraeus ser din journal.

## Så kör du det

1. Exportera din journal som JSON med VictorStaflins tillägg eller hisham-stacks skript.
2. Kör kommandot nedan i Terminal, från den här mappen (`tools/scrub-export`). Byt ut sökvägen mot din fil.

```bash
node scrub.mjs --out ~/Desktop/struktur.scrubbed.json ~/Downloads/1177-journal.json
```

3. Öppna `struktur.scrubbed.json` och kontrollera själv att ingen läsbar text finns kvar.
4. Dela bara den filen. Lägg den aldrig i Paraeus-mappen eller i något repo.

**Skydd i skriptet:**
- Det skriver aldrig över en befintlig fil.
- Det vägrar spara utan ändelsen `.scrubbed.json`, så att `.gitignore` alltid håller filen utanför git.
- Det behöver inga beroenden och fungerar med Node 18 eller senare.

## Tester

Kör från repots rot:

```bash
node --test tools/scrub-export/
```

All data i testerna är påhittad.
