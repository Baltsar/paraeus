import { describe, expect, it } from "vitest";
import type { Aside } from "./aside";
import { asideOf, earlierYearOf } from "./aside";

type Span = { start: number; end: number };

const spanOf = (sentence: string, word: string): Span => {
  const start = sentence.indexOf(word);
  if (start === -1) throw new Error(`"${word}" is not in "${sentence}"`);
  return { start, end: start + word.length };
};

// The aside of the first `place` in the sentence. `others` are the sentence's
// other place words, as the annotator would have found them.
const asideAt = (sentence: string, place: string, others: readonly string[] = [], about?: "relative"): Aside | null => {
  const mention = spanOf(sentence, place);
  const places = [mention, ...others.map((word) => spanOf(sentence, word))];
  return asideOf(sentence, { ...mention, ...(about === undefined ? {} : { about }) }, places);
};

describe("asideOf", () => {
  it.each([
    ["Ingen skallfraktur.", "skallfraktur"],
    ["Ingen smärta i bröstet.", "bröstet"],
    ["Ingen ömhet över L1.", "L1"],
    ["Inga tecken till hjärtsvikt.", "hjärtsvikt"],
    ["Ingen smärta i bröstet eller buken.", "buken"],
    ["Ingen misstanke om pneumoni i höger lunga.", "lunga"],
    ["Inga misstänkta förkalkningar i vänster bröst.", "bröst"],
    ["Inga frakturer i skallvalvet.", "skallvalvet"],
    ["Ingen blödning i bakre skallgropen.", "skallgropen"],
    ["DT buk: ingen fraktur i höften.", "höften"],
    ["Hjärta: ua.", "Hjärta"],
    ["Lungor u.a.", "Lungor"],
    ["Lungor u.a. Knät svullet.", "Lungor"],
    ["Buk utan anmärkning.", "Buk"],
    ["Buk: normal.", "Buk"],
    ["Höger knä: ingen svullnad.", "knä"],
    ["Buk: mjuk, oöm.", "Buk"],
    ["Buk: Mjuk och oöm.", "Buk"],
    ["Buk: mjuk, oöm, inga resistenser.", "Buk"],
    ["Hjärta: RR, inga blåsljud.", "Hjärta"],
    ["Hjärta: regelbunden rytm, inga biljud.", "Hjärta"],
    ["Lungor: Vesikulärt andningsljud bilat.", "Lungor"],
    ["Lungor: normala andningsljud hö = vä.", "Lungor"],
  ])("rules out: %s (%s)", (sentence, place) => {
    expect(asideAt(sentence, place)).toBe("ruled-out");
  });

  it.each([
    ["Hjärta och lungor: ua.", "lungor", ["Hjärta"]],
    ["Hjärta/lungor: ua.", "Hjärta", ["lungor"]],
    ["Hjärta/lungor: ua.", "lungor", ["Hjärta"]],
    ["Hals ua, hjärta RR, lungor ua.", "Hals", ["hjärta", "lungor"]],
    ["Hals ua, hjärta RR, lungor ua.", "hjärta", ["Hals", "lungor"]],
    ["Ingen smärta i bröstet men ont i buken.", "bröstet", ["buken"]],
    ["Ingen feber, ingen smärta i bröstet.", "bröstet", []],
  ])("reads a sentence of several places: %s (%s)", (sentence, place, others) => {
    expect(asideAt(sentence, place, others)).toBe("ruled-out");
  });

  // The design of 2026-12-01 lists these: a blind review found that a looser
  // rule took the light from them.
  it.each([
    ["Oöm knöl i vänster bröst.", "bröst"],
    ["Ingen puls i höger fot.", "fot"],
    ["Kan inte lyfta vänster arm.", "arm"],
    ["Det går inte att utesluta fraktur i höger handled.", "handled"],
    ["Smärtan sitter inte i knät utan i höften.", "höften"],
    ["Smärtan sitter inte i knät utan i höften.", "knät"],
    ["Ingen ömhet utom över L1.", "L1"],
    ["Går utan stöd och har ont i höften.", "höften"],
    ["Hade inte ont i bröstet förrän i dag.", "bröstet"],
    ["Fortsatt smärta i höger knä trots normal röntgen.", "knä"],
    ["Vänster knä är varmare än normalt.", "knä"],
    ["Föll hos dottern och slog i höger höft.", "höft"],
    ["Tryck över bröstet sedan mamma dog.", "bröstet"],
    ["Tidigare sjukdomar: Egen hjärtinfarkt 2019.", "hjärtinfarkt"],
  ])("leaves the design's examples lit: %s (%s)", (sentence, place) => {
    expect(asideAt(sentence, place)).toBeNull();
  });

  it.each([
    ["Kan inte röra handen.", "handen"],
    ["Kan ej stödja på höger ben.", "ben"],
    ["Icke-småcellig lungcancer.", "lungcancer"],
    ["Kan inte gå utan smärta i höger höft.", "höft"],
    ["Föll utan att slå i huvudet.", "huvudet"],
    ["Smärta i buken utan feber.", "buken"],
    ["Ingen ömhet i buken och knöl i vänster bröst.", "bröst"],
    ["Ingen feber, ont i halsen.", "halsen"],
    ["Inga reflexer i benen.", "benen"],
    ["Ingen förbättring av smärtan i knät.", "knät"],
    ["Inga tecken på förbättring i knät.", "knät"],
    ["Utan anmärkning i buken förutom ömhet i höger fossa.", "buken"],
    ["Höger knä: ingen svullnad men öm.", "knä"],
    ["Höger knä: inga synliga förändringar, öm vid palpation.", "knä"],
    ["Buk: mjuk, öm i höger fossa.", "Buk"],
    ["Hjärta: RR, inga blåsljud, takykard.", "Hjärta"],
    ["Lungor: inga andningsljud höger.", "Lungor"],
    ["Knät normalt stort men varmt.", "Knät"],
    ["Svullnad i knät, mjuk och oöm.", "knät"],
    ["Svullnad i knät mjuk och oöm.", "knät"],
    ["Smärta i bröstet.", "bröstet"],
    ["Ingen tidigare hjärt-kärlsjukdom.", "hjärt"],
    // A blind review on 2026-12-06 wrote these to break the rules.
    ["Ingen tidigare smärta i ländryggen, debuterade akut i går.", "ländryggen"],
    ["Ingen smärta i höger arm men helt utan känsel.", "arm"],
    ["Ingen misstanke om fraktur i bäckenet, dock kvarstående svår smärta.", "bäckenet"],
    ["Inget fel i vänster ben, men kan inte belasta det.", "ben"],
    ["Ingen rodnad i armen, svullen och varm vid palpation.", "armen"],
    ["Ingen skallfraktur i huvudet, dock stort hematom.", "huvudet"],
    ["Inga tecken på luxation i höfterna, asymmetriska hudveck.", "höfterna"],
    ["Ingen smärta i bröstet men ont i buken.", "bröstet"],
  ])("leaves a finding lit: %s (%s)", (sentence, place) => {
    expect(asideAt(sentence, place)).toBeNull();
  });

  it("stops a status list at a comma only where a known place begins", () => {
    // Without "hjärta" as a place the comma may start a finding about the neck.
    expect(asideAt("Hals ua, hjärta RR.", "Hals")).toBeNull();
  });

  it("puts a relative's mention aside", () => {
    expect(asideAt("Hereditet för hjärtinfarkt hos far.", "hjärtinfarkt", [], "relative")).toBe("relative");
  });
});

