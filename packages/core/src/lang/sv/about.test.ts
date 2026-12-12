import { describe, expect, it } from "vitest";
import type { About } from "../../model";
import { healthSv } from "../../packs/health-sv";
import { aboutReader } from "./about";

// Three place patterns. The words the pack has today; those plus the ones the
// next places bring; and "every word is a place", which no lexicon can widen
// further. A sentence that must stay lit has to survive all three, or it only
// passes because the pack happens to lack the word.
const TODAY = healthSv.lexicon.map(({ pattern }) => pattern).join("|");
const LATER = `${TODAY}|bröst(?:et)?|njur\\p{L}*|lever(?:n)?|pankreas|arm|ben(?:et)?|knät|hals(?:en)?|rygg(?:en)?`;
const EVERY_WORD = "\\p{L}+";

const PATTERNS: [name: string, pattern: string][] = [
  ["today's places", TODAY],
  ["the next places", LATER],
  ["every word a place", EVERY_WORD],
];

// The sentence stands alone in its note.
const ALONE = { before: "", after: "" };

const spansOf = (sentence: string): { start: number; end: number; text: string }[] =>
  [...sentence.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    text: match[0],
  }));

const dimmedWords = (sentence: string, pattern: string): string[] => {
  const aboutOf = aboutReader(pattern)(sentence, ALONE);
  return spansOf(sentence)
    .filter(({ start, end }) => aboutOf(start, end) !== null)
    .map(({ text }) => text);
};

const aboutOfWord = (sentence: string, word: string, pattern = LATER): About | null => {
  const start = sentence.indexOf(word);
  if (start === -1) throw new Error(`"${word}" is not in "${sentence}"`);
  return aboutReader(pattern)(sentence, ALONE)(start, start + word.length);
};

const staysLit = (sentences: readonly string[]): void => {
  const cases = sentences.flatMap((sentence) =>
    PATTERNS.map(([name, pattern]): [string, string, string] => [sentence, name, pattern]),
  );
  it.each(cases)("%s (%s)", (sentence, _name, pattern) => {
    expect(dimmedWords(sentence, pattern)).toEqual([]);
  });
};

const EXCEPTIONS = ["utom", "förutom", "bortsett", "undantag"];
const CONTRASTS = ["men", "dock", "trots", "fortsatt", "fortfarande", "nu", "egen", "eget", "själv", "patienten", "pat"];

describe("the sentences the design says must stay lit", () => {
  staysLit([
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
    "Tumören i höger lunga oförändrad trots behandling.",
    "Ingen ömhet i buken, knöl i vänster bröst.",
    "Lungor u.a.\nförutom krepitationer basalt höger.",
  ]);
});

