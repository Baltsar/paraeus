import { describe, expect, it } from "vitest";
import hishamFixture from "../test/fixtures/hisham.json";
import victorFixture from "../test/fixtures/victor.json";
import { annotate } from "./annotate";
import { renderFolder } from "./folder";
import { importHisham } from "./importers/hisham";
import { mergeDocuments } from "./importers/merge";
import { importVictor } from "./importers/victor";
import { splitSentences } from "./lang/sv/sentences";
import { SourceDocumentSchema } from "./model";
import { healthSv } from "./packs/health-sv";
import { questionsFor } from "./questions";

const README = [
  "# Din hälsodata",
  "",
  "Den här mappen är din. Paraeus skapade den, och vilket program som helst kan läsa den.",
  "",
  "- `journal/` har en fil per anteckning, med datum och vårdgivare överst.",
  "- `källor/` har originalfilerna, orörda.",
  "- `paraeus.json` har allt i strukturerad form.",
  "- `ai/` är det enda stället där text från en AI hamnar.",
  "",
  "Formatversion 0.3.0. Formatet är instabilt och kan ändras.",
  "",
].join("\n");

const documents = mergeDocuments(
  importVictor(victorFixture, "victor.json"),
  importHisham(hishamFixture, "hisham.json"),
);
const sentences = documents.flatMap((document) => splitSentences(document));
const annotations = annotate(sentences, [healthSv]);
const questions = documents.flatMap((document) => questionsFor(document, sentences, annotations));
const files = renderFolder({ documents, sentences, annotations, questions, packs: [healthSv] });

const journalFiles = files.filter(({ path }) => path.startsWith("journal/"));

const findJournal = (prefix: string): { path: string; content: string } => {
  const file = journalFiles.find(({ path }) => path.startsWith(prefix));
  if (file === undefined) throw new Error(`Missing journal file ${prefix}`);
  return file;
};

const parseFrontMatter = (content: string): Record<string, unknown> => {
  const lines = content.split("\n");
  expect(lines[0]).toBe("---");
  const end = lines.indexOf("---", 1);
  expect(end).toBeGreaterThan(0);
  const values: Record<string, unknown> = {};
  for (const line of lines.slice(1, end)) {
    const separator = line.indexOf(": ");
    expect(separator).toBeGreaterThan(0);
    values[line.slice(0, separator)] = JSON.parse(line.slice(separator + 2));
  }
  return values;
};