describe("earlierYearOf", () => {
  const yearAt = (sentence: string, place: string, noteDate: string | null): number | null =>
    earlierYearOf(sentence, spanOf(sentence, place), noteDate);

  it.each([
    ["Hjärtinfarkt 2009.", "Hjärtinfarkt", 2009],
    ["Tidigare sjukdomar: Egen hjärtinfarkt 2019.", "hjärtinfarkt", 2019],
    ["Tidigare: Opererad för bröstcancer 2015, recidivfri.", "bröstcancer", 2015],
    ["Opererad i höger knä 2019, nu åter ont i knät.", "knä", 2019],
  ])("reads the year: %s", (sentence, place, year) => {
    expect(yearAt(sentence, place, "2026-11-03")).toBe(year);
  });

  it.each([
    ["Opererad i höger knä 2019, nu åter ont i knät.", "knät", "2026-11-03"],
    ["Operation i buken 2012 med nu uppkommet bråck i buken.", "buken", "2026-11-03"],
    ["Blödning 2000 ml i buken.", "buken", "2026-11-03"],
    ["Ascites 2000 ml i buken.", "buken", "2026-11-03"],
    ["Ont i knät sedan 2019.", "knät", "2026-11-03"],
    ["Ont i knät från 2019.", "knät", "2026-11-03"],
    ["Röntgen av knät 2019-04-02.", "knät", "2026-11-03"],
    ["Hjärtinfarkt 2026.", "Hjärtinfarkt", "2026-11-03"],
    ["Hjärtinfarkt 2009.", "Hjärtinfarkt", null],
    ["Smärta i bröstet.", "bröstet", "2026-11-03"],
  ])("reads no earlier year: %s (%s)", (sentence, place, noteDate) => {
    expect(yearAt(sentence, place, noteDate)).toBeNull();
  });
});
