import { FORMAT_VERSION } from "./version";
import { isTranslationReviewed, translationUnreviewedMark, type Annotation, type GlossaryTerm, type Pack, type Question, type Sentence, type SourceDocument } from "./model";
import { unknownTerms } from "./unknown";

export type RenderFolderInput = {
  documents: SourceDocument[];
  sentences: Sentence[];
  annotations: Annotation[];
  questions: Question[];
  packs: Pack[];
};

export type RenderedFile = { path: string; content: string };

// The folder is the product's contract, so this text is part of the format and
// is written word for word.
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
  `Formatversion ${FORMAT_VERSION}. Formatet är instabilt och kan ändras.`,
  "",
].join("\n");

const AI_README = "Text som en AI har skrivit hamnar här, märkt med modell och datum. Den blandas aldrig med journalen.\n";

const FALLBACK_TITLE = "anteckning";

const LETTER_FOLDS: Record<string, string> = {
  å: "a",
  ä: "a",
  ö: "o",
  é: "e",
};

// One place decides how a title becomes a file name, so the same note always
// lands in the same file.
const slugify = (title: string): string => {
  const folded = Array.from(title.toLowerCase(), (character) => LETTER_FOLDS[character] ?? character).join("");
  const slug = folded
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug === "" ? FALLBACK_TITLE : slug;
};

const journalPath = (document: SourceDocument): string =>
  `journal/${document.date ?? "utan-datum"}-${slugify(document.title ?? FALLBACK_TITLE)}-${document.id.slice(0, 8)}.md`;

const byDateThenId = (a: SourceDocument, b: SourceDocument): number => {
  if (a.date === b.date) {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }
  if (a.date === null) return 1;
  if (b.date === null) return -1;
  return a.date < b.date ? -1 : 1;
};

const frontMatter = (document: SourceDocument): string =>
  [
    "---",
    `id: ${JSON.stringify(document.id)}`,
    `date: ${JSON.stringify(document.date)}`,
    `title: ${JSON.stringify(document.title)}`,
    `author: ${JSON.stringify(document.author)}`,
    `issuer: ${JSON.stringify(document.issuer)}`,
    `source: ${JSON.stringify(document.origin.connector)}`,
    "---",
  ].join("\n");

const findTerm = (packs: readonly Pack[], packId: string | null, name: string): GlossaryTerm | undefined => {
  const lower = name.toLowerCase();
  for (const pack of packs) {
    if (packId !== null && pack.id !== packId) continue;
    const term = pack.terms.find(({ term: candidate }) => candidate.toLowerCase() === lower);
    if (term !== undefined) return term;
  }
  return undefined;
};

// Section headings such as "Anamnes" are among the hardest words in a note, but
// the splitter keeps them out of sentence text, so they are looked up here too.
// Entries follow reading order: a section's heading before its sentences' terms.
const glossarySection = (
  sentences: readonly Sentence[],
  annotations: readonly Annotation[],
  packs: readonly Pack[],
): string | null => {
  const lines: string[] = [];
  const seen = new Set<GlossaryTerm>();
  const addTerm = (term: GlossaryTerm | undefined): void => {
    if (term === undefined || seen.has(term)) return;
    seen.add(term);
    const note = term.status === "clinician_reviewed" ? "" : " (inte granskad)";
    lines.push(`- **${term.term}**: ${term.explain}${note}`);
    // The same explanation in the languages it has been translated into. The
    // mark is written in that language, and stays until both the Swedish is
    // clinician-reviewed and a reader of the language has checked it.
    if (term.translations?.ar !== undefined) {
      lines.push(`  - العربية: ${term.translations.ar}${isTranslationReviewed(term, "ar") ? "" : ` (${translationUnreviewedMark("ar")})`}`);
    }
    if (term.translations?.es !== undefined) {
      lines.push(`  - Español: ${term.translations.es}${isTranslationReviewed(term, "es") ? "" : ` (${translationUnreviewedMark("es")})`}`);
    }
  };

  for (const sentence of [...sentences].sort((a, b) => a.index - b.index)) {
    if (sentence.section !== null) addTerm(findTerm(packs, null, sentence.section));
    for (const annotation of annotations) {
      if (annotation.sentenceId !== sentence.id || annotation.kind !== "term" || annotation.value === null) continue;
      addTerm(findTerm(packs, annotation.pack, annotation.value));
    }
  }
  return lines.length === 0 ? null : ["## Ord som förklaras", ...lines].join("\n");
};

const unknownSection = (words: readonly string[]): string | null =>
  words.length === 0 ? null : ["## Ord utan förklaring", ...words.map((word) => `- ${word}`)].join("\n");

const questionSection = (questions: readonly Question[]): string | null =>
  questions.length === 0 ? null : ["## Frågor att ta med", ...questions.map(({ text }) => `- ${text}`)].join("\n");

type DocumentParts = {
  sentences: Sentence[];
  annotations: Annotation[];
  questions: Question[];
};

const journalContent = (document: SourceDocument, parts: DocumentParts, packs: readonly Pack[]): string => {
  const blocks: string[] = [frontMatter(document), `# ${document.title ?? "Anteckning"}`];

  const body = document.text.replace(/\s+$/, "");
  if (body !== "") blocks.push(body);

  // Each section is separated from the text by a blank line, and only appears
  // when it has content; empty sections are never written to fill space.
  for (const section of [
    glossarySection(parts.sentences, parts.annotations, packs),
    unknownSection(unknownTerms(parts.sentences, parts.annotations)),
    questionSection(parts.questions),
  ]) {
    if (section !== null) blocks.push(section);
  }

  return `${blocks.join("\n\n")}\n`;
};

/**
 * Renders the whole folder in memory. It never touches disk: the CLI decides
 * where the files go, so the same input always gives the same output.
 */
export function renderFolder(input: RenderFolderInput): RenderedFile[] {
  const { documents, sentences, annotations, questions, packs } = input;

  const partsByDocument = new Map<string, DocumentParts>();
  for (const document of documents) {
    partsByDocument.set(document.id, { sentences: [], annotations: [], questions: [] });
  }

  const documentIdsBySentence = new Map<string, string>();
  for (const sentence of sentences) {
    const parts = partsByDocument.get(sentence.documentId);
    if (parts === undefined) continue;
    parts.sentences.push(sentence);
    documentIdsBySentence.set(sentence.id, sentence.documentId);
  }

  for (const annotation of annotations) {
    const documentId = documentIdsBySentence.get(annotation.sentenceId);
    if (documentId === undefined) continue;
    partsByDocument.get(documentId)?.annotations.push(annotation);
  }

  for (const question of questions) {
    partsByDocument.get(question.documentId)?.questions.push(question);
  }

  const files: RenderedFile[] = [{ path: "LÄS MIG.md", content: README }];

  for (const document of documents.slice().sort(byDateThenId)) {
    const parts = partsByDocument.get(document.id) ?? { sentences: [], annotations: [], questions: [] };
    files.push({ path: journalPath(document), content: journalContent(document, parts, packs) });
  }

  const index = {
    formatVersion: FORMAT_VERSION,
    documents,
    sentences,
    annotations,
    questions,
    packs: packs.map(({ id, version, licence }) => ({ id, version, licence })),
  };
  files.push({ path: "paraeus.json", content: `${JSON.stringify(index, null, 2)}\n` });
  files.push({ path: "ai/LÄS MIG.md", content: AI_README });

  return files;
}
