import { describe, expect, it } from "vitest";
import type { Annotation, AnnotationKind, Pack, Sentence, SourceDocument } from "./model";
import { PackSchema } from "./model";
import { splitSentences } from "./lang/sv/sentences";
import { annotate } from "./annotate";
import { healthSv } from "./packs/health-sv";

const DOCUMENT_ID = "0123456789abcdef";

const makeDoc = (text: string): SourceDocument => ({
  id: DOCUMENT_ID,
  domain: "health",
  sourceKind: "1177-note",
  title: null,
  author: null,
  issuer: null,
  date: null,
  receivedAt: null,
  language: "sv",
  text,
  origin: { connector: "victor-json", file: "made-up.json", index: 0, externalId: null },
});

const annotateText = (text: string): { sentences: Sentence[]; annotations: Annotation[] } => {
  const doc = makeDoc(text);
  const sentences = splitSentences(doc);
  const annotations = annotate(sentences, [healthSv], [doc]);

  for (const annotation of annotations) {
    const sentence = sentences.find(({ id }) => id === annotation.sentenceId);
    if (sentence === undefined) throw new Error(`Unknown sentence ${annotation.sentenceId}`);
    expect(sentence.text.slice(annotation.start, annotation.end)).toBe(annotation.text);
  }

  return { sentences, annotations };
};

const ofKind = (annotations: Annotation[], kind: AnnotationKind): Annotation[] =>
  annotations.filter((annotation) => annotation.kind === kind);

const values = (annotations: Annotation[], kind: AnnotationKind): (string | null)[] =>
  ofKind(annotations, kind).map((annotation) => annotation.value);

const texts = (annotations: Annotation[], kind: AnnotationKind): string[] =>
  ofKind(annotations, kind).map((annotation) => annotation.text);