describe("a relative's disease", () => {
  it.each([
    ["Hereditet för hjärtinfarkt (far, 61 år).", "hjärtinfarkt"],
    ["Hereditet för hjärtinfarkt (far, 61 år)", "hjärtinfarkt"],
    ["Hereditet för hjärtinfarkt.", "hjärtinfarkt"],
    ["hereditet för hjärtinfarkt", "hjärtinfarkt"],
    ["Hereditet avseende lungcancer hos far.", "lungcancer"],
    ["Hereditet avseende lungcancer hos far (farfar).", "lungcancer"],
    ["Ärftlighet för hjärtsvikt (far och farfar).", "hjärtsvikt"],
    ["Ärftlighet för hjärtsvikt (morfar, syster).", "hjärtsvikt"],
    ["Släktanamnes med hjärtfel (far vid 61 års ålder).", "hjärtfel"],
    ["Hereditet för hjärt-kärlsjukdom.", "hjärt"],
    ["Far fick hjärtinfarkt.", "hjärtinfarkt"],
    ["FAR FICK HJÄRTINFARKT.", "HJÄRTINFARKT"],
    ["Far hade lunginflammation.", "lunginflammation"],
    ["Farfar har haft lungemboli.", "lungemboli"],
    ["Mormor dog av lungcancer.", "lungcancer"],
    ["Pappa opererad ljumskbråck.", "ljumskbråck"],
    ["Syskon opererade ljumskbråck.", "ljumskbråck"],
    ["Bror hade coxartros.", "coxartros"],
    ["Far fick hjärtinfarkt, bror hade hjärtsvikt.", "hjärtsvikt"],
    ["Hereditet för hjärtfel (far), bror hade hjärtsvikt.", "hjärtsvikt"],
    ["Far fick hjärtinfarkt; hereditet för lungcancer (farmor).", "lungcancer"],
    ["Far fick hjärtinfarkt. bror hade hjärtsvikt.", "hjärtsvikt"],
  ])("dims %s", (sentence, word) => {
    expect(aboutOfWord(sentence, word, TODAY)).toBe("relative");
  });

  it.each(["far", "pappa", "bror", "syster", "farfar", "farmor", "morfar", "mormor", "syskon"])("knows %s", (kin) => {
    expect(aboutOfWord(`${kin} hade hjärtinfarkt.`, "hjärtinfarkt")).toBe("relative");
    expect(aboutOfWord(`Hereditet för hjärtinfarkt (${kin}).`, "hjärtinfarkt")).toBe("relative");
  });

  it.each(["infarkt", "svikt", "fel", "sjukdom", "cancer", "tumör", "inflammation", "emboli", "bråck", "artros"])(
    "knows a disease that ends in %s",
    (ending) => {
      expect(aboutOfWord(`Far hade lung${ending}.`, `lung${ending}`)).toBe("relative");
    },
  );

  it("dims every word of the clause, so a term in it is dimmed as well", () => {
    expect(dimmedWords("Far fick hjärtinfarkt.", TODAY)).toEqual(["Far", "fick", "hjärtinfarkt"]);
  });

  // In a maternity note the mother is the patient, and in a child's the child.
  describe("is never the mother's or the child's", () => {
    staysLit([
      "Mor hade lunginflammation.",
      "Son hade lunginflammation.",
      "Dotter hade lunginflammation.",
      "Mamma fick lungemboli.",
      "Mor hade hjärtsvikt.",
      "Mor hade bukvärk.",
      "Mor fick bröstsmärtor.",
      "Mor hade blödning.",
      "Modern hade hjärtsvikt.",
      "Hereditet för hjärtfel (mor).",
      "Hereditet för hjärtfel hos mor.",
      "Hereditet för hjärtsvikt (far, mor).",
      "Hereditet för hjärtsvikt (mor, syster).",
      "Hereditet avseende lungcancer hos mamma.",
      "Hereditet för lungcancer (son, 61 år).",
      "Hereditet för lungcancer (dotter).",
    ]);
  });

  describe("is one disease and nothing more", () => {
    staysLit([
      // The kin word is who saw it, and the place is the patient's.
      "Mamma hade sett svullnad i höger knä.",
      "Mamma hade noterat utslag på buken.",
      "Dotter hade märkt att höger fot var blå.",
      "Son fick hjälpa till eftersom höften gjorde ont.",
      "Far hade kontaktat vården om knöl i bröstet.",
      "Dotter fick bära henne, smärta i höften.",
      "Pappa hade sett svullnad i höger knä.",
      "Syster hade noterat utslag på buken.",
      "Bror hade märkt att höger fot var blå.",
      "Far fick hjälpa till eftersom höften gjorde ont.",
      "Syskon fick bära henne, smärta i höften.",
      // The patient's own finding after the relative's.
      "Far fick hjärtinfarkt och har tryck över bröstet.",
      "Far fick hjärtinfarkt och lungemboli.",
      "Hereditet för hjärtinfarkt och tryck över bröstet.",
      "Hereditet för hjärtinfarkt och bröstsmärta.",
      "Hereditet för hjärtinfarkt samt hjärtklappning sedan i går.",
      "Hereditet för bröstcancer upptäckt knöl i vänster bröst.",
      "Hereditet för hjärtinfarkt hos far och tryck över bröstet.",
      "Hereditet för diabetes, hjärtinfarkt 2019.",
      "Hereditet för hjärtinfarkt, hjärtinfarkt 2019.",
      "Hereditet för hjärtinfarkt - tryck över bröstet.",
      "Hereditet för hjärtinfarkt: tryck över bröstet.",
      // What stands in the parenthesis is only a relative and an age.
      "Hereditet för hjärtinfarkt (tryck över bröstet i dag).",
      "Hereditet för hjärtinfarkt (egen 2019).",
      "Hereditet för hjärtinfarkt (far, egen 2019).",
      "Hereditet för hjärtinfarkt (far och patienten).",
      "Hereditet för hjärtinfarkt (far, 61 år) och tryck över bröstet.",
      "Hereditet för hjärtinfarkt (far, 61 år",
      // A word is letters, and there is one of it.
      "Hereditet för diabetes/hjärtinfarkt.",
      "Hereditet för diabetes/hjärt- och kärlsjukdom.",
      "Hereditet för hjärt- och kärlsjukdom (mormor).",
      "Hereditet för hjärtinfarkt+bröstsmärta.",
      "Hereditet för ischemisk hjärtsjukdom.",
      // A symptom, a body part and an examination are not diseases.
      "Hereditet med bröstsmärta.",
      "Hereditet med hjärtklappning.",
      "Hereditet med bukobehag.",
      "Hereditet med huvudvärk.",
      "Släktanamnes med lungröntgen.",
      "Far hade bukvärk.",
      "Syster fick bröstsmärtor.",
      "Syster hade blödning.",
      "Syster fick knäet.",
      "Bror opererad höft.",
      "Far fick hjärtinfarkten.",
      // No heredity is not a listed form, and neither is an unknown.
      "Ingen hereditet för hjärtinfarkt.",
      "Okänd hereditet för hjärtinfarkt.",
      "Hereditet för hjärtinfarkt?",
      "Hereditet för hjärtinfarkt!",
      "Hereditet för hjärtinfarkt...",
      "Far fick hjärtinfarkt?",
      "Far fick hjärtinfarkt..",
      // Ways of saying it that are not on the list.
      "Ärftlighet av hjärtfel.",
      "Ärftlighet av hjärtsvikt (morfar, syster).",
      "Hereditet hjärtinfarkt.",
      "Far fick hjärtinfarkt vid 61 års ålder.",
      "Far fick hjärtinfarkt (61 år).",
      "Far har hjärtsvikt.",
      "Far fått hjärtinfarkt.",
      "Pappa opererad för ljumskbråck.",
      "Far, hade hjärtinfarkt.",
      "Hennes far hade hjärtinfarkt.",
      "Patienten och hennes far hade hjärtinfarkt.",
      "Far hade inte hjärtinfarkt.",
      "Fadern fick hjärtinfarkt.",
      "Farbror fick hjärtinfarkt.",
      "Far fick hjärtinfarkt,",
      ", far fick hjärtinfarkt",
    ]);
  });
});

