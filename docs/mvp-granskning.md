# Testversionen för granskaren

En testversion av Paraeus där en språkmodell på din egen Mac förklarar svåra ord i en journalanteckning, utöver ordlistan och kortformerna. Ingenting lämnar datorn: modellen lyssnar bara på 127.0.0.1 och appen når bara den. Varje skärm säger "Testversion för granskning. Visa den inte för patienter." Granskaren markerar varje förklaring som rätt, fel eller ändrad, och svaren sparas som en CSV.

**Aldrig en riktig patients anteckning.** Bara påhittade anteckningar, skrivna för granskningen.

Alla kommandon körs i projektets mapp, med Node 22.

## Före

- Stäng tunga appar. Modellen behöver mycket minne.
- Portarna 4174 och 8099 ska vara lediga. Det här ska inte skriva ut något:

  ```bash
  lsof -nP -iTCP:4174 -iTCP:8099 -sTCP:LISTEN -t
  ```

## Starta

1. I en terminal:

   ```bash
   PARAEUS_MODELS=<mappen med modellfilerna> bash tools/model/start.sh
   ```

   Modellfilerna ligger inte i repot. `tools/model/models.json` säger vilka filer som är mätta och deras kontrollsummor.

   Den kontrollerar modellfilen (5 GB, några sekunder) och startar modellen. Vänta tills den här svarar ok. Den svarar 503 medan modellen laddas.

   ```bash
   curl -s 127.0.0.1:8099/health
   ```

2. I en annan terminal:

   ```bash
   pnpm mvp
   ```

3. Öppna exakt http://localhost:4174 (inte 127.0.0.1:4174). Modellen svarar bara den adressen.

4. Efter en uppdatering: appen sparar sig själv i webbläsaren. När "En ny version av Paraeus finns." visas, tryck "Uppdatera nu". Eller öppna sidan i ett privat fönster.

## Vad granskaren gör

1. Skriver tre påhittade anteckningar själv och klistrar in dem en i taget: "Klistra in en anteckning", "Läs anteckningen", "Spara och visa".
2. Trycker "Läs med AI på den här datorn". Ord som modellen förklarat får ett litet "AI".
3. Öppnar ett ord och svarar Rätt, Fel eller Ändra. Vid Ändra skriver hon sin förklaring och trycker Spara. Det gäller ordlistans ord också.
4. Går till granskningen ("Se granskningen", eller http://localhost:4174/#/granska) och trycker "Spara granskningen (CSV)".

Svaren finns bara i fliken. Spara CSV:n innan fliken stängs eller laddas om.

## Kortformerna

1. Skriv arket:

   ```bash
   node tools/glossary/sheet.mjs --pack short-forms-sv --out review/kortformer.csv
   ```

   Det hamnar i `review/kortformer.csv` och öppnas i Excel eller Numbers.

2. Granskaren fyller i "stämmer (ja/ändra/fel)" på varje rad, sitt förslag vid "ändra" och en kommentar om hon vill. Spara som CSV UTF-8.

3. För in svaren, med hennes roll:

   ```bash
   node tools/glossary/apply.mjs --pack short-forms-sv --csv <fil> --role sjuksköterska
   ```

   Eller `--role läkare`. Rader vars ord eller text har ändrats sedan arket skrevs hoppas över och skrivs ut som `stale`. Ord som arket saknar står kvar som `still open`. Kör sedan `pnpm test`. Ett rött test betyder att en text bryter mot reglerna.

## Stoppa

Ctrl-C i båda terminalerna.