describe("annotate", () => {
  it("finds terms, a sided region, a side and time phrases", () => {
    const { annotations } = annotateText(
      "Rtg vänster höft: måttlig coxartros, oförändrad jämfört med föregående.",
    );

    expect(values(annotations, "term")).toEqual(["Rtg", "coxartros"]);
    expect(values(annotations, "region")).toContain("hip-left");
    expect(values(annotations, "region").every((value) => value === "hip-left")).toBe(true);
    expect(values(annotations, "side")).toEqual(["vänster"]);
    expect(texts(annotations, "time")).toEqual(["oförändrad", "jämfört med", "föregående"]);
  });

  it("annotates a negation and nothing else", () => {
    const { annotations } = annotateText("Ingen feber.");

    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.kind).toBe("negation");
    expect(annotations[0]?.text).toBe("Ingen");
    expect(annotations[0]?.value).toBeNull();
    expect(annotations[0]?.pack).toBe("sv");
  });

  it("never guesses a side from a bare region", () => {
    const { annotations } = annotateText("Smärta i höften.");

    expect(values(annotations, "region")).toEqual(["hip"]);
    expect(ofKind(annotations, "side")).toEqual([]);
  });

  it("reads benet as a leg, and never bare ben, which is bone as well", () => {
    expect(values(annotateText("Ont i benet.").annotations, "region")).toEqual(["leg"]);
    expect(values(annotateText("Transplantat av ben från höften.").annotations, "region")).toEqual(["hip"]);
  });

  it("reads the abbreviated side hö", () => {
    const { annotations } = annotateText("Hö knä svullet.");

    expect(values(annotations, "region")).toEqual(["leg-right"]);
  });

  it("keeps a region plain when both sides are named", () => {
    const { annotations } = annotateText("Smärta i båda knäna.");

    expect(values(annotations, "region")).toEqual(["leg"]);
    expect(values(annotations, "side")).toEqual(["båda"]);
  });

  describe("a side belongs only to the place beside it", () => {
    const regionsIn = (text: string): (string | null)[] => values(annotateText(text).annotations, "region");

    it.each([
      ["Ont i vänster arm och benet.", ["arm-left", "leg"]],
      ["Mormor har ont i benen, höger arm svullen.", ["leg", "arm-right"]],
      ["Vänster arm och ben svullna.", ["arm-left", "leg"]],
      ["Rtg vänster höft och höger knä", ["hip-left", "leg-right"]],
      ["Utgjutning i höger knä, ömhet i vänster fotled.", ["leg-right", "leg-left"]],
      ["Höger knä: svullet. Vänster höft ömmar.", ["leg-right", "hip-left"]],
      ["Vä axel öm, hö knä svullet.", ["arm-left", "leg-right"]],
      ["Vä axel öm och knät svullet.", ["arm-left", "leg"]],
      // The side may stand after the place.
      ["Röntgen axel vänster, två projektioner.", ["arm-left"]],
      ["Axel och höft vänster.", ["arm", "hip-left"]],
      ["Ont i knät på höger sida.", ["leg-right"]],
      ["Höft dx u.a.", ["hip-right"]],
      ["Knä sin u.a.", ["leg-left"]],
      // Another place stands between.
      ["Vänster höft svullen med smärta i knät.", ["hip-left", "leg"]],
      ["Vänster knä svullet med smärta i höften.", ["leg-left", "hip"]],
      ["Vänster axel öm med smärta i knät.", ["arm-left", "leg"]],
      ["Knä efter höft vänster.", ["leg", "hip-left"]],
      ["Vänster höft svullen vänster knä ömt.", ["hip-left", "leg-left"]],
      // A place that has no sides does not stand in the way.
      ["Smärta från vänster ländrygg ut i benet.", ["spine-lumbar", "leg-left"]],
      // Another word for the same place does not, and neither does a colon.
      ["Rtg vänster höft: måttlig coxartros.", ["hip-left", "hip-left"]],
      ["Vänster underben svullet från knät till foten.", ["leg-left", "leg-left", "leg-left"]],
      ["Pneumoni i vänster lunga, svullet höger knä.", ["chest", "leg-right"]],
      // The pronoun "sin" is no side, so the one real side is read.
      ["Han slog i sin handled och höger knä.", ["arm", "leg-right"]],
      ["Har brutit sin högra arm.", ["arm-right"]],
      ["Han har ont i sin högra axel.", ["arm-right"]],
      // Axel is the name only where the sentence shows a person.
      ["Pratat med Axel om skolan.", []],
      ["Sonen Axel har ont i axeln.", ["arm"]],
      ["Remiss från Axel Berg, ortopedkliniken.", []],
      ["Axel, 7 år, kommer med pappa.", []],
      ["Axel öm.", ["arm"]],
      ["Axel: nedsatt abduktion.", ["arm"]],
      ["Status: Axel öm.", ["arm"]],
      ["Hö Axel öm.", ["arm-right"]],
      ["Patienten har ont i Axel sedan två veckor.", ["arm"]],
      ["Uppger ömhet över Axel.", ["arm"]],
      // A blind review on 2026-12-06 wrote these; a looser rule lost the shoulder.
      ["Röntgen Axel hö: fraktur i collum chirurgicum.", ["arm-right"]],
      ["Luxation Axel hö reponerad på akuten.", ["arm-right"]],
      ["MR Axel vänster visar ruptur av supraspinatussenan.", ["arm-left"]],
      ["Problem med Axel hö sedan fallet.", ["arm-right"]],
    ])("reads %s as %j", (text, regions) => {
      expect(regionsIn(text)).toEqual(regions);
    });

    it.each([",", ";", ".", "?", "!", " och", " men", " dock", " samt", " medan", " resp", " resp.", " OCH"])(
      "ends the clause at: %s",
      (end) => {
        expect(regionsIn(`Vänster arm svullen${end} benet ömt.`)).toEqual(["arm-left", "leg"]);
        expect(regionsIn(`Benet ömt${end} vänster arm svullen.`)).toEqual(["leg", "arm-left"]);
      },
    );

    it.each([
      "Vänster sida öm sedan 2023, benet svullet.",
      "Vänster sida öm sedan 2023. benet svullet.",
      "Vänster sida öm,2 cm sår på benet.",
      "Vänster sida öm.2 cm sår på benet.",
    ])("ends the clause at a mark beside a number: %s", (text) => {
      expect(regionsIn(text)).toEqual(["leg"]);
    });

    it.each([
      "Vänster 3,5 cm lång reva på knät.",
      "Vänster 3.5 cm lång reva på knät.",
      "Vänster menisk i knät trasig.",
      "På vänster sida är problemen i knät störst.",
    ])("does not end the clause inside a number or a word: %s", (text) => {
      expect(regionsIn(text)).toEqual(["leg-left"]);
    });

    // The point belongs to the word, as in "vä." and "p.g.a.".
    it.each([
      ["Vä. knä svullet.", ["leg-left"]],
      ["VÄ. knä svullet.", ["leg-left"]],
      ["Hö. axel öm.", ["arm-right"]],
      ["Svullen hö. axel.", ["arm-right"]],
      ["Dx. knä svullet.", ["leg-right"]],
      ["Knä värre på vä. sida.", ["leg-left"]],
      ["Vänster sida, knä sin. svullet.", ["leg-left"]],
      ["På vänster sida sin. svullet knä.", ["leg-left"]],
      ["På vänster sida p.g.a. svullet knä.", ["leg-left"]],
      ["På vänster sida v. svullet knä.", ["leg-left"]],
    ])("does not end the clause at the point of a shortened word: %s", (text, regions) => {
      expect(regionsIn(text)).toEqual(regions);
    });

    it.each([
      ["Vänster sida öm. knät svullet.", ["leg"]],
      ["På vänster sida bil. svullna knän", ["leg"]],
      ["Vänster sida se bild 3a. knät svullet.", ["leg"]],
      ["Vänster sida över. knät svullet.", ["leg"]],
      ["Vänster sida öm, vä, knät svullet.", ["leg"]],
      // The splitter does not end the sentence after "u.a.", so the clause must.
      ["Vänster lunga u.a. Knät svullet.", ["chest", "leg"]],
      ["Vänster lunga u.a. 2 cm sår på knät.", ["chest", "leg"]],
      ["Vänster höft u.a. Höger knä svullet.", ["hip-left", "leg-right"]],
    ])("still ends the clause at the end of a sentence: %s", (text, regions) => {
      expect(regionsIn(text)).toEqual(regions);
    });

    it.each([
      // Both sides, or the word for both, in the clause.
      ["Höger knä svagare än vänster knä.", ["leg", "leg"]],
      ["Vänster höft höger knä.", ["hip", "leg"]],
      ["Vänster/höger knä ömt.", ["leg"]],
      ["Vänster knä sämst av båda.", ["leg"]],
      ["Vänster arm svullen, båda benen svaga.", ["arm-left", "leg"]],
      ["Bilateral coxartros, vänster höft värst.", ["hip", "hip-left"]],
      ["Båda lungorna u.a., svullet vänster knä.", ["chest", "leg-left"]],
    ])("keeps the place plain: %s", (text, regions) => {
      expect(regionsIn(text)).toEqual(regions);
    });

    // A plain place is both sides. Two sides in a sentence may speak of the same
    // place, and then one side of it must not go dark.
    it.each([
      ["Smärta i höger och vänster arm.", ["arm"]],
      ["Vä och hö knä ömt.", ["leg"]],
      ["Höger, vänster arm svaga.", ["arm"]],
      ["Vänster knä svullet, ibland även höger.", ["leg"]],
      ["Vänster knä svullet, höger något ömt.", ["leg"]],
      ["Vänster knä ömt, ibland båda.", ["leg"]],
      ["Smärta i höger och vänster knä samt vänster höft.", ["leg", "hip"]],
      ["Ont i knä vänster och höger axel.", ["leg", "arm"]],
      ["Vänster arm svag och höger starkare än benen.", ["arm", "leg"]],
      // The side has a place of its own, and the other place has none.
      ["Ont i axeln efter fall på vänster höft, höger knä ömt.", ["arm", "hip-left", "leg-right"]],
      ["Cysta i vänster njure med smärta i benet, höger höft öm.", ["abdomen", "leg", "hip-right"]],
      ["Vänster knä varmare än andra knät, höger höft öm.", ["leg-left", "leg", "hip-right"]],
      // "Sin" before a place is "his" or "her", and "högre" is "higher".
      ["Ont i sin axel.", ["arm"]],
      ["Ont i axeln sedan sin olycka.", ["arm"]],
      // Axel is also a first name. It still lights the shoulder, since "Axel öm."
      // is a finding and hiding one is worse than a mention too many.
      ["Axel kom med sin mamma.", ["arm"]],
      ["Axel öm.", ["arm"]],
      ["Axel och höft vänster.", ["arm", "hip-left"]],
      ["Sin. knä svullet.", ["leg"]],
      ["Axel dx et sin.", ["arm"]],
      ["Högre handled och vänster knä.", ["arm", "leg"]],
      ["Höften sitter högre.", ["hip"]],
    ])("makes no side go dark: %s", (text, regions) => {
      expect(regionsIn(text)).toEqual(regions);
    });
  });

  it("annotates dates and numbers without counting the date parts", () => {
    const { annotations } = annotateText("Kontroll 2024-05-03, Hb 132.");

    expect(texts(annotations, "date")).toEqual(["2024-05-03"]);
    expect(values(annotations, "date")).toEqual(["2024-05-03"]);
    expect(texts(annotations, "number")).toEqual(["132"]);
    expect(values(annotations, "number")).toEqual(["132"]);
  });

  it.each(["Det skall göras.", "Huvudsakligen trött.", "Huvuddiagnos enligt ovan.", "Vad händer nu?", "Det händer ibland."])(
    "reads no place in the everyday words of: %s",
    (text) => {
      expect(ofKind(annotateText(text).annotations, "region")).toEqual([]);
    },
  );

  it("does not read vad as a region", () => {
    const { annotations } = annotateText("Vad gör vi nu?");

    expect(ofKind(annotations, "region")).toEqual([]);
  });

  it("finds a lumbar region and a glossary term", () => {
    const { annotations } = annotateText("L1 kotkropp sänkt.");

    expect(values(annotations, "region")).toContain("spine-lumbar");
    expect(values(annotations, "term")).toContain("kotkropp");
    expect(values(annotations, "number")).toEqual([]);
  });

  it("keeps real numbers next to codes", () => {
    const { annotations } = annotateText("Hb 132, CRP 2,5 vid kontroll Th12.");

    expect(values(annotations, "number")).toEqual(["132", "2.5"]);
    expect(values(annotations, "region")).toContain("spine-thoracic");
  });

  it("returns nothing for a sentence without matches", () => {
    const { annotations } = annotateText("Patienten mår bra.");

    expect(annotations).toEqual([]);
  });

  it("produces a valid pack", () => {
    expect(() => PackSchema.parse(healthSv)).not.toThrow();
    expect(healthSv.id).toBe("health-sv");
    expect(healthSv.licence).toBe("CC BY-SA 4.0");
  });

  it("annotates a number written against its unit", () => {
    const { annotations } = annotateText("Alvedon 500mg x 4.");
    expect(values(annotations, "number")).toEqual(["500", "4"]);
  });

  it("says whose a place and a term are when a closed form does", () => {
    const { annotations } = annotateText("Far hade coxartros.");

    expect(annotations).toStrictEqual([
      { kind: "term", sentenceId: `${DOCUMENT_ID}:0`, start: 9, end: 18, text: "coxartros", value: "coxartros", pack: "health-sv", about: "relative" },
      { kind: "region", sentenceId: `${DOCUMENT_ID}:0`, start: 9, end: 18, text: "coxartros", value: "hip", pack: "health-sv", about: "relative" },
    ]);
    // A word that names neither a place nor a term is never about anyone.
    const numbers = ofKind(annotateText("Hereditet för hjärtinfarkt (far, 61 år).").annotations, "number");
    expect(numbers.map((annotation) => Object.hasOwn(annotation, "about"))).toEqual([false]);
  });

  it.each([
    ["Hereditet för hjärtinfarkt (far, 61 år).", "relative"],
    ["Far fick hjärtinfarkt.", "relative"],
    ["Far hade lunginflammation.", "relative"],
    ["Inläggs på hjärtavdelning för observation.", "care-unit"],
    ["Inläggs på hjärtavdelningen.", "care-unit"],
  ])("dims the place of: %s", (text, about) => {
    const regions = ofKind(annotateText(text).annotations, "region");

    expect(regions.map((region) => region.about)).toEqual([about]);
  });

  // toEqual cannot tell a missing key from an undefined one, and the folder on
  // disk must not change for the person's own mentions.
  it.each([
    "Oöm knöl i vänster bröst.",
    "Ingen puls i höger fot.",
    "Kan inte lyfta vänster arm.",
    "Det går inte att utesluta fraktur i höger handled.",
    "Smärtan sitter inte i knät utan i höften.",
    "Ingen ömhet utom över L1.",
    "Går utan stöd och har ont i höften.",
    "Hade inte ont i bröstet förrän i dag.",
    "Fortsatt smärta i höger knä trots normal röntgen.",
    "Vänster knä är varmare än normalt.",
    "Föll hos dottern och slog i höger höft.",
    "Tryck över bröstet sedan mamma dog.",
    "Tidigare sjukdomar: Egen hjärtinfarkt 2019.",
    "Hereditet för hjärtinfarkt, nu tryckande smärta i bröstet.",
    "Inga reflexer i benet.",
    "Ingen känsel i vänster fot.",
    "Ingen rörlighet i höger arm.",
    "Lever, pankreas och njurar utan anmärkning förutom cystisk förändring i vänster njure.",
    "Mor hade lunginflammation.",
    "Son hade lunginflammation.",
    "Mamma fick lungemboli.",
    "Ärftlighet av hjärtfel.",
    "Hereditet med hjärtklappning.",
    "Buk: ua.",
    "Lungor u.a.",
    "Lungor utan anmärkning.",
    "Lungor u.a.\nförutom krepitationer basalt höger.",
    "Buk: mjuk, oöm.",
    "Buk: mjuk, oöm. Hjärta u.a. Lungor u.a. Thorax ua. Svullet höger knä.",
    "Ingen smärta i bröstet.",
    "Ingen ömhet i buken.",
    "Ingen fraktur.",
    "Ingen smärta i höger höft\nutom vid ansträngning.",
  ])("leaves about out of every annotation of: %s", (text) => {
    const { annotations } = annotateText(text);

    expect(annotations.filter((annotation) => Object.hasOwn(annotation, "about"))).toEqual([]);
  });

  // A sentence with no place in it stays lit for the wrong reason, so each of
  // the design's examples has to name its place as well.
  it.each([
    ["Oöm knöl i vänster bröst.", ["chest"]],
    ["Ingen puls i höger fot.", ["leg-right"]],
    ["Kan inte lyfta vänster arm.", ["arm-left"]],
    ["Det går inte att utesluta fraktur i höger handled.", ["arm-right"]],
    ["Smärtan sitter inte i knät utan i höften.", ["leg", "hip"]],
    ["Ingen ömhet utom över L1.", ["spine-lumbar"]],
    ["Går utan stöd och har ont i höften.", ["hip"]],
    ["Hade inte ont i bröstet förrän i dag.", ["chest"]],
    ["Fortsatt smärta i höger knä trots normal röntgen.", ["leg-right"]],
    ["Vänster knä är varmare än normalt.", ["leg-left"]],
    ["Föll hos dottern och slog i höger höft.", ["hip-right"]],
    ["Tryck över bröstet sedan mamma dog.", ["chest"]],
    ["Tidigare sjukdomar: Egen hjärtinfarkt 2019.", ["chest"]],
    ["Hereditet för hjärtinfarkt, nu tryckande smärta i bröstet.", ["chest", "chest"]],
    ["Inga reflexer i benet.", ["leg"]],
    ["Ingen känsel i vänster fot.", ["leg-left"]],
    ["Ingen rörlighet i höger arm.", ["arm-right"]],
    ["Lever, pankreas och njurar utan anmärkning förutom cystisk förändring i vänster njure.", ["abdomen", "abdomen"]],
  ])("lights the place of: %s", (text, regions) => {
    const { annotations } = annotateText(text);

    expect(values(annotations, "region")).toEqual(regions);
    expect(annotations.filter((annotation) => Object.hasOwn(annotation, "about"))).toEqual([]);
  });

  it("judges each sentence of a note pasted as one long line on its own", () => {
    const { annotations } = annotateText("Far fick hjärtinfarkt. Lungor u.a. Mormor dog av lungcancer. Svullet höger knä.");

    expect(ofKind(annotations, "region").map(({ text, about }) => [text, about])).toEqual([
      ["hjärtinfarkt", "relative"],
      ["Lungor", undefined],
      ["lungcancer", undefined],
      ["knä", undefined],
    ]);
  });

  it("reads Windows line breaks as line ends", () => {
    const { annotations } = annotateText("Far fick hjärtinfarkt.\r\nBuk: mjuk, oöm.\r\nMormor dog av lungcancer\r\nSvullet höger knä.\r\n");

    expect(ofKind(annotations, "region").map(({ text, about }) => [text, about])).toEqual([
      ["hjärtinfarkt", "relative"],
      ["Buk", undefined],
      ["lungcancer", "relative"],
      ["knä", undefined],
    ]);
  });

  describe("a relative on a hard-wrapped line", () => {
    const aboutOfInfarct = (text: string): (string | undefined)[] =>
      ofKind(annotateText(text).annotations, "region")
        .filter(({ text: word }) => word === "hjärtinfarkt")
        .map(({ about }) => about);

    it.each([
      "Patienten och hennes\nfar fick hjärtinfarkt.",
      "Patienten och hennes\r\nfar fick hjärtinfarkt.",
      "Hereditet för hjärtinfarkt\nsom patienten själv haft 2019.",
      "Hereditet för hjärtinfarkt\r\nsom patienten själv haft 2019.",
      "Hereditet för hjärtinfarkt\n, men även hon själv.",
      "Hereditet för hjärtinfarkt\n-kärlsjukdom hos far.",
    ])("keeps the light: %j", (text) => {
      expect(aboutOfInfarct(text)).toEqual([undefined]);
    });

    it.each([
      "Far fick hjärtinfarkt.",
      "Far fick hjärtinfarkt.\nStatus: Buk ua.",
      "Buk ua.\nFar fick hjärtinfarkt.",
      "Buk ua.\nFar fick hjärtinfarkt.\nLungor ua.",
      "Buk ua.\r\nFar fick hjärtinfarkt.\r\nLungor ua.",
      "Anamnes:\nFar fick hjärtinfarkt.\nStatus:",
    ])("dims: %j", (text) => {
      expect(aboutOfInfarct(text)).toEqual(["relative"]);
    });

    it("dims the first line of the wrapped example in the spec", () => {
      expect(aboutOfInfarct("Hereditet för hjärtinfarkt (far, 61 år).\nStatus: Buk ua.")).toEqual(["relative"]);
    });

    it("keeps the light of a note that has no text to read from", () => {
      const sentences = splitSentences(makeDoc("Far fick hjärtinfarkt."));
      expect(ofKind(annotate(sentences, [healthSv]), "region").map(({ about }) => about)).toEqual([undefined]);
    });
  });

  it("takes the place words from every pack it is given", () => {
    const places = { ...healthSv, id: "places", terms: [], lexicon: [{ kind: "region" as const, pattern: "hals\\p{L}*", value: "head" }] };
    const sentences = splitSentences(makeDoc("Remiss till halsmottagning och lungmottagning."));

    const regions = ofKind(annotate(sentences, [healthSv, places]), "region");
    expect(regions.map(({ text, about }) => [text, about])).toEqual([["halsmottagning", "care-unit"], ["lungmottagning", "care-unit"]]);
  });

  it("knows no care unit when the packs have no place", () => {
    const termsOnly = { ...healthSv, lexicon: [], terms: healthSv.terms.map((term) => ({ ...term, aliases: ["avdelning"] })) };
    const annotations = annotate(splitSentences(makeDoc("Inläggs på avdelning.")), [termsOnly]);

    expect(texts(annotations, "term")).toEqual(["avdelning"]);
    expect(annotations.filter((annotation) => Object.hasOwn(annotation, "about"))).toEqual([]);
  });

  // Spaces at the end are trimmed away, so they stand in the middle.
  it("reads a sentence once, however many places it names", () => {
    const sentences = splitSentences(makeDoc(`${"knä och lungor ".repeat(1_500)}${" ".repeat(20_000)}u.a.`));
    // The best of three, so that a busy machine does not fail the test.
    const times = [1, 2, 3].map(() => {
      const started = performance.now();
      annotate(sentences, [healthSv]);
      return performance.now() - started;
    });

    expect(ofKind(annotate(sentences, [healthSv]), "region")).toHaveLength(3_000);
    expect(Math.min(...times)).toBeLessThan(200);
  });

  // Each word gives exactly one place: two entries that both match would mark
  // the same letters twice.
  describe("the places of the body", () => {
    const regionsOf = (text: string): [string, string | null, string | undefined][] =>
      ofKind(annotateText(text).annotations, "region").map(({ text: word, value, about }) => [word, value, about]);

    it.each([
      ["hals", "neck"],
      ["halsen", "neck"],
      ["halsens", "neck"],
      ["halsont", "neck"],
      ["nacke", "neck"],
      ["nacken", "neck"],
      ["nackstelhet", "neck"],
      ["sköldkörtel", "neck"],
      ["sköldkörteln", "neck"],
      ["sköldkörtelfunktionen", "neck"],
      ["tyreoidea", "neck"],
      ["thyreoidea", "neck"],
      ["thyroidea", "neck"],
      ["underliv", "pelvis"],
      ["underlivet", "pelvis"],
      ["livmoder", "pelvis"],
      ["livmodern", "pelvis"],
      ["livmoderhalsen", "pelvis"],
      ["uterus", "pelvis"],
      ["äggstock", "pelvis"],
      ["äggstockar", "pelvis"],
      ["äggstockarna", "pelvis"],
      ["adnexa", "pelvis"],
      ["urinblåsa", "pelvis"],
      ["urinblåsan", "pelvis"],
      ["prostata", "pelvis"],
      ["prostatan", "pelvis"],
      ["prostatacancer", "pelvis"],
      ["bäcken", "pelvis"],
      ["bäckenet", "pelvis"],
      ["bäckenbotten", "pelvis"],
      ["bröst", "chest"],
      ["bröstet", "chest"],
      ["brösten", "chest"],
      ["bröstsmärta", "chest"],
      ["bröstsmärtan", "chest"],
      ["bröstsmärtor", "chest"],
      ["bröstbesvär", "chest"],
      ["bröstvårta", "chest"],
      ["bröstcancer", "chest"],
      ["bröstkorg", "chest"],
      ["bröstkorgen", "chest"],
      ["bröstkorgskant", "chest"],
      ["njure", "abdomen"],
      ["njuren", "abdomen"],
      ["njurar", "abdomen"],
      ["njurarna", "abdomen"],
      ["njurcysta", "abdomen"],
      ["njurbäckenet", "abdomen"],
      ["öga", "head"],
      ["ögat", "head"],
      ["ögon", "head"],
      ["ögonen", "head"],
      ["ögonbotten", "head"],
      ["öra", "head"],
      ["örat", "head"],
      ["öron", "head"],
      ["öronen", "head"],
      ["öroninflammation", "head"],
      ["benet", "leg"],
      ["benen", "leg"],
      ["knät", "leg"],
      ["bröstrygg", "spine-thoracic"],
      ["bröstryggen", "spine-thoracic"],
      ["bröstkota", "spine-thoracic"],
      ["hjärnan", "head"],
      ["skallen", "head"],
      ["skallbasen", "head"],
      ["huvudvärk", "head"],
    ])("reads %s as %s", (word, region) => {
      for (const spelled of [word, word.toUpperCase()]) expect(regionsOf(`Kontroll av ${spelled} i dag.`)).toEqual([[spelled, region, undefined]]);
    });

    // Two words that share an ending: the first one is a spine here, and a chest
    // when the shared ending is another.
    it.each([
      ["Rtg bröst- och ländrygg.", ["spine-thoracic", "spine-lumbar"]],
      ["Rtg bröst-/ländrygg.", ["spine-thoracic", "spine-lumbar"]],
      ["Bröst- och buksmärta.", ["chest", "abdomen"]],
    ])("reads the shared ending in: %s", (text, regions) => {
      expect(regionsOf(text).map(([, region]) => region)).toEqual(regions);
    });

    it.each([
      ["Smärta i vänster arm.", "arm", "arm-left"],
      ["Smärta i höger arm.", "arm", "arm-right"],
      ["Vä arm svullen.", "arm", "arm-left"],
      ["HÖ ARM SVULLEN.", "ARM", "arm-right"],
      ["Smärta i hennes vänstra arm.", "arm", "arm-left"],
      ["Smärta i vänster\u00a0arm.", "arm", "arm-left"],
      ["Svullet vänster ben.", "ben", "leg-left"],
      ["Svullet hö ben.", "ben", "leg-right"],
      ["Svullnad i högra benet.", "benet", "leg-right"],
      ["Svullnad i båda benen.", "benen", "leg"],
      ["Hö axel öm.", "axel", "arm-right"],
      ["Vä knä svullet.", "knä", "leg-left"],
      ["Smärta i höger och vänster arm.", "arm", "arm"],
    ])("reads the side in: %s", (text, word, region) => {
      expect(regionsOf(text)).toEqual([[word, region, undefined]]);
    });

    // The second limb shares the side word in print. It is a place, and has no
    // side of its own.
    it.each([
      ["Vänster arm och ben svullna.", ["arm", "arm-left"], ["ben", "leg"]],
      ["Svaghet i höger ben och arm.", ["ben", "leg-right"], ["arm", "arm"]],
      ["Svaghet i vänstra\u00a0arm\u00a0samt\u00a0ben.", ["arm", "arm-left"], ["ben", "leg"]],
      ["Hö arm resp ben svaga.", ["arm", "arm-right"], ["ben", "leg"]],
    ])("reads both limbs in: %s", (text, first, second) => {
      expect(regionsOf(text)).toEqual([[...first, undefined], [...second, undefined]]);
    });

    it.each([
      "Halsbränna efter maten.",
      "I första hand fysioterapi.",
      "Frågor om hälsa.",
      "Inga nackdelar.",
      "Remiss till Nacka sjukhus.",
      "Ett ögonblick senare.",
      "Öronmärkt tid.",
      "Får bröstmjölk.",
      "Remiss till öron-näsa-hals.",
      "Remiss till öron-näs-hals.",
      "Remiss till öron-näsa-halskliniken.",
      "Arm på resurser.",
      "Armlängds avstånd till höger.",
      "Sin arm och sitt ben.",
      "Ben och brosk.",
      "Arm och ben.",
      "Vänster sida, ben och brosk.",
      "Vänster benskada.",
      "Vänster armé.",
      "Svansbenet, revbenen och nyckelbenet.",
      "Benägen att falla.",
      "Det är sagt.",
      "Blåsljud och blåsor.",
      "Binjurar på tarmen.",
    ])("finds no place in: %s", (text) => {
      expect(regionsOf(text)).toEqual([]);
    });

    it.each([
      ["bröstmottagningen", "chest"],
      ["njurmottagning", "abdomen"],
      ["ögonklinik", "head"],
      ["öronkliniken", "head"],
    ])("dims the unit %s", (word, region) => {
      expect(regionsOf(`Remiss till ${word} för kontroll.`)).toEqual([[word, region, "care-unit"]]);
    });

    it("keeps a unit and a relative apart from the finding beside them", () => {
      expect(regionsOf("Bröstsmärta, inläggs på hjärtavdelning.")).toEqual([
        ["Bröstsmärta", "chest", undefined],
        ["hjärtavdelning", "chest", "care-unit"],
      ]);
      expect(regionsOf("Hereditet för hjärtinfarkt (far, 61 år).")).toEqual([["hjärtinfarkt", "chest", "relative"]]);
      expect(regionsOf("Hereditet för bröstcancer (farmor).")).toEqual([["bröstcancer", "chest", "relative"]]);
      expect(regionsOf("Hereditet för bröstcancer upptäckt knöl i vänster bröst.")).toEqual([
        ["bröstcancer", "chest", undefined],
        ["bröst", "chest", undefined],
      ]);
    });
  });

  it("does not read idioms or adjectives as body parts", () => {
    expect(values(annotateText("I första hand fysioterapi.").annotations, "region")).toEqual([]);
    expect(values(annotateText("Arm på resurser.").annotations, "region")).toEqual([]);
    expect(values(annotateText("Svullnad i vänster hand ses ej, men handen är öm.").annotations, "region")).toEqual(["arm"]);
  });
});