// Neither a denied symptom nor a place said to be normal dims anything. The
// word lists those forms need are the ones that hid findings.
describe("a line under a heredity heading", () => {
  it.each([
    ["Hereditet: mor bröstcancer vid 48 års ålder, far hjärtinfarkt.", "bröstcancer"],
    ["Hereditet: mor bröstcancer vid 48 års ålder, far hjärtinfarkt.", "hjärtinfarkt"],
    ["Ärftlighet: mamma diabetes, morfar stroke i hjärnan.", "hjärnan"],
    ["Släktanamnes:mor bröstcancer.", "bröstcancer"],
    ["Hereditet: far hjärtinfarkt.", "hjärtinfarkt"],
  ])("is about relatives: %s (%s)", (sentence, word) => {
    expect(aboutOfWord(sentence, word)).toBe("relative");
  });

  staysLit([
    "Hereditet: mor bröstcancer, patienten själv opererad i bröstet.",
    "Hereditet: far hjärtinfarkt men egen bröstsmärta.",
    // From the blind review of 2026-12-06.
    "Släktanamnes: far lungcancer, patient hostar blod och har smärta i högra lungan.",
    "Mor har bröstcancer.",
    "Ont i bröstet. Hereditet: mor bröstcancer.",
  ]);
});

describe("a symptom the sentence denies", () => {
  staysLit([
    "Ingen ömhet i buken.",
    "Ingen ömhet i buken",
    "ingen ömhet i buken",
    "Ingen smärta i bröstet.",
    "Inget utslag på armen.",
    "Inga utslag på handen.",
    "Inga besvär från magen.",
    "Ingen svullnad vid handleden.",
    "Ingen ömhet över L1.",
    "Inga tecken på fraktur i höger handled.",
    "Ingen rodnad över vänstra knäet.",
    "Ingen svullnad i hö fot.",
    "Ingen fraktur.",
    "Ingen ömhet i buken, ingen feber.",
    "Ingen ömhet i buken; ingen feber.",
    "Ingen ömhet i buken. ingen feber.",
    "Ingen ömhet i buken och knöl i vänster bröst.",
    "Ingen smärta i bröstet i vila.",
    "Ingen smärta i bröstet längre.",
    "Ingen smärta i bröstet förrän i dag.",
    "Ingen smärta i bröstet eller buken.",
    "Ingen säker fraktur i höger handled.",
    "Nästan ingen smärta i bröstet.",
    "Om ingen smärta i bröstet ring inte.",
    "Ingen smärta i bröstet?",
    "Ingen smärta i bröstet!",
    "Ingen smärta i bröstet...",
    "Höger knä: ingen svullnad.",
    "DT buk: ingen fraktur i höften.",
    "Inte ingen smärta i bröstet.",
    "\"Ingen smärta i bröstet\"",
    "- Ingen smärta i bröstet",
    "Ingen smärta i bröstet (bara tryck).",
    "Ingen smärta i bröstet / tryck.",
    "Ingen smärta i bröstet – tryck.",
    "Ingen smärta i bröstet: tryck.",
    "Ingen feber vid lunginflammation.",
    "Ingen andnöd vid hjärtsvikt.",
    "Ingen smärta från höftfraktur.",
    "Ingen blödning från buktumör.",
    "Ingen smärta från coxartros.",
    "Inga besvär från coxartros.",
    "Ingen svullnad i höger tumör.",
  ]);

  it.each(["inte", "ej", "utan"])("%s alone is no trigger", (word) => {
    expect(dimmedWords(`Smärta i buken ${word} feber.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`${word} smärta i buken.`, EVERY_WORD)).toEqual([]);
  });

  it.each(["puls", "känsel", "reflex", "reflexer", "rörlighet", "andningsljud", "kraft", "cirkulation", "smärtor", "ömheter", "smärta", "ömhet", "svullnad", "rodnad", "värk", "besvär", "klåda", "utslag", "blödning", "fraktur", "luxation", "andnöd", "hosta", "feber"])(
    "does not know %s",
    (word) => {
      expect(dimmedWords(`Ingen ${word} i höger fot.`, EVERY_WORD)).toEqual([]);
      expect(dimmedWords(`Inga ${word} i höger fot.`, EVERY_WORD)).toEqual([]);
    },
  );
});

describe("a place the sentence calls normal", () => {
  staysLit([
    "Lungor utan anmärkning.",
    "Lungor utan anmärkning",
    "Buk: ua.",
    "Buk ua",
    "Buk:ua.",
    "Lungor u.a.",
    "Lungor u.a",
    "Hjärta: normalt.",
    "Buken normal.",
    "Lungor normala.",
    "Abdomen ua.",
    "Thorax utan anmärkning.",
    "Hjärta och lungor utan anmärkning.",
    "Vänster knä normalt.",
    "Båda knäna ua.",
    "Hjärta u.a., lungor u.a.",
    "Hjärta u.a. Lungor u.a.",
    "Hjärta: u.a. Lungor: u.a. Buk: mjuk, oöm.",
    "Buk: mjuk, oöm.",
    "Buk: mjuk, oöm",
    "Buk mjuk och oöm.",
    "Buken: mjuk och oöm.",
    "Hjärta u.a. Buk: mjuk, oöm.",
    "Hjärta u.a. buk: mjuk, oöm.",
    "Hjärta p.g.a. Buk: mjuk, oöm.",
    "Lungor ua. Buk: mjuk, oöm.",
    "Ingen ömhet i magen, hjärta u.a. Buk: mjuk, oöm.",
    "Lungor inte utan anmärkning.",
    "Hjärta ej normalt.",
    "Knä normalt ömt.",
    "Lungor utan anmärkning tidigare.",
    "Buk: mjuk, öm.",
    "Buk: mjuk, oöm, knöl i vänster bröst.",
    "Buk: mjuk, oöm. knöl i vänster bröst.",
    "Buk mjuk och öm i höger fossa.",
    "Knöl i buk: mjuk och oöm.",
    "Knöl i bröst utan anmärkning.",
    "Svullen fot och knä normalt.",
    "Knä normalt och fot svullen.",
    "Rtg lungor: ua?",
    "Lungor utan anmärkning,",
    "Lungor:",
    "Vänster knä: 2 cm varmare än normalt.",
    "Lunginflammation utan anmärkning.",
    "Hjärtsvikt: ua.",
    "Lungor och lungtumör utan anmärkning.",
    "Coxartros utan anmärkning.",
    "Huvudvärk normal.",
    "Vänster pupill normal.",
  ]);
});

describe("a clause that shares its sentence", () => {
  // The neighbour may speak of the same place without naming it, so one clause
  // outside the closed forms keeps the whole sentence lit.
  staysLit([
    "Ingen smärta i bröstet, bara tryck.",
    "Ingen smärta i bröstet, bara tryck som strålar mot armen.",
    "Ingen svullnad i höger knä, kraftig rodnad.",
    "Ingen fraktur i höger handled, distorsion.",
    "Ingen luxation i axeln; kan ej lyfta.",
    "Rodnad och värme, ingen svullnad i höger knä.",
    "Lungor utan anmärkning, liten pleuravätska basalt.",
    "Hjärtat normalt, måttligt förstorat sedan 2019.",
    "Far fick hjärtinfarkt, likaså hon 2019.",
    "Far fick hjärtinfarkt, tryck över bröstet.",
    "Far fick hjärtinfarkt; tryck över bröstet.",
    "Far fick hjärtinfarkt. tryck över bröstet.",
    "Tryck över bröstet, far fick hjärtinfarkt.",
    "Far fick hjärtinfarkt, ingen smärta i bröstet.",
    "Far fick hjärtinfarkt, lungor u.a.",
    "Far fick hjärtinfarkt, mor hade hjärtsvikt.",
    "Far fick hjärtinfarkt, bror hade hjärtsvikt, tryck över bröstet.",
    "Hereditet för hjärtinfarkt (far, 61 år), tryck över bröstet.",
    "Hereditet för hjärtinfarkt (far, tryck över bröstet).",
    "Ev. lungor normala.",
    "Ingen smärta i bröstet. bara tryck",
    "Buk: u.a. Öm i höger fossa.",
    "Buk: u.a. Fortsatt öm i höger fossa.",
    "Lungor u.a. Dock rassel basalt.",
    "Lungor u.a. Svullet höger knä.",
    "Lungor u.a. svullet höger knä.",
    "Lungor u.a. Utom höger lunga.",
    "Öm i höger fossa enl. tidigare. Buk: mjuk, oöm.",
    "Rassel basalt. Lungor u.a.",
    "Buk: mjuk, oöm, u.a. Öm i höger fossa.",
    "Hjärta u.a. Buk: mjuk, oöm, knöl i vänster bröst.",
    "Öm i höger fossa u.a. Buk: mjuk, oöm.",
    "Misstänker ev. Lungor normala.",
    "Smärta p.g.a. Lungor normala.",
  ]);
});

describe("the cancelling words", () => {
  staysLit([
    "Ingen ömhet i buken utom över naveln.",
    "Ingen ömhet i buken, utom över naveln.",
    "Lungor utan anmärkning, förutom höger lunga.",
    "Lungor utan anmärkning bortsett från höger lunga.",
    "Lungor utan anmärkning, med undantag för höger lunga.",
    "Ingen smärta i höger knä, men svullet.",
    "Ingen smärta i höger knä men svullet.",
    "Ingen ömhet i buken, dock spänd.",
    "Lungor normala, trots hosta.",
    "Ingen smärta i bröstet, fortsatt tryck.",
    "Ingen smärta i bröstet, fortfarande tryck.",
    "Ingen smärta i bröstet, nu tryck.",
    "Far fick hjärtinfarkt, egen 2019.",
    "Far fick hjärtinfarkt, själv 2019.",
    "Far fick hjärtinfarkt, patienten 2019.",
  ]);

  // Inside a hyphenated disease is the one place in a form where a cancelling
  // word can stand, so nothing else shows that the forms ask for them at all.
  it.each([...EXCEPTIONS, ...CONTRASTS])("%s cancels a form from its own clause and from another", (word) => {
    expect(dimmedWords(`Mor hade ${word}.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`Far hade ${word}.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`Far fick ${word} hjärtinfarkt.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`Far fick ${word}-hjärtinfarkt.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`Far fick ${word.toUpperCase()}-HJÄRTINFARKT.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`Far fick hjärtinfarkt, bror hade ${word}-hjärtinfarkt.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`Ingen ömhet i buken, mor hade ${word}.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords(`Buk u.a. Mor hade ${word}.`, EVERY_WORD)).toEqual([]);
    expect(dimmedWords("Far fick stor-hjärtinfarkt, bror hade hjärtsvikt.", TODAY)).not.toEqual([]);
  });

  it.each(EXCEPTIONS)("%s cancels a care unit from anywhere in the sentence", (word) => {
    expect(aboutOfWord(`Inläggs på hjärtavdelning, mår bra, i dag ${word} i helgen.`, "hjärtavdelning")).toBeNull();
    expect(aboutOfWord(`I dag ${word} i helgen, mår bra, inläggs på hjärtavdelning.`, "hjärtavdelning")).toBeNull();
  });

  it.each([...EXCEPTIONS, ...CONTRASTS])("%s cancels a care unit", (word) => {
    const own = `Ligger ${word} på hjärtavdelning, mår bra.`;
    const opensNext = `Ligger på hjärtavdelning, ${word} bra.`;
    const opensNextAfterMark = `Ligger på hjärtavdelning, (${word} bra).`;
    const opensPrevious = `Mår bra, ${word} i dag, ligger på hjärtavdelning.`;
    const opensSentence = `${word} bra, sover gott, äter, ligger på hjärtavdelning.`;
    for (const sentence of [own, opensNext, opensNextAfterMark, opensPrevious, opensSentence]) {
      expect(aboutOfWord(sentence, "hjärtavdelning"), sentence).toBeNull();
      expect(aboutOfWord(sentence.toUpperCase(), "HJÄRTAVDELNING"), sentence).toBeNull();
    }
  });

  it.each(CONTRASTS)("%s does not cancel a care unit from elsewhere", (word) => {
    const insideNeighbour = `Ligger på hjärtavdelning, mår ${word} bra.`;
    const opensAnother = `Mår bra, ${word} i dag, äter, ligger på hjärtavdelning, sover, ${word} gott.`;
    for (const sentence of [insideNeighbour, opensAnother]) {
      expect(aboutOfWord(sentence, "hjärtavdelning"), sentence).toBe("care-unit");
    }
  });

  it("judges each care unit by its own clause", () => {
    const sentence = "Ligger på hjärtavdelning, mår bra, flyttas nu till lungavdelning.";
    expect(aboutOfWord(sentence, "hjärtavdelning")).toBe("care-unit");
    expect(aboutOfWord(sentence, "lungavdelning")).toBeNull();
  });

  it("reads what stands in brackets as part of the clause", () => {
    expect(aboutOfWord("Ligger på hjärtavdelning (i dag, mår nu bra).", "hjärtavdelning")).toBeNull();
    expect(aboutOfWord(":) Ligger på hjärtavdelning (i dag, mår nu bra).", "hjärtavdelning")).toBeNull();
    expect(aboutOfWord("Mår (nu) bra, ligger på hjärtavdelning.", "hjärtavdelning")).toBe("care-unit");
  });

  it("does not cancel inside a longer word", () => {
    expect(aboutOfWord("Ligger på hjärtavdelning sedan menstruationen.", "hjärtavdelning")).toBe("care-unit");
  });
});

describe("a care unit named after a place", () => {
  it.each([
    "hjärtavdelning",
    "hjärtavdelningen",
    "lungmottagning",
    "lungmottagningens",
    "hjärtkliniken",
    "hjärtkonsult",
    "höftenhet",
    "ryggavdelning",
    "Hjärtavdelningen",
  ])("dims %s", (word) => {
    expect(aboutOfWord(`Inläggs på ${word} för observation.`, word, `${TODAY}|rygg\\p{L}*`)).toBe("care-unit");
  });

  it("dims only the word", () => {
    expect(dimmedWords("Smärta i bröstet, inläggs på hjärtavdelning.", LATER)).toEqual(["hjärtavdelning"]);
  });

  it.each([
    "lunginflammation",
    "hjärtinfarkt",
    // Ends in "enhet" by its spelling only.
    "knäsvullenhet",
    "huvudsvullenhet",
    // The disease the unit is named after is the patient's.
    "hjärtsviktsmottagning",
    "hjärtinfarktklinik",
    "hjärtkonsultation",
    "hjärta",
    "avdelning",
  ])("does not read %s as one", (word) => {
    expect(aboutOfWord(`Inläggs på ${word} för observation.`, word)).toBeNull();
  });

  it("knows none when the pack has no place", () => {
    expect(dimmedWords("Inläggs på hjärtavdelning.", "")).toEqual([]);
    expect(dimmedWords("Inläggs på avdelning.", "")).toEqual([]);
    expect(dimmedWords("Ingen ömhet i buken.", "")).toEqual([]);
    expect(dimmedWords("Buk: ua.", "")).toEqual([]);
    expect(dimmedWords(" ua.", "")).toEqual([]);
  });

  // This one wildcard is taken away so that the unit follows the place at once.
  // Any other would pass through and make "hjärtsviktsmottagning" a unit.
  it("finds no other wildcard in the pack's lexicon", () => {
    for (const { pattern } of healthSv.lexicon) {
      const rest = pattern.replaceAll("\\p{L}*", "");
      expect(rest, pattern).not.toMatch(/\\|\.|\*|\+|\{|\[\^/u);
    }
  });
});

describe("white space", () => {
  it("accepts the spaces a pasted note brings", () => {
    expect(aboutOfWord("Far  fick \thjärtinfarkt.", "hjärtinfarkt")).toBe("relative");
    expect(aboutOfWord("Hereditet för  hjärtinfarkt\t(far,  61 år).", "hjärtinfarkt")).toBe("relative");
  });

  // A lone line break inside a sentence is two lines, not one clause.
  staysLit([
    "Ingen ömhet\ri buken.",
    "Lungor\r\nutan anmärkning.",
    "Ingen ömhet i buken\rknöl i vänster bröst.",
    "Buk: mjuk,\roöm.",
    "Far fick\rhjärtinfarkt.",
    "Far fick\r\nhjärtinfarkt.",
    "Hereditet för hjärtinfarkt\r(far).",
    "Far fick hjärtinfarkt\rtryck över bröstet.",
  ]);
});

describe("the time it takes", () => {
  const SPACES = " ".repeat(20_000);

  // The best of three, so that a busy machine does not fail the test.
  const timeOf = (sentence: string): number => {
    const spans = spansOf(sentence);
    const times = [1, 2, 3].map(() => {
      const started = performance.now();
      const aboutOf = aboutReader(TODAY)(sentence, ALONE);
      for (const { start, end } of spans) aboutOf(start, end);
      return performance.now() - started;
    });
    return Math.min(...times);
  };

  it.each([
    `Buk${SPACES}`,
    `Buk${SPACES}x`,
    `Buk${SPACES}ua.`,
    `Lungor${SPACES}:${SPACES}x`,
    `Far${SPACES}fick${SPACES}hjärtinfarkt${SPACES}x`,
    `Far har${SPACES}haft${SPACES}x`,
    `Hereditet${SPACES}för${SPACES}hjärtinfarkt${SPACES}x`,
    `Hereditet för hjärtinfarkt${SPACES}hos${SPACES}far${SPACES}x`,
    `Hereditet för hjärtinfarkt${SPACES}(far,${SPACES}bror${SPACES}och${SPACES}x`,
    `Hereditet för hjärtinfarkt (far${SPACES}vid${SPACES}61${SPACES}års${SPACES}x`,
    `Hereditet för ${"hjärt-".repeat(4_000)}x`,
    `Hereditet för ${"a".repeat(20_000)}`,
    `Inläggs på hjärtavdelning${SPACES},${SPACES}men`,
  ])("does not grow with the square of the spaces (%#)", (sentence) => {
    expect(timeOf(sentence)).toBeLessThan(200);
  });

  // One mention costs a look at its own word, so the sentence is read only once.
  it.each([
    "hjärtavdelning knä ".repeat(4_000),
    "Far fick hjärtinfarkt, ".repeat(2_000),
    `${"Far fick hjärtinfarkt, ".repeat(2_000)}bror fick hjärtinfarkt`,
  ])("does not grow with the mentions (%#)", (sentence) => {
    expect(timeOf(sentence)).toBeLessThan(200);
  });
});

describe("the lines next to a relative", () => {
  const relativeIn = (sentence: string, before: string, after: string): About | null =>
    aboutReader(LATER)(sentence, { before, after })(sentence.indexOf("hjärtinfarkt"), sentence.indexOf("hjärtinfarkt") + "hjärtinfarkt".length);

  // The splitter ends a sentence at every line, so these are the second and
  // the first line of a hard-wrapped sentence.
  it.each([
    ["far fick hjärtinfarkt.", "Patienten och hennes\n", ""],
    ["far fick hjärtinfarkt.", "Patienten och hennes\r\n", ""],
    ["Hereditet för hjärtinfarkt", "", "\nsom patienten själv haft 2019."],
    ["Hereditet för hjärtinfarkt", "", "\r\nsom patienten själv haft 2019."],
    ["Hereditet för hjärtinfarkt", "", "\n, men även hon själv."],
    ["Hereditet för hjärtinfarkt", "", "\n-kärlsjukdom hos far."],
    ["Hereditet för hjärtinfarkt", "", "\n(far) och hjärtsvikt."],
    ["Far fick hjärtinfarkt.", "Patienten och\n", ""],
    ["Far fick hjärtinfarkt.", "Status\nBuk ua", ""],
    ["Far fick hjärtinfarkt.", "", "\nsom patienten själv haft 2019."],
    ["Far fick hjärtinfarkt.", "", " och patienten själv."],
  ])("keeps %j lit with %j before and %j after", (sentence, before, after) => {
    expect(relativeIn(sentence, before, after)).toBeNull();
  });

  it("keeps the relative lit when the neighbours are not known", () => {
    expect(aboutReader(LATER)("Far fick hjärtinfarkt.", null)(9, 21)).toBeNull();
  });

  it.each([
    ["Hereditet för hjärtinfarkt (far, 61 år).", "", "\nStatus: Buk ua."],
    ["Far fick hjärtinfarkt.", "", ""],
    ["Far fick hjärtinfarkt.", "", "\n"],
    ["Far fick hjärtinfarkt.", "Anamnes:\n", ""],
    ["Far fick hjärtinfarkt.", "Buk ua.\n", "\nLungor ua."],
    ["Far fick hjärtinfarkt.", "Buk ua.\r\n", "\r\nLungor ua."],
    ["Far fick hjärtinfarkt.", "Buk ua!\n", "\n2019 opererad."],
    ["Far fick hjärtinfarkt.", "Frågor?\n", "\n- Buk ua."],
    ["Far fick hjärtinfarkt.", "Familj:\n", "\n* Syster frisk."],
    ["Far fick hjärtinfarkt.", "Buk ua.\n\n", "\n\nbuk ua."],
    ["Far fick hjärtinfarkt.", "Buk ua\n  \n", "\n \t\nbuk ua"],
    ["Far fick hjärtinfarkt.", "Buk ua. ", " Lungor ua."],
    ["Far fick hjärtinfarkt.", "Familjeanamnes: ", ""],
  ])("dims %j with %j before and %j after", (sentence, before, after) => {
    expect(relativeIn(sentence, before, after)).toBe("relative");
  });

  it("does not look at the neighbours of a care unit", () => {
    const sentence = "Inlagd på hjärtavdelning.";
    const start = sentence.indexOf("hjärtavdelning");
    expect(aboutReader(LATER)(sentence, { before: "Patienten och hennes\n", after: "\nsom" })(start, start + 14)).toBe("care-unit");
  });
});
