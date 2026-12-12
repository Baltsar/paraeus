import { describe, expect, it } from "vitest";
import { PackSchema, QuestionSchema } from "./model";
import type { Annotation, Pack, Question, Sentence, SourceDocument } from "./model";
import { splitSentences } from "./lang/sv/sentences";
import { annotate } from "./annotate";
import { healthSv } from "./packs/health-sv";
import { questionsFor } from "./questions";

const makeDoc = (text: string, id = "0123456789abcdef"): SourceDocument => ({
  id,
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

const prepare = (
  text: string,
  id?: string,
): { doc: SourceDocument; sentences: Sentence[]; annotations: Annotation[] } => {
  const doc = makeDoc(text, id);
  const sentences = splitSentences(doc);
  const annotations = annotate(sentences, [healthSv]);
  return { doc, sentences, annotations };
};

describe("questionsFor", () => {
  it("gives each question its ask and its phrase beside the full text", () => {
    const cases: readonly [string, string, string][] = [
      ["Rtg vänster höft: Måttlig coxartros, oförändrad jämfört med föregående undersökning.", "Måttlig coxartros, oförändrad jämfört med föregående undersökning", "Behöver det följas upp igen, och i så fall när?"],
      ["Misstänkt kompressionsfraktur.", "Misstänkt kompressionsfraktur", "Är det bekräftat, uteslutet eller fortfarande osäkert?"],
      ["Röntgen kl 10:30 jämfört med föregående visar progress.", "Röntgen kl 10:30 jämfört med föregående visar progress", "Vad har ändrats sedan förra undersökningen, och vad betyder det?"],
    ];
    for (const [text, phrase, ask] of cases) {
      const { doc, sentences, annotations } = prepare(text);
      const [question] = questionsFor(doc, sentences, annotations);
      expect(question?.ask).toBe(ask);
      expect(question?.phrase).toBe(phrase);
      expect(question?.text).toBe(`Journalen skriver "${phrase}". ${ask}`);
    }
  });

  it("asks a hedge question with the sentence as the phrase", () => {
    const { doc, sentences, annotations } = prepare("Misstänkt kompressionsfraktur.");

    const questions = questionsFor(doc, sentences, annotations);

    expect(questions).toHaveLength(1);
    expect(questions[0]?.text).toBe(
      'Journalen skriver "Misstänkt kompressionsfraktur". Är det bekräftat, uteslutet eller fortfarande osäkert?',
    );
    expect(questions[0]?.template).toBe("hedge");
    expect(questions[0]?.basedOn.kind).toBe("hedge");
    expect(questions[0]?.sentenceId).toBe(sentences[0]?.id);
  });

  it("asks a comparison question for an unchanged finding", () => {
    const text =
      "Rtg vänster höft: Måttlig coxartros, oförändrad jämfört med föregående undersökning.";
    const { doc, sentences, annotations } = prepare(text);

    const questions = questionsFor(doc, sentences, annotations);

    expect(questions).toHaveLength(1);
    expect(questions[0]?.template).toBe("time");
    expect(questions[0]?.text).toBe(
      'Journalen skriver "Måttlig coxartros, oförändrad jämfört med föregående undersökning". Behöver det följas upp igen, och i så fall när?',
    );
    expect(questions[0]?.basedOn.kind).toBe("time");
    expect(questions[0]?.basedOn.text).toBe("oförändrad");
  });

  it("does not treat a new medicine as a comparison", () => {
    const { doc, sentences, annotations } = prepare("Inga nya läkemedel.");

    expect(questionsFor(doc, sentences, annotations)).toEqual([]);
  });

  it("returns nothing when there is no hedge or comparison", () => {
    const { doc, sentences, annotations } = prepare("Ingen feber.");

    expect(questionsFor(doc, sentences, annotations)).toEqual([]);
  });

  it("stops at three questions and keeps sentence order", () => {
    const { doc, sentences, annotations } = prepare(
      "Misstänkt fraktur.\nTroligen artros.\nMöjlig infektion.\nKanske förbättring.",
    );

    const questions = questionsFor(doc, sentences, annotations);

    expect(questions).toHaveLength(3);
    expect(questions.map((question) => question.template)).toEqual(["hedge", "hedge", "hedge"]);
    expect(questions.map((question) => question.sentenceId)).toEqual([
      sentences[0]?.id,
      sentences[1]?.id,
      sentences[2]?.id,
    ]);
  });

  it("prefers the hedge when a sentence also compares", () => {
    const { doc, sentences, annotations } = prepare(
      "Misstänkt coxartros, oförändrad jämfört med föregående.",
    );

    const questions = questionsFor(doc, sentences, annotations);

    expect(questions).toHaveLength(1);
    expect(questions[0]?.template).toBe("hedge");
    expect(questions[0]?.text).toBe(
      'Journalen skriver "Misstänkt coxartros". Är det bekräftat, uteslutet eller fortfarande osäkert?',
    );
  });

  it("quotes only the clause the hedge belongs to", () => {
    const { doc, sentences, annotations } = prepare(
      "DT ländrygg: Lätt sänkt höjd av L1 kotkropp, misstänkt osteoporotisk kompressionsfraktur.",
    );

    expect(questionsFor(doc, sentences, annotations)[0]?.text).toBe(
      'Journalen skriver "misstänkt osteoporotisk kompressionsfraktur". Är det bekräftat, uteslutet eller fortfarande osäkert?',
    );
  });

  it("does not ask about a planning word such as eventuell", () => {
    const { doc, sentences, annotations } = prepare("Planering: Eventuell remiss till fysioterapeut.");

    expect(questionsFor(doc, sentences, annotations)).toEqual([]);
  });

  it("keeps a decimal comma inside the quote", () => {
    const { doc, sentences, annotations } = prepare("Misstänkt feber 38,5 grader sedan igår.");

    expect(questionsFor(doc, sentences, annotations)[0]?.text).toBe(
      'Journalen skriver "Misstänkt feber 38,5 grader sedan igår". Är det bekräftat, uteslutet eller fortfarande osäkert?',
    );
  });

  it("does not cut the clause at a decimal comma before the hedge", () => {
    const { doc, sentences, annotations } = prepare("Hb 13,2 och misstänkt anemi.");

    expect(questionsFor(doc, sentences, annotations)[0]?.text).toBe(
      'Journalen skriver "Hb 13,2 och misstänkt anemi". Är det bekräftat, uteslutet eller fortfarande osäkert?',
    );
  });

  it("keeps a clock time inside the quote", () => {
    const { doc, sentences, annotations } = prepare(
      "Kontroll kl 10:30 visade misstänkt infektion.",
    );

    expect(questionsFor(doc, sentences, annotations)[0]?.text).toBe(
      'Journalen skriver "Kontroll kl 10:30 visade misstänkt infektion". Är det bekräftat, uteslutet eller fortfarande osäkert?',
    );
  });

  it("quotes the finding when the clause is only the hedge", () => {
    const { doc, sentences, annotations } = prepare("Pneumoni, sannolikt.");

    expect(questionsFor(doc, sentences, annotations)[0]?.text).toBe(
      'Journalen skriver "Pneumoni, sannolikt". Är det bekräftat, uteslutet eller fortfarande osäkert?',
    );
  });

  it("keeps a clock time in a comparison sentence", () => {
    const { doc, sentences, annotations } = prepare(
      "Röntgen kl 10:30 jämfört med föregående visar progress.",
    );

    expect(questionsFor(doc, sentences, annotations)[0]?.text).toBe(
      'Journalen skriver "Röntgen kl 10:30 jämfört med föregående visar progress". Vad har ändrats sedan förra undersökningen, och vad betyder det?',
    );
  });

  it.each(["Jämfört med föregående undersökning:", "Jämfört med föregående: ."])(
    "does not quote an empty string when only a heading is left: %s",
    (text) => {
      const { doc, sentences, annotations } = prepare(text);

      for (const question of questionsFor(doc, sentences, annotations)) {
        expect(question.text).not.toContain('""');
      }
    },
  );

  it("asks what changed when a finding has progressed", () => {
    const { doc, sentences, annotations } = prepare("Rtg höger knä: Lätt progress jämfört med föregående.");

    expect(questionsFor(doc, sentences, annotations)[0]?.text).toBe(
      'Journalen skriver "Lätt progress jämfört med föregående". Vad har ändrats sedan förra undersökningen, och vad betyder det?',
    );
  });

  it("ignores annotations that belong to another document", () => {
    const doc = makeDoc("Patienten mår bra.", "1111111111111111");
    const other = prepare("Misstänkt fraktur.", "2222222222222222");
    const sentences = [...splitSentences(doc), ...other.sentences];

    expect(questionsFor(doc, sentences, other.annotations)).toEqual([]);
    expect(questionsFor(doc, splitSentences(doc), other.annotations)).toEqual([]);
  });

  it("returns questions that validate against the schema", () => {
    const { doc, sentences, annotations } = prepare(
      "Misstänkt fraktur.\nMåttlig coxartros, oförändrad jämfört med föregående.",
    );

    const questions = questionsFor(doc, sentences, annotations);

    expect(questions).toHaveLength(2);
    for (const question of questions) {
      expect(() => QuestionSchema.parse(question)).not.toThrow();
    }
  });
});

// The real pack does not have these words yet. The places are the real pack's
// own: without them nothing would say that "handled" is where and not what.
const madeUpPack: Pack = PackSchema.parse({
  id: "made-up-sv",
  domain: "health",
  language: "sv",
  version: "0.0.0",
  licence: "CC0",
  terms: ["appendicit", "cysta", "njurcysta", "fraktur", "handled", "artrit", "lungemboli", "misstänkt", "Bedömning", "vä", "dx", "abdomen"].map(
    (term) => ({ term, aliases: [], explain: "Påhittad.", status: "ai_draft", sources: [], checkedBy: null }),
  ),
  lexicon: [
    { kind: "region", pattern: "handled\\p{L}*", value: "arm" },
    { kind: "region", pattern: "njur\\p{L}*", value: "abdomen" },
    { kind: "region", pattern: "lung\\p{L}*", value: "chest" },
  ],
});

const ask = (text: string): Question[] => {
  const doc = makeDoc(text);
  const sentences = splitSentences(doc);
  return questionsFor(doc, sentences, annotate(sentences, [madeUpPack], [doc]));
};

const HEDGE_ENDING = '". Är det bekräftat, uteslutet eller fortfarande osäkert?';

// The quotes of the questions, in order.
const asked = (text: string): string[] =>
  ask(text).map(({ text: question }) => question.replace(/^Journalen skriver "(.*)"\..*$/su, "$1"));

describe("a finding the same note may have answered", () => {
  it.each([
    ["Misstänkt appendicit.", "Slutsats: Akut appendicit utan perforation."],
    ["Misstänkt appendicit.", "Bedömning: Patienten har en akut appendicit."],
    ["Misstänkt appendicit.", "Diagnos: Appendicit."],
    ["Misstänkt appendicit.", "Sammanfattning: DT visar appendicit."],
    ["Misstänkt appendicit.", "Bedömning\nAkut appendicit"],
    ["Buksmärta, CRP 140, misstänkt appendicit.", "Slutsats: Akut appendicit."],
    // The clause is only the uncertain word, so the whole sentence is the quote.
    ["Fraktur, sannolikt.", "Bedömning: Fraktur."],
    ["Oklart om fraktur.", "Bedömning: Fraktur."],
    // Where it is says nothing about what it is.
    ["Misstänkt fraktur i vänster handled.", "Bedömning: Fraktur."],
    ["Misstänkt fraktur vä handled.", "Bedömning: Fraktur."],
    ["Misstänkt fraktur i vänster handled.", "Bedömning: Fraktur i höger njure."],
    // The last one of the clause.
    ["Misstänkt fraktur vid känd artrit.", "Bedömning: Artrit."],
    ["Misstänkt fraktur, känd artrit.", "Bedömning: Fraktur."],
    // A disease may have a place in its name and is still not a place.
    ["Misstänkt lungemboli.", "Bedömning: Lungemboli."],
    ["Misstänkt njurcysta.", "Bedömning: Njurcysta."],
    // There is no other condition: the reader is shown the sentence and decides.
    ["Misstänkt appendicit.", "Bedömning: Ingen appendicit."],
    ["Misstänkt appendicit.", "Bedömning: Ev. appendicit."],
    ["Misstänkt appendicit.", "Bedömning: DT för att utesluta appendicit."],
    ["Misstänkt appendicit.", "Bedömning: Tidigare appendicit."],
    ["Misstänkt lungemboli.", "Bedömning: Far hade lungemboli."],
    ["Misstänkt appendicit i melanom.", "Bedömning: Appendicit."],
    // A comparison has its finding anywhere in the sentence.
    ["Fraktur oförändrad.", "Bedömning: Fraktur."],
    ["Fraktur, i övrigt oförändrad bild.", "Bedömning: Fraktur."],
    ["Fraktur oförändrad, vä handled.", "Bedömning: Fraktur."],
    ["Artrit och fraktur oförändrade.", "Bedömning: Fraktur."],
    ["Fraktur handled: Oförändrad bild.", "Bedömning: Fraktur."],
  ])("asks and marks: %s, then %s", (first, later) => {
    const [question] = ask(`${first}\n${later}`);

    expect(question?.text).toBe(ask(first)[0]?.text);
    expect(question?.answeredBy).toBe("0123456789abcdef:1");
  });

  it.each([
    // Not under a heading that concludes, or not later.
    ["Misstänkt appendicit.", "Anamnes: Akut appendicit."],
    ["Misstänkt appendicit.", "Planering: Akut appendicit."],
    ["Misstänkt appendicit.", "Akut appendicit."],
    ["Bedömning: Akut appendicit.", "Status: Misstänkt appendicit."],
    ["Feber.", "Bedömning: Misstänkt appendicit."],
    // Another finding.
    ["Misstänkt appendicit.", "Bedömning: Fraktur."],
    ["Misstänkt cysta.", "Bedömning: Njurcysta."],
    ["Misstänkt fraktur vid känd artrit.", "Bedömning: Fraktur."],
    ["Misstänkt fraktur, känd artrit.", "Bedömning: Artrit."],
    ["Artrit och fraktur oförändrade.", "Bedömning: Artrit."],
    // No finding: a place, a side, a heading, the uncertain word itself, or a
    // word the pack does not have.
    ["Misstänkt svullnad i handled.", "Bedömning: Smärta i handled."],
    ["Misstänkt svullnad vä.", "Bedömning: Smärta vä."],
    ["Misstänkt svullnad dx.", "Bedömning: Smärta dx."],
    ["Oklar bedömning.", "Bedömning: Ny bedömning."],
    ["Misstänkt svullnad.", "Bedömning: Ingen misstänkt svullnad."],
    ["Misstänkt luxation.", "Bedömning: Luxation."],
    ["Svullnad oförändrad, vä handled.", "Bedömning: Smärta vä handled."],
    ["Tumören oförändrad.", "Bedömning: Tumören."],
    // The same word as the name of a place on the body.
    ["Misstänkt abdomen.", "Bedömning: Smärta i njure."],
  ])("asks and does not mark: %s, then %s", (first, later) => {
    const [question] = ask(`${first}\n${later}`);

    expect(question?.text).toBe([...ask(first), ...ask(later)][0]?.text);
    expect(question?.answeredBy).toBeNull();
  });

  it("names the first later sentence, whatever order they come in", () => {
    const doc = makeDoc("Misstänkt appendicit.\nBedömning: Feber.\nAkut appendicit.\nSlutsats: Appendicit.");
    const sentences = splitSentences(doc);
    const annotations = annotate(sentences, [madeUpPack], [doc]);

    expect(questionsFor(doc, sentences, annotations)[0]?.answeredBy).toBe(sentences[2]?.id);
    expect(questionsFor(doc, [...sentences].reverse(), annotations)[0]?.answeredBy).toBe(sentences[2]?.id);
  });

  it("does not read the answer in another note", () => {
    const doc = makeDoc("Misstänkt appendicit.", "1111111111111111");
    const other = makeDoc("Feber.\nSlutsats: Akut appendicit.", "2222222222222222");
    const sentences = [...splitSentences(doc), ...splitSentences(other)];
    const annotations = annotate(sentences, [madeUpPack], [doc, other]);

    expect(questionsFor(doc, sentences, annotations).map(({ answeredBy }) => answeredBy)).toEqual([null]);
  });

  // A mark must never cost another question its place, or its own.
  it("keeps the order and the places of the questions", () => {
    const text = "Misstänkt appendicit.\nTroligen artrit.\nMöjlig svullnad.\nKanske fraktur.";
    expect(asked(`${text}\nSlutsats: Akut appendicit.`)).toEqual(asked(text));
    expect(asked("Misstänkt fraktur, möjlig artrit.\nBedömning: Fraktur.")).toEqual(["Misstänkt fraktur"]);
  });

  it("asks about a finding the note says needs no follow-up", () => {
    const text =
      "Fynd: Cystisk förändring, förenlig med enkel cysta Bosniak I.\nSlutsats: Bifynd: Njurcysta, ingen uppföljning behövs.";
    expect(asked(text)).toEqual(["förenlig med enkel cysta Bosniak I"]);
    expect(asked("Förenlig med enkel cysta, ingen uppföljning behövs.")).toEqual(["Förenlig med enkel cysta"]);
  });
});

describe("a comparison about medication", () => {
  it.each(["Tumören är liksom\nmedicinering oförändrad.", "Ordinarie medicinering oförändrad."])(
    "asks like any other comparison: %s",
    (text) => {
      expect(ask(text).map(({ template }) => template)).toEqual(["time"]);
    },
  );
});

describe("a question about a word nobody has explained", () => {
  it("names the word, and leaves the text as it is", () => {
    const [question] = ask("Misstänkt kolangiokarcinom i levern.");

    expect(question?.unexplained).toEqual(["kolangiokarcinom"]);
    expect(question?.text).toBe(`Journalen skriver "Misstänkt kolangiokarcinom i levern${HEDGE_ENDING}`);
  });

  it("names the words of the quote only, in order and once", () => {
    const [question] = ask("Neurit i axeln, misstänkt melanom eller bursit och melanom, neurom.");

    expect(question?.text).toContain('"misstänkt melanom eller bursit och melanom"');
    expect(question?.unexplained).toEqual(["melanom", "bursit"]);
  });

  it("names none when the pack explains the quote", () => {
    expect(ask("Misstänkt appendicit.")[0]?.unexplained).toEqual([]);
  });

  it("names them for a comparison too, and not the heading's", () => {
    const [question] = ask("MR axel: Bursit oförändrad.");

    expect(question?.template).toBe("time");
    expect(question?.unexplained).toEqual(["Bursit"]);
  });
});

describe("the wider uncertain words", () => {
  it.each([
    ["Oklar svullnad.", "Oklar svullnad"],
    ["Oklart om fraktur.", "Oklart om fraktur"],
    ["Oklart om fraktur?", "Oklart om fraktur?"],
    ["Feber, oklara besvär.", "oklara besvär"],
  ])("ask a question: %s", (text, quote) => {
    expect(asked(text)).toEqual([quote]);
  });

  // They announce a check or a plan as often as they doubt a finding.
  it.each([
    "Kontroll av blodtryck om 4 veckor.",
    "Kontroll av svullnad.",
    "Frågeställning: pneumoni?",
    "Remiss skickad, frågeställning fraktur.",
    "Frågeställningar: pneumoni, fraktur.",
    "Obs allergi mot penicillin.",
    "Obs! Pneumoni.",
    "Ev. remiss till ortoped.",
    "Ev remiss till ortoped.",
    "Ev. appendicit.",
    "Fraktur?",
    "Fraktur??",
    "Feber, pneumoni?",
    "Svullnad? fraktur?",
    "Har du frågor?",
    "Ev. pneumoni? Obs kontroll av lungor.",
  ])("ask nothing alone: %s", (text) => {
    expect(ask(text)).toEqual([]);
  });

  it.each([
    ["Misstänkt pneumoni, kontroll av lungor.", "Misstänkt pneumoni"],
    ["Kontroll av levern, möjlig fraktur.", "möjlig fraktur"],
    ["Frågeställning fraktur, troligen artrit.", "troligen artrit"],
    ["Obs allergi, misstänkt svullnad.", "misstänkt svullnad"],
    ["Ev. remiss, möjlig fraktur.", "möjlig fraktur"],
    ["Misstänkt fraktur?", "Misstänkt fraktur?"],
    ["Oklart fokus, kontroll av CRP.", "Oklart fokus"],
    // A sentence that asked one before these words keeps its quote.
    ["Oklart fokus, misstänkt appendicit.", "misstänkt appendicit"],
  ])("do not take over a question: %s", (text, quote) => {
    expect(asked(text)).toEqual([quote]);
  });

  it.each([
    "Litium i oförändrad dos, kontroll av vikten.",
    "Litium i oförändrad dos, oklar effekt.",
  ])("do not take over a comparison either: %s", (text) => {
    expect(ask(text).map(({ template }) => template)).toEqual(["time"]);
  });

  it("do not take the place of a plainer question", () => {
    const text = "Oklar feber.\nOklar svullnad.\nMisstänkt fraktur.\nTumören oförändrad.";
    expect(asked(text)).toEqual(["Oklar feber", "Misstänkt fraktur", "Tumören oförändrad"]);
  });

  it("ask nothing about a line with no word in it", () => {
    expect(ask("Svullnad.\n?\nFeber.")).toEqual([]);
  });

  it("leave eventuell a planning word", () => {
    expect(ask("Eventuell remiss till ortoped.")).toEqual([]);
  });

  it("still mark the sentence they stand in", () => {
    const sentences = splitSentences(makeDoc("Ev. fraktur, obs svullnad?\nKontroll av CRP, frågeställning artrit."));
    const marked = annotate(sentences, [madeUpPack]).filter(({ kind }) => kind === "hedge");
    expect(marked.map(({ text }) => text)).toEqual(["Ev.", "obs", "?", "Kontroll av", "frågeställning"]);
  });
});

describe("questions the note has no reason to ask", () => {
  const withGlossary = (text: string): Question[] => {
    const { doc, sentences, annotations } = prepare(text);
    return questionsFor(doc, sentences, annotations);
  };

  it.each([
    "Inga misstänkta förkalkningar och inga spikulära förändringar.",
    "Temporalisarterit inte sannolik.",
    "Ej misstänkt malignitet.",
    "Ingen misstanke om pneumoni.",
  ])("asks nothing when the clause denies the doubt: %s", (text) => {
    expect(withGlossary(text)).toEqual([]);
  });

  it("still asks when the denial is in another clause", () => {
    expect(withGlossary("Ingen fraktur men misstänkt fissur.")).toHaveLength(1);
  });

  it.each([
    "Frågeställning: misstänkt pneumoni?\nSvar: Pneumoni i höger lunga.",
    "Remissorsak: misstänkt fraktur.",
    "Frågeställning\nMisstänkt pneumoni.",
  ])("asks nothing on the referral's own question: %s", (text) => {
    expect(withGlossary(text)).toEqual([]);
  });

  it.each(["Svar", "Utlåtande"])("reads %s as a conclusion", (heading) => {
    const [question] = ask(`Misstänkt appendicit.\n${heading}: Appendicit.`);

    expect(question?.answeredBy).toBe("0123456789abcdef:1");
  });
});
