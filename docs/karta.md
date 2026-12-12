# Karta: vad man kan göra i Paraeus

En karta över allt man kan göra i Paraeus v1, var det finns och hur man gör. Skärmbilder tas av `pnpm e2e` och hamnar i `apps/web/e2e-shots/` (dator `desktop-*`, mobil `mobile-*`).

```
                         Välkommen  (#/)
          vänd kroppen: en mening, vad ordet betyder, en fråga
          ┌──────────────────┼───────────────────┐
     Prova demon      Klistra in (#/klistra-in)  Hämta hela journalen (#/hamta)
     (1 klick)        1–2 min, även mobil        10–15 min, dator + Chrome
     → Kroppen,       → anteckningen                │
       samma plats           │                      │
          └──────────────────┼──────────────────────┘
                             ▼
                      Översikt  (#/oversikt)
       ┌──────────┬──────────┼──────────────┬──────────────┐
  Senaste      Frågor att   Alla           Var i         Ord vi inte kan
  anteckningen ta med       anteckningar   kroppen       förklara än
       │          │          │              ▼
       │          │          │    Kroppen  (#/kropp)
       │          │          │    plats → anteckningarna som nämner den
       └──────────┴─────┬────┴──────────────┘
                        ▼
              Anteckning  (#/anteckning/…)
        ord förklaras · Läs noga · frågor · kopiera till egen AI
                        │
                        ▼
              Frågor att ta med  (#/fragor) → skriv ut / visa på mobilen

  Alltid längst ner: var din journal finns · Spara en kopia (zip) · Spara i en mapp
  Om  (#/om): språk · radera allt · version · licenser
```

## 1. Komma igång

| Jag vill … | Var | Så här |
|---|---|---|
| Se hur det fungerar utan min egen journal | Välkommen | Första skärmen är ett exempel. Dra i kroppen, tryck på den eller välj **Ländryggen** eller **Vänster höft**, så byts meningen, förklaringen och frågan. Tryck **Prova med en påhittad journal** för att gå in. Du hamnar på Kroppen, på den plats du läste om. Ett mörkt band visar att journalen är påhittad. Den sparas aldrig. |
| Prova med min egen anteckning, på mobilen | Välkommen → **eller klistra in en anteckning från 1177** | Öppna anteckningen på 1177.se, markera texten och kopiera. På mobil: håll fingret på texten, välj Markera alla, sedan Kopiera. Klistra in, tryck **Läs anteckningen**, kontrollera datum och typ, tryck **Spara och visa**. Du hamnar direkt i anteckningen. |
| Läsa in hela journalen | Välkommen → **Läs in din egen** → Hela journalen | Kräver dator med Chrome. Tre steg: installera VictorStaflins exportverktyg (länk finns), exportera från 1177 som JSON, släpp filen i Paraeus. Fungerar också med filer från hisham-stacks skript. |
| Öppna en kopia jag sparat förut | Välkommen → **Öppna en sparad kopia (zip)** | Välj zip-filen. Översikten kommer tillbaka precis som den var. |
| Läsa in nästa månads export | Översikt → **Lägg till ny export** | Släpp den nya filen. Bara nya anteckningar läggs till; Paraeus säger hur många som fanns redan. |

## 2. Förstå