describe("a pack's case", () => {
  const packOf = (caseSensitive?: boolean): Pack => ({
    id: "test-pack",
    domain: "health",
    language: "sv",
    version: "0.0.0",
    licence: "CC BY-SA 4.0",
    ...(caseSensitive === undefined ? {} : { caseSensitive }),
    terms: [{ term: "ANA", aliases: ["Ua"], explain: "Ett prov.", status: "ai_draft", sources: [], checkedBy: null }],
    lexicon: [],
  });

  const termsIn = (text: string, pack: Pack): string[] => {
    const doc = makeDoc(text);
    return ofKind(annotate(splitSentences(doc), [pack], [doc]), "term").map(({ text: word }) => word);
  };

  it("matches a case-sensitive pack's phrases only as they are written", () => {
    const pack = packOf(true);
    expect(() => PackSchema.parse(pack)).not.toThrow();
    expect(termsIn("ANA positiv. Ua.", pack)).toEqual(["ANA", "Ua"]);
    expect(termsIn("Kunde inte ana det. ua.", pack)).toEqual([]);
  });

  it("ignores case in a pack that does not say otherwise", () => {
    expect(termsIn("Kunde inte ana det. UA.", packOf())).toEqual(["ana", "UA"]);
    expect(termsIn("Kunde inte ana det.", packOf(false))).toEqual(["ana"]);
  });
});