describe("renderFolder", () => {
  it("writes the readme, the journal, the index and the ai readme in that order", () => {
    expect(files[0]?.path).toBe("LÄS MIG.md");
    expect(files.at(-2)?.path).toBe("paraeus.json");
    expect(files.at(-1)?.path).toBe("ai/LÄS MIG.md");
    expect(journalFiles).toHaveLength(4);
    expect(files).toHaveLength(journalFiles.length + 3);
  });

  it("writes one file per note, with the shared note stored once", () => {
    const shared = journalFiles.filter(({ path }) =>
      path.startsWith("journal/2025-03-12-besoksanteckning-"),
    );
    expect(shared).toHaveLength(1);
  });

  it("sorts the journal by date with undated notes last", () => {
    const dates = journalFiles.map(({ path }) => path.slice("journal/".length, "journal/".length + 10));
    expect(dates).toEqual([...dates].sort());
  });

  it("round-trips the front matter through JSON", () => {
    const file = findJournal("journal/2025-03-12-besoksanteckning-");
    const values = parseFrontMatter(file.content);
    const id = values["id"];
    expect(typeof id).toBe("string");
    const document = documents.find((candidate) => candidate.id === id);
    if (document === undefined) throw new Error("Front matter id does not match a document");
    expect(values).toEqual({
      id: document.id,
      date: document.date,
      title: document.title,
      author: document.author,
      issuer: document.issuer,
      source: document.origin.connector,
    });
    // The shared note is filled from the second exporter where the first was empty.
    expect(values["issuer"]).toBe("Vårdcentralen Exempel");
  });

  it("explains the terms and questions of a note with findings", () => {
    const file = findJournal("journal/2025-03-12-rontgensvar-");
    expect(file.content).toContain("## Ord som förklaras");
    expect(file.content).toContain("- **Rtg**: Röntgen. (inte granskad)");
    expect(file.content).toContain("## Frågor att ta med");
  });

  it("gives the explanation in Arabic and Spanish too, marked in each reader's language", () => {
    const file = findJournal("journal/2025-03-12-rontgensvar-");
    expect(file.content).toContain("  - العربية: الأشعة السينية. (ترجمة غير مراجعة)");
    expect(file.content).toContain("  - Español: Radiografía. (Traducción no revisada)");
    expect(file.content).not.toContain("(inte granskad översättning)");
  });

  it("keeps the mark when only the translation is checked, and drops it only when both steps are done", () => {
    const withReviewed = (status: "ai_draft" | "source_checked" | "needs_recheck" | "clinician_reviewed") => ({
      ...healthSv,
      terms: healthSv.terms.map((term) =>
        term.term === "Rtg" ? { ...term, status, translationReviewed: ["ar" as const, "es" as const] } : term,
      ),
    });
    const fileWith = (status: "ai_draft" | "source_checked" | "needs_recheck" | "clinician_reviewed") =>
      renderFolder({ documents, sentences, annotations, questions, packs: [withReviewed(status)] }).find(({ path }) =>
        path.startsWith("journal/2025-03-12-rontgensvar-"),
      );

    // The volunteer's check alone never drops the mark: the Swedish must be
    // clinician-reviewed too.
    for (const status of ["ai_draft", "source_checked", "needs_recheck"] as const) {
      const marked = fileWith(status);
      expect(marked?.content).toContain("  - العربية: الأشعة السينية. (ترجمة غير مراجعة)");
      expect(marked?.content).toContain("  - Español: Radiografía. (Traducción no revisada)");
    }

    const reviewedFile = fileWith("clinician_reviewed");
    expect(reviewedFile?.content).toContain("  - العربية: الأشعة السينية.\n");
    expect(reviewedFile?.content).toContain("  - Español: Radiografía.\n");
    expect(reviewedFile?.content).not.toContain("ترجمة غير مراجعة");
    expect(reviewedFile?.content).not.toContain("Traducción no revisada");
  });

  it("explains glossary words that appear as section headings, in reading order", () => {
    const file = findJournal("journal/2025-03-12-besoksanteckning-");
    const glossary = file.content.slice(file.content.indexOf("## Ord som förklaras"));
    expect(glossary).toContain("- **Kontaktorsak**: Anledningen till kontakten med vården. Ibland är det vården som har hört av sig. (inte granskad)");
    expect(glossary).toContain("- **Anamnes**: Det som har berättats om besvären och hälsan, oftast av personen själv, ibland av en närstående, så som vårdpersonalen skrev ner det. (inte granskad)");
    expect(glossary.indexOf("**Kontaktorsak**")).toBeLessThan(glossary.indexOf("**Anamnes**"));
    expect(glossary.indexOf("**Anamnes**")).toBeLessThan(glossary.indexOf("**coxartros**"));
  });

  it("leaves out every section for a note with an empty body", () => {
    const file = findJournal("journal/2025-04-01-telefonkontakt-");
    expect(file.content).not.toContain("## Ord som förklaras");
    expect(file.content).not.toContain("## Ord utan förklaring");
    expect(file.content).not.toContain("## Frågor att ta med");
    expect(file.content.endsWith("Telefonkontakt\n")).toBe(true);
  });

  it("ends every journal file with exactly one newline", () => {
    for (const file of journalFiles) {
      expect(file.content.endsWith("\n")).toBe(true);
      expect(file.content.endsWith("\n\n")).toBe(false);
    }
  });

  it("writes an index that every document validates against", () => {
    const file = files.find(({ path }) => path === "paraeus.json");
    if (file === undefined) throw new Error("Missing paraeus.json");
    const index = JSON.parse(file.content) as {
      formatVersion: unknown;
      documents: unknown[];
      sentences: unknown[];
      annotations: unknown[];
      questions: unknown[];
      packs: unknown[];
    };
    expect(index.formatVersion).toBe("0.3.0");
    expect(index.documents).toHaveLength(4);
    for (const document of index.documents) {
      expect(() => SourceDocumentSchema.parse(document)).not.toThrow();
    }
    expect(index.packs).toEqual([{ id: "health-sv", version: healthSv.version, licence: "CC BY-SA 4.0" }]);
    expect(index.sentences).toHaveLength(sentences.length);
    expect(index.annotations).toHaveLength(annotations.length);
    expect(index.questions).toHaveLength(questions.length);
  });

  it("writes the exact readme", () => {
    const file = files.find(({ path }) => path === "LÄS MIG.md");
    expect(file?.content).toBe(README);
    const ai = files.find(({ path }) => path === "ai/LÄS MIG.md");
    expect(ai?.content).toBe(
      "Text som en AI har skrivit hamnar här, märkt med modell och datum. Den blandas aldrig med journalen.\n",
    );
  });
});