| Jag vill … | Var | Så här |
|---|---|---|
| Veta vad som hände senast | Översikt → **Senaste anteckningen** | Läs början, tryck **Läs hela anteckningen**. |
| Förstå ett svårt ord | Anteckningen | Ord med prickad understrykning går att trycka på. Förklaringen öppnas under raden, med källan "Ur Paraeus ordlista · inte granskad". Även rubriker som "Status" och "Bedömning" förklaras. |
| Veta var journalen är osäker | Anteckningen | Osäkra ord som "misstänkt" och "möjlig" har en sandfärgad bakgrund och en halvfylld ring: **Läs noga**. Tryck på ordet för vad det betyder. |
| Se vilka ord som inte förklaras än | Översikt → **Ord vi inte kan förklara än** | Gapet visas öppet i stället för att döljas. Slå upp dem på 1177.se eller fråga. |
| Se var i kroppen | Översikt → **Var i kroppen** | Listan går från huvudet till benen och visar hur många anteckningar som nämner varje plats. En ring på figuren betyder att platsen sitter på ryggsidan. Tryck på en plats så öppnas den på skärmen Kroppen. **Se hela kroppen** öppnar skärmen utan att någon plats är vald. |
| Se vad journalen skriver om en plats | **Kroppen** i menyn | Varje plats visar hur många anteckningar som nämner den och de två senaste meningarna, ordagrant ur journalen och med datum. Tryck på platsen, eller på dess punkt på kroppen i 3D. Då öppnas anteckningarna som nämner den, de nyaste först, med länk till var och en. Är de fler än tio finns en knapp, till exempel **Visa alla 12 anteckningar**. **Läs noga** vid en plats betyder att någon av meningarna om den har ett osäkert ord. **Läs noga** vid en anteckning i en öppen plats betyder att anteckningen har ett osäkert ord någonstans, även om det inte finns i meningarna som visas där. |
| Se platserna på kroppen | **Kroppen** i menyn | På en bred skärm står kroppen i mitten med en linje från varje plats, streckad om platsen sitter på den sida som är vänd bort. På mobilen står platserna under kroppen. **Framifrån** och **Bakifrån** vänder kroppen i 3D. **Visa enkel figur** och **Visa kroppen i 3D** byter figur. |
| Hitta en viss anteckning | Översikt → **Alla anteckningar** | Tidslinjen visar datum, typ, "Läs noga" och antal frågor. Högst tre tryck till vilken anteckning som helst. |

## 3. Förbereda besöket

| Jag vill … | Var | Så här |
|---|---|---|
| Veta vad jag kan fråga | Översikt → **Frågor att ta med**, eller i varje anteckning | Frågorna kommer från ord som "misstänkt" och "oförändrad" och citerar den del av meningen det gäller. |
| Välja och skriva ut frågor | **Frågor** i menyn | Bocka för (inget är förbockat), skriv gärna en egen fråga, tryck **Skriv ut valda frågor**. Utskriften säger att frågorna kommer från Paraeus, inte från vården. Välj gärna högst tre. |

## 4. Fråga min egen AI, säkrare

| Jag vill … | Var | Så här |
|---|---|---|
| Få en anteckning förklarad av min AI | Anteckningen → **Kopiera till din egen AI** | Du ser exakt vad som kopieras, vad som maskerats (personnummer, samordningsnummer, telefon, e-post, postnummer) och att författare och vårdenhet är utelämnade. Varningen säger att texten inte är anonym. Paraeus skickar inget; du klistrar själv in där du vill. |

## 5. Äga och kontrollera

| Jag vill … | Var | Så här |
|---|---|---|
| Veta var min journal finns | Raden längst ner | Den säger alltid om journalen är sparad i webbläsaren eller inte sparas alls. På mobilen följer den med när journalen är din egen. Den påhittade sparas inte, så där står raden sist på sidan. |
| Spara en egen kopia | Raden längst ner → **Spara en kopia (zip)**, eller **Spara i en mapp** (Chrome och Edge på dator) | Zip-filen innehåller hela mappen: källfilerna, läsbara Markdown-filer och `paraeus.json`. Den är inte krypterad. |
| Radera allt | **Om** → **Radera allt i den här webbläsaren** | Två steg. Paraeus säger bara att det är raderat när det verkligen är det. |
| Byta språk | **SV / EN** uppe till höger, eller **Om** (på mobilen bara **Om**, som ligger längst ner på sidan när en journal är inläst) | Appens text byter språk. Journalen själv är svensk. En förklaring kan också visas på arabiska eller spanska: tryck på **العربية** eller **Español** under förklaringen. Översättningen står som inte granskad, på läsarens eget språk, tills den svenska texten är granskad av en kliniker och en frivillig som talar språket har kontrollerat översättningen. |
| Använda Paraeus utan internet | Var som helst | Efter första besöket fungerar allt offline. Appen uppdaterar sig aldrig utan att fråga. |
| Kontrollera vilken kod som körs | **Om** → Version | Versionen och commit visas. Koden har licensen AGPL-3.0. |

## Det som inte finns än

Se `VISION.md`. I korthet: PDF från 1177, uppläsning, en granskad ordlista, årssammanfattning, inspelade läkarsamtal (v1.2) och valfri egen AI (v2). Paraeus kommer aldrig att räkna ut risker eller ställa diagnoser.
