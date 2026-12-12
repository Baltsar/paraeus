<!-- Visionen ägs av kaptenen. Ändringar av löftena går via ett ärende. -->
# Paraeus: visionen och vad som är kvar

## Visionen

**Din journal är din.** Paraeus gör den läsbar, lägger den på din kropp och gör den klar för vilken AI du vill. Ingen behöver få den för att du ska förstå den.

Tre löften som aldrig ändras:

1. **Journalen stannar hos dig.** Den läses i din webbläsare. Inget skickas utan ditt ja, och då bara en anteckning i taget.
2. **Vi förklarar orden, inte din hälsa.** Ingen diagnos, inga risktal. Det gör vården.
3. **Allt är öppet.** Koden är öppen källkod under AGPL-3.0, och ordlistan är fri under CC BY-SA 4.0. Den som bygger vidare måste dela med sig på samma villkor.

## Hur vi bestämmer

Paraeus har en kapten, Baltsar, som håller visionen och säger ja eller nej till stora ändringar. Alla får föreslå.

- **Små rättelser:** öppna en pull request direkt.
- **Något större:** öppna ett ärende först och beskriv vad du vill göra och varför. Då slipper du bygga något som inte passar visionen.
- **Ett förslag bryter mot ett av de tre löftena:** då blir svaret nej, hur bra idén än är.

## Det här fungerar i dag

- Läs in din journal från 1177. Den stannar i din webbläsare.
- Kroppen i 3D med de platser journalen nämner.
- Svåra ord förklaras ur en ordlista med omkring 850 ord.
- Kopiera en anteckning till din egen AI, maskerad.
- AI förklarar resten om du säger ja, med din egen nyckel till Berget, Mistral, OpenAI eller Claude.

## Vad som är kvar, och var du behövs

### Kan du koda

| Uppgift | Varför den behövs | Storlek |
|---|---|---|
| **Kör webbläsartesterna i CI.** Typecheck, lint och tester körs redan på varje pull request, men inte Playwright-testerna (`pnpm e2e`) | Så att ett fel i flödena syns innan någon slår ihop | Bra första uppgift |
| **Uppdatera kartan** i `docs/karta.md`, som beskriver hur appen såg ut i november | Så att den som är ny hittar rätt | Bra första uppgift |
| **Dölj namn** innan något lämnar webbläsaren | I dag döljs personnummer, telefon, e-post och postnummer, men namn kan finnas kvar | Stor |
| **Firefox och Safari**: lagring, utskrift, 3D-kroppen och pekskärm | Allt är bara provat i Chromium | Mellan |
| **Mät AI-tjänsterna** på påhittade anteckningar: hur ofta har de fel? | Ingen av de fyra tjänsterna är mätt än | Mellan |
| **Ett tydligt sätt att lägga till nya format** och ett schema för `paraeus.json` | Då kan fler vägar in byggas utan att röra kärnan | Mellan |
| **Flytta testvägens server till EU** | Den går i dag via Vercel, ett amerikanskt företag | Mellan |
| **Lokal MCP för Claude Desktop** | Så att din egen AI kan läsa journalen på din dator | Mellan |

### Jobbar du i vården

| Uppgift | Varför den behövs |
|---|---|
| **Granska ordlistan**, ett ord i taget | Inget av de omkring 850 orden är granskat än. Appen säger "inte granskad" tills någon i vården har läst förklaringen. |
| **Ange källor** till förklaringarna | Varje förklaring ska visa var den kommer ifrån. |

### Talar du fler språk

| Uppgift | Varför den behövs |
|---|---|
| **Översätt förklaringarna** till arabiska och spanska först, sedan fler språk | Många som läser en svensk journal har ett annat modersmål. Varje översättning granskas av en frivillig som talar språket. |

### Kan du design eller klarspråk

| Uppgift | Varför den behövs |
|---|---|
| **Tillgänglighet**: skärmläsare, tangentbord och kontrast | Paraeus ska gå att använda för alla. |
| **Klarspråk** i förklaringarna | Det ska gå att förstå för en tolvåring. |

## Det här bygger vi inte

- En egen riskmotor eller diagnos. Det kräver CE-märkning och är vårdens jobb.
- En betald tjänst som ser din hälsodata.
- En egen skrapa för 1177.

## Kom igång

1. Läs `CONTRIBUTING.md`.
2. Välj ett ärende som är märkt **bra första uppgift**.
3. Skriv i ärendet att du tar det, så att två inte gör samma sak.
