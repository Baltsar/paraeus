import { readFileSync } from "node:fs";
import { importPasted, buildFolderData, unknownTerms, healthSv } from "REPO/packages/core/src/index";
type Note = { id: string; type: string; date: string; text: string; hardWords: string[]; places: string[]; questions: string[] };
const notes: Note[] = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
let hard = 0, explained = 0, listed = 0, qTotal = 0, qNone = 0, regionHits = 0;
for (const n of notes) {
  const docs = importPasted(n.text, "x.txt");
  const { sentences, annotations, questions } = buildFolderData(docs, [healthSv]);
  const terms = annotations.filter((a) => a.kind === "term" || a.kind === "hedge");
  const unknown = new Set(unknownTerms(sentences, annotations).map((s) => s.toLowerCase()));
  const got: string[] = [], miss: string[] = [];
  for (const w of n.hardWords) {
    hard++;
    const hit = terms.some((t) => t.text.toLowerCase().includes(w.toLowerCase()) || w.toLowerCase().split(/[^\p{L}\d]+/u).includes(t.text.toLowerCase()));
    if (hit) { explained++; got.push(w); } else { miss.push(w); if (unknown.has(w.toLowerCase())) listed++; }
  }
  const regions = annotations.filter((a) => a.kind === "region");
  regionHits += regions.length; qTotal += questions.length; if (questions.length === 0) qNone++;
  console.log("\n## " + n.type + "  docs=" + docs.length + " sentences=" + sentences.length);
  console.log("hard " + n.hardWords.length + " explained " + got.length + ": " + got.join(", "));
  console.log("missed: " + miss.join(", "));
  console.log("places wanted: " + n.places.join(", "));
  for (const r of regions) { const s = sentences.find((x) => x.id === r.sentenceId); console.log("  place " + r.value + " <- " + r.text + " | " + (s ? s.text.slice(0, 150) : "")); }
  console.log("questions made:"); for (const q of questions) console.log("  - " + q.text);
  console.log("questions wanted: " + n.questions.join(" | "));
}
console.log("\nTOTAL notes " + notes.length + " hard " + hard + " explained " + explained + " listed-as-unknown " + listed + " questions " + qTotal + " notes-without-question " + qNone + " regionHits " + regionHits);
